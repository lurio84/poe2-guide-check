#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { compareReport } from "./compare/report.ts";
import { DEFAULT_PRESET, PRESETS, type PresetName } from "./config/presets.ts";
import { DecodeError, decodeShareCode } from "./decode.ts";
import { EngineError, EngineHost } from "./engine/host.ts";
import { parseBuild } from "./parse.ts";
import { renderHtml } from "./report/html.ts";
import { buildFullReport, renderMarkdown } from "./report/render.ts";
import { UnsupportedTreeVersionError, versionCheck } from "./version.ts";

type CliPreset = "none" | PresetName;

export type ParsedArgsResult =
	| { kind: "help" }
	| { kind: "error"; message: string; exitCode: number }
	| {
			kind: "run";
			guidePath: string;
			minePath: string;
			preset: CliPreset;
			outDir: string;
	  };

const VALID_PRESETS: readonly CliPreset[] = [
	"none",
	...(Object.keys(PRESETS) as PresetName[]),
];

export const USAGE = [
	"Usage: poe2gc <guide> <mine> [--preset <name>] [--out <dir>]",
	"",
	"Arguments:",
	"  <guide>          Path to a text file with the guide PoB2 share code (or XML)",
	"  <mine>           Path to a text file with your character PoB2 share code (or XML)",
	"",
	"Options:",
	`  --preset <name>  Scenario preset (${VALID_PRESETS.join(", ")}); default: ${DEFAULT_PRESET}`,
	"  --out <dir>      Output directory for report.md, report.json and report.html (default: <temp>/poe2gc)",
	"  -h, --help       Show this help message",
].join("\n");

class CliError extends Error {}

function isValidPreset(value: string): value is CliPreset {
	return (VALID_PRESETS as readonly string[]).includes(value);
}

export function parseCliArgs(argv: readonly string[]): ParsedArgsResult {
	let parsed: ReturnType<typeof parseArgs>;
	try {
		parsed = parseArgs({
			args: [...argv],
			allowPositionals: true,
			strict: true,
			options: {
				preset: { type: "string" },
				out: { type: "string" },
				help: { type: "boolean", short: "h", default: false },
			},
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		return { kind: "error", message: `${message}\n${USAGE}`, exitCode: 2 };
	}

	if (parsed.values.help) {
		return { kind: "help" };
	}

	const rawPreset = parsed.values.preset;
	let preset: CliPreset = DEFAULT_PRESET;
	if (typeof rawPreset === "string") {
		if (!isValidPreset(rawPreset)) {
			return {
				kind: "error",
				message: `Invalid --preset "${rawPreset}". Valid presets: ${VALID_PRESETS.join(", ")}`,
				exitCode: 2,
			};
		}
		preset = rawPreset;
	}

	if (parsed.positionals.length !== 2) {
		return {
			kind: "error",
			message: `Expected 2 arguments (<guide> <mine>), got ${parsed.positionals.length}.\n${USAGE}`,
			exitCode: 2,
		};
	}

	const [guidePath, minePath] = parsed.positionals as [string, string];
	const outDir = resolve(
		typeof parsed.values.out === "string"
			? parsed.values.out
			: join(tmpdir(), "poe2gc"),
	);
	return { kind: "run", guidePath, minePath, preset, outDir };
}

async function readInputFile(
	side: "guide" | "mine",
	filePath: string,
): Promise<string> {
	try {
		return await readFile(filePath, "utf8");
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		throw new CliError(`Failed to read ${side} file "${filePath}": ${message}`);
	}
}

function decodeInput(side: "guide" | "mine", raw: string): string {
	const trimmed = raw.trim();
	if (trimmed.startsWith("<") && trimmed.includes("<PathOfBuilding2")) {
		return trimmed;
	}
	try {
		return decodeShareCode(raw);
	} catch (err) {
		if (err instanceof DecodeError) {
			throw new CliError(`Invalid ${side} share code: ${err.message}`);
		}
		throw err;
	}
}

function formatError(err: unknown): string {
	if (err instanceof CliError || err instanceof UnsupportedTreeVersionError) {
		return err.message;
	}
	if (err instanceof EngineError) {
		return `Engine error (${err.code}): ${err.message}`;
	}
	return err instanceof Error ? err.message : String(err);
}

export async function runCli(argv: readonly string[]): Promise<number> {
	const parsed = parseCliArgs(argv);
	if (parsed.kind === "help") {
		process.stdout.write(`${USAGE}\n`);
		return 0;
	}
	if (parsed.kind === "error") {
		process.stderr.write(`${parsed.message}\n`);
		return parsed.exitCode;
	}

	let engine: EngineHost | undefined;
	try {
		const [guideRaw, mineRaw] = await Promise.all([
			readInputFile("guide", parsed.guidePath),
			readInputFile("mine", parsed.minePath),
		]);
		const guideXml = decodeInput("guide", guideRaw);
		const userXml = decodeInput("mine", mineRaw);

		engine = new EngineHost();
		const report = await compareReport(
			engine,
			guideXml,
			userXml,
			parsed.preset !== "none" ? { preset: parsed.preset } : undefined,
		);
		const version = versionCheck(parseBuild(guideXml), parseBuild(userXml));
		const full = buildFullReport(report, version);
		const md = renderMarkdown(full);
		const html = renderHtml(full);

		await mkdir(parsed.outDir, { recursive: true });
		const mdPath = join(parsed.outDir, "report.md");
		const jsonPath = join(parsed.outDir, "report.json");
		const htmlPath = join(parsed.outDir, "report.html");
		await Promise.all([
			writeFile(mdPath, md, "utf8"),
			writeFile(jsonPath, JSON.stringify(report), "utf8"),
			writeFile(htmlPath, html, "utf8"),
		]);

		process.stdout.write(`${mdPath}\n${jsonPath}\n${htmlPath}\n`);
		return 0;
	} catch (err) {
		process.stderr.write(`${formatError(err)}\n`);
		return 1;
	} finally {
		if (engine) {
			await engine.shutdown().catch((err) => {
				const message = err instanceof Error ? err.message : String(err);
				process.stderr.write(`Failed to shut down EngineHost: ${message}\n`);
			});
		}
	}
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
	const code = await runCli(process.argv.slice(2));
	process.exit(code);
}
