/** R-12: stdio MCP server exposing the `compare_builds` tool and `explain_against_guide` prompt. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { compareOptionsFor, compareReport } from "../compare/report.ts";
import { DEFAULT_PRESET, type PresetName } from "../config/presets.ts";
import { DecodeError, decodeShareCode } from "../decode.ts";
import { EngineError, EngineHost } from "../engine/host.ts";
import {
	type GuideSetSelection,
	guideVersionCheck,
	hasGuideSetSelection,
} from "../guide-sets.ts";
import { ResolveError, resolveBuildInput } from "../input/resolve.ts";
import { ParseError } from "../parse.ts";
import { renderHtml } from "../report/html.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	REPORT_LIMITS,
	renderMarkdown,
} from "../report/render.ts";
import { ensurePrivateDir, writeFileFresh } from "../util/private-dir.ts";
import { UnsupportedTreeVersionError } from "../version.ts";
import { reportPathsFor } from "./report-paths.ts";
import { headlinesOf, summarize } from "./summary.ts";

declare const __POE2GC_VERSION__: string | undefined;
declare const __POE2GC_EXPLAIN_PROMPT__: string | undefined;

function loadExplainPrompt(): string {
	const promptPath = fileURLToPath(
		new URL("../../prompts/r18-explain.md", import.meta.url),
	);
	try {
		return readFileSync(promptPath, "utf8");
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		console.error(`Failed to read prompt file ${promptPath}: ${message}`);
		process.exit(1);
	}
}

const EXPLAIN_PROMPT =
	typeof __POE2GC_EXPLAIN_PROMPT__ === "string"
		? __POE2GC_EXPLAIN_PROMPT__
		: loadExplainPrompt();

let engine: EngineHost | undefined;

function getEngine(): EngineHost {
	engine ??= new EngineHost();
	return engine;
}

async function shutdownEngine(): Promise<void> {
	const current = engine;
	engine = undefined;
	if (!current) return;
	await current.shutdown().catch((err) => {
		console.error("Failed to shut down EngineHost:", err);
	});
}

function toolError(text: string) {
	return {
		isError: true as const,
		content: [{ type: "text" as const, text }],
	};
}

async function decodeInput(
	side: "guide" | "user",
	code: string,
): Promise<{ ok: true; xml: string } | { ok: false; message: string }> {
	try {
		return { ok: true, xml: decodeShareCode(await resolveBuildInput(code)) };
	} catch (err) {
		if (err instanceof DecodeError) {
			return {
				ok: false,
				message:
					err instanceof ResolveError
						? `Cannot use ${side} link: ${err.message}`
						: `Invalid ${side} share code: ${err.message}`,
			};
		}
		throw err;
	}
}

/** R-19: a guide set selection gets its own report files; no selection keeps the R-10c paths. */
function guidePathKey(guide: string, guideSets?: GuideSetSelection): string {
	return hasGuideSetSelection(guideSets)
		? `${guide}\n${JSON.stringify(guideSets)}`
		: guide;
}

/** Errors whose message is the answer: an unsupported tree version, an unknown guide set (R-19). */
function isInputError(err: unknown): err is Error {
	return (
		err instanceof UnsupportedTreeVersionError || err instanceof ParseError
	);
}

function tryRenderHtml(full: ReturnType<typeof buildFullReport>): {
	html?: string;
	note?: string;
} {
	try {
		return { html: renderHtml(full) };
	} catch (err) {
		const message = (err instanceof Error ? err.message : String(err))
			.replace(/\s+/g, " ")
			.trim();
		console.error("renderHtml failed:", err);
		return { note: `HTML report could not be written: ${message}` };
	}
}

export async function handleCompareBuilds(
	guide: string,
	user: string,
	presetArg?: "none" | PresetName,
	guideSets?: GuideSetSelection,
) {
	const preset = presetArg ?? DEFAULT_PRESET;
	const guideDecoded = await decodeInput("guide", guide);
	if (!guideDecoded.ok) return toolError(guideDecoded.message);

	const userDecoded = await decodeInput("user", user);
	if (!userDecoded.ok) return toolError(userDecoded.message);

	try {
		const report = await compareReport(
			getEngine(),
			guideDecoded.xml,
			userDecoded.xml,
			compareOptionsFor(preset, guideSets),
		);
		const version = guideVersionCheck(
			guideDecoded.xml,
			userDecoded.xml,
			guideSets,
		);
		const full = buildFullReport(report, version);
		const md = renderMarkdown(full);
		const { html, note: htmlNote } = tryRenderHtml(full);
		const { jsonPath, mdPath, htmlPath } = reportPathsFor(
			guidePathKey(guide, guideSets),
			user,
			preset,
		);
		await ensurePrivateDir(join(tmpdir(), "poe2gc"));
		const writes = [
			writeFileFresh(jsonPath, JSON.stringify({ ...report, tool: full.tool })),
			writeFileFresh(mdPath, md),
		];
		if (html !== undefined) {
			writes.push(writeFileFresh(htmlPath, html));
		}
		await Promise.all(writes);
		const content: { type: "text"; text: string }[] = [
			{
				type: "text" as const,
				text: summarize(report, jsonPath, {
					mdPath,
					...(html !== undefined ? { htmlPath } : {}),
					headlines: headlinesOf(full),
					notice: GGG_NOTICE,
					limits: REPORT_LIMITS,
					versionWarnings: version.warnings,
				}),
			},
		];
		if (htmlNote !== undefined) {
			content.push({ type: "text" as const, text: htmlNote });
		}
		return { content };
	} catch (err) {
		if (isInputError(err)) return toolError(err.message);
		if (err instanceof EngineError) {
			return toolError(`Engine error (${err.code}): ${err.message}`);
		}
		const message = err instanceof Error ? err.message : String(err);
		console.error("compare_builds failed:", err);
		return toolError(`compare_builds failed: ${message}`);
	}
}

function loadDevServerVersion(): string {
	const require = createRequire(import.meta.url);
	const { version } = require("../../package.json") as { version: string };
	return version;
}

const SERVER_VERSION =
	typeof __POE2GC_VERSION__ === "string"
		? __POE2GC_VERSION__
		: loadDevServerVersion();

function createServer(): McpServer {
	const server = new McpServer({
		name: "poe2-guide-check",
		version: SERVER_VERSION,
	});

	server.registerTool(
		"compare_builds",
		{
			description:
				"Compare a Path of Exile 2 character build against a build guide (two PoB2 share codes), writing the full Compare JSON report to disk and returning a <= 32,000-character summary with the file path. End every answer built on this tool with the summary's `notice` text verbatim, and give the user `htmlPath` as the visual report to open (`mdPath` is the same report as Markdown). Headline the answer from `top` (where adopting the guide's element improves the build); `keepYours` are differences where the player's own element is better; `configChecks` are PoB settings to check, not build differences; never headline a row that is in none of the three lists. Slot names are PoB's: a `Charm N` slot is a charm, not the Amulet. Use the `explain_against_guide` prompt to explain the comparison with `{{…}}` citation tags. When the summary's `basis.guideSets` lists several sets of a kind (guides often keep leveling and endgame stages in one code), show the user the guide's available sets and the compared ones, and ask which stage to compare before trusting the result; then call again with `guideSets`.",
			inputSchema: z.object({
				guide: z
					.string()
					.describe("Build guide PoB2 share code or pobb.in link"),
				user: z
					.string()
					.describe("User character PoB2 share code or pobb.in link"),
				preset: z
					.enum(["none", "pinnacle-boss", "mapping"])
					.optional()
					.describe(
						`Optional scenario preset ("none", "pinnacle-boss", or "mapping"); defaults to "${DEFAULT_PRESET}"`,
					),
				guideSets: z
					.object({
						tree: z.string().optional(),
						skills: z.string().optional(),
						items: z.string().optional(),
						config: z.string().optional(),
					})
					.optional()
					.describe(
						"Optional guide sets to compare, each a set id (tree: its 1-based position) or title; kinds left out keep the guide's active set",
					),
			}),
		},
		({ guide, user, preset, guideSets }) =>
			handleCompareBuilds(guide, user, preset, guideSets),
	);

	server.registerPrompt(
		"explain_against_guide",
		{
			title: "Explain build differences against a guide",
			description:
				"Guide the model to call compare_builds and explain the user's build differences against a guide using citation tags.",
			argsSchema: z.object({
				guide: z
					.string()
					.describe("Build guide PoB2 share code or pobb.in link"),
				user: z
					.string()
					.describe("User character PoB2 share code or pobb.in link"),
				guide_text: z
					.string()
					.describe("Creator's written guide and/or video transcript"),
			}),
		},
		({ guide, user, guide_text }) => ({
			messages: [
				{
					role: "user" as const,
					content: {
						type: "text" as const,
						text: `${EXPLAIN_PROMPT.trimEnd()}\n\nCall \`compare_builds\` with guide=\`${guide}\` and user=\`${user}\`, then write the explanation above.\n\nGUIDE TEXT:\n${guide_text}`,
					},
				},
			],
		}),
	);

	server.server.onclose = () => {
		void shutdownEngine();
	};

	return server;
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
	serveStdio(createServer, {
		onerror: (err) => {
			console.error("MCP stdio transport error:", err);
		},
	});
}
