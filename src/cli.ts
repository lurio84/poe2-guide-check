#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { checkAnswer, xmlFromCode } from "./cli/check-answer.ts";
import { runInteractive } from "./cli/interactive.ts";
import { versionLine } from "./cli/tool-version.ts";
import { compareOptionsFor, compareReport } from "./compare/report.ts";
import type { SkippedSupport } from "./compare/types.ts";
import { DEFAULT_PRESET, PRESETS, type PresetName } from "./config/presets.ts";
import { DecodeError } from "./decode.ts";
import { EngineError, EngineHost } from "./engine/host.ts";
import {
	GUIDE_SET_KINDS,
	type GuideSetSelection,
	guideVersionCheck,
	hasGuideSetSelection,
} from "./guide-sets.ts";
import {
	assertBuildFileGuidesSupported,
	assertBuildFileSize,
	BUILD_FILE_AS_MINE_MESSAGE,
	BUILD_FILE_WITH_GUIDE_SETS_MESSAGE,
	BuildFileGuideError,
	isBrokenBuildFile,
	looksLikeBuildFile,
	NOT_A_BUILD_FILE_MESSAGE,
	rebuildGuideFromBuildFile,
} from "./input/build-file-guide.ts";
import { resolveBuildInput } from "./input/resolve.ts";
import { textOf } from "./input/text-file.ts";
import { renderHtml } from "./report/html.ts";
import { writtenMarkdown } from "./report/markdown-text.ts";
import { buildFullReport, reportJson } from "./report/render.ts";
import {
	clientMessage,
	engineStartMessage,
	hideFolders,
	plainReadFailure,
	printDebugDetail,
	writing,
} from "./util/client-error.ts";
import { ensurePrivateDir, writeFileFresh } from "./util/private-dir.ts";
import { windowsProgram } from "./util/system-exe.ts";
import { UnsupportedTreeVersionError } from "./version.ts";

type CliPreset = "none" | PresetName;

export type ParsedArgsResult =
	| { kind: "help" }
	| { kind: "version" }
	| { kind: "error"; message: string; exitCode: number }
	| {
			kind: "run";
			guidePath: string;
			minePath: string;
			preset: CliPreset;
			outDir: string;
			/** R-19: present only when a --guide-* flag is given. */
			guideSets?: GuideSetSelection;
			/** R-17w: present only when --main-skill is given. */
			mainSkill?: string;
	  };

const VALID_PRESETS: readonly CliPreset[] = [
	"none",
	...(Object.keys(PRESETS) as PresetName[]),
];

export const USAGE = [
	"Usage: poe2gc <guide> <mine> [--preset <name>] [--out <dir>] [--main-skill <name>] [--guide-tree <set>] [--guide-skills <set>] [--guide-items <set>] [--guide-config <set>]",
	"",
	"Arguments:",
	"  <guide>          Path to a text file with the guide PoB2 share code (or XML), or a pobb.in link, or a game .build file",
	"  <mine>           Path to a text file with your character PoB2 share code (or XML), or a pobb.in link",
	"",
	"Options:",
	`  --preset <name>  Scenario preset (${VALID_PRESETS.join(", ")}); default: ${DEFAULT_PRESET}`,
	"  --out <dir>      Output directory for report.md, report.json and report.html (default: <temp>/poe2gc)",
	"  --main-skill <name>   Your skill to compare on, when your code was saved with another one selected",
	"  --guide-tree <set>    Guide passive tree to compare: its position (1, 2, ...) or title",
	"  --guide-skills <set>  Guide skill set to compare: its id or title",
	"  --guide-items <set>   Guide item set to compare: its id or title",
	"  --guide-config <set>  Guide config set to compare: its id or title",
	"                        (each defaults to the guide's active set)",
	"  --version        Show the version of this tool and of Path of Building 2",
	"  -h, --help       Show this help message",
	"",
	"Environment:",
	"  POE2GC_DEBUG=1   Print the full detail of an error, local paths included",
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
				"main-skill": { type: "string" },
				"guide-tree": { type: "string" },
				"guide-skills": { type: "string" },
				"guide-items": { type: "string" },
				"guide-config": { type: "string" },
				version: { type: "boolean", default: false },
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
	if (parsed.values.version) {
		return { kind: "version" };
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
	const guideSets: GuideSetSelection = {};
	for (const kind of GUIDE_SET_KINDS) {
		const value = parsed.values[`guide-${kind}`];
		if (typeof value === "string") guideSets[kind] = value;
	}
	const mainSkill = parsed.values["main-skill"];
	return {
		kind: "run",
		guidePath,
		minePath,
		preset,
		outDir,
		...(Object.keys(guideSets).length > 0 ? { guideSets } : {}),
		...(typeof mainSkill === "string" ? { mainSkill } : {}),
	};
}

const SIDE_NAME = { guide: "the guide's", mine: "your character's" } as const;

async function readInputFile(
	side: "guide" | "mine",
	filePath: string,
): Promise<string> {
	if (/^https?:\/\//i.test(filePath.trim())) return filePath;
	try {
		return textOf(await readFile(filePath));
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		throw new CliError(
			`Failed to read ${SIDE_NAME[side]} file "${filePath}": ${message}`,
		);
	}
}

async function decodeInput(
	side: "guide" | "mine",
	input: string,
): Promise<string> {
	let raw: string;
	try {
		raw = await resolveBuildInput(input);
	} catch (err) {
		if (err instanceof DecodeError) {
			throw new CliError(`Cannot use ${SIDE_NAME[side]} link: ${err.message}`);
		}
		throw err;
	}
	try {
		return xmlFromCode(raw);
	} catch (err) {
		if (err instanceof DecodeError) {
			throw new CliError(`Cannot read ${SIDE_NAME[side]} code: ${err.message}`);
		}
		throw err;
	}
}

/** The guide's code; a `.build` file that is cut or holds something else is said as that, not as a bad code (R-32c). */
async function decodeGuide(path: string, raw: string): Promise<string> {
	try {
		return await decodeInput("guide", raw);
	} catch (err) {
		if (
			err instanceof CliError &&
			(/\.build$/i.test(path) || isBrokenBuildFile(raw))
		)
			throw new BuildFileGuideError(NOT_A_BUILD_FILE_MESSAGE);
		throw err;
	}
}

/** The error as shown: no local paths (R-26). `POE2GC_DEBUG=1` prints the whole error to stderr first. */
function formatError(err: unknown): string {
	printDebugDetail(err);
	if (err instanceof CliError)
		return hideFolders(plainReadFailure(err.message));
	if (
		err instanceof BuildFileGuideError ||
		err instanceof UnsupportedTreeVersionError
	) {
		return err.message;
	}
	if (err instanceof EngineError) {
		return `Engine error (${err.code}): ${clientMessage(err)}`;
	}
	return clientMessage(err);
}

async function closeEngine(engine: EngineHost | undefined): Promise<void> {
	await engine?.shutdown().catch((err) => {
		const message = err instanceof Error ? err.message : String(err);
		process.stderr.write(`Failed to shut down EngineHost: ${message}\n`);
	});
}

/** `err`, or when the engine could not start, that in plain words after the build's own problem if there is one (R-26). */
function withEngineStart(
	err: unknown,
	engine: EngineHost | undefined,
): unknown {
	const start = engineStartMessage(engine?.startError, err);
	if (start === undefined) return err;
	const refused = engine !== undefined && !(err instanceof EngineError);
	return new CliError(refused ? `${formatError(err)}\n${start}` : start, {
		cause: err,
	});
}

/** Reads both inputs (file paths or links), runs the comparison and writes the three report files. */
async function compareToFiles(
	guidePath: string,
	minePath: string,
	preset: CliPreset,
	outDir: string,
	guideSets?: GuideSetSelection,
	mainSkill?: string,
	/** Interactive mode: the inputs are the texts `checkAnswer` returned, never file paths. */
	inline = false,
): Promise<{ mdPath: string; jsonPath: string; htmlPath: string }> {
	let engine: EngineHost | undefined;
	try {
		const [guideRaw, mineRaw] = await Promise.all([
			inline ? guidePath : readInputFile("guide", guidePath),
			inline ? minePath : readInputFile("mine", minePath),
		]);
		// R-32c: a guide that is a game .build file is rebuilt, never decoded as a share code.
		const buildFileGuide = looksLikeBuildFile(guideRaw);
		if (looksLikeBuildFile(mineRaw)) {
			throw new BuildFileGuideError(BUILD_FILE_AS_MINE_MESSAGE);
		}
		if (buildFileGuide) {
			assertBuildFileSize(guideRaw);
			assertBuildFileGuidesSupported();
			if (hasGuideSetSelection(guideSets)) {
				throw new BuildFileGuideError(BUILD_FILE_WITH_GUIDE_SETS_MESSAGE);
			}
		}
		const [guideDecoded, userXml] = await Promise.all([
			buildFileGuide ? guideRaw : decodeGuide(guidePath, guideRaw),
			decodeInput("mine", mineRaw),
		]);

		engine = new EngineHost();
		let guideXml = guideDecoded;
		let extraWarnings: string[] = [];
		let guideSkippedSlots: string[] = [];
		let guideSkippedSupports: SkippedSupport[] = [];
		if (buildFileGuide) {
			const rebuilt = await rebuildGuideFromBuildFile(engine, guideRaw);
			guideXml = rebuilt.xml;
			extraWarnings = rebuilt.warnings;
			guideSkippedSlots = rebuilt.skippedSlots;
			guideSkippedSupports = rebuilt.skippedSupports;
		}
		const report = await compareReport(engine, guideXml, userXml, {
			...compareOptionsFor(preset, guideSets, mainSkill),
			...(buildFileGuide
				? {
						guideSource: "build-file" as const,
						guideSkippedSlots,
						guideSkippedSupports,
					}
				: {}),
		});
		const baseVersion = guideVersionCheck(guideXml, userXml, guideSets);
		const version = {
			...baseVersion,
			warnings: [...baseVersion.warnings, ...extraWarnings],
		};
		const full = buildFullReport(
			report,
			version,
			undefined,
			inline ? undefined : "cli",
		);
		const md = writtenMarkdown(full);
		const html = renderHtml(full);

		const sharedTemp = outDir === resolve(join(tmpdir(), "poe2gc"));
		if (sharedTemp) await ensurePrivateDir(outDir);
		else await mkdir(outDir, { recursive: true });
		const mdPath = join(outDir, "report.md");
		const jsonPath = join(outDir, "report.json");
		const htmlPath = join(outDir, "report.html");
		const jsonText = JSON.stringify(reportJson(report, full));
		const write = sharedTemp ? writeFileFresh : writeFile;
		await Promise.all([
			writing(mdPath, write(mdPath, md)),
			writing(jsonPath, write(jsonPath, jsonText)),
			writing(htmlPath, write(htmlPath, html)),
		]);

		return { mdPath, jsonPath, htmlPath };
	} catch (err) {
		await closeEngine(engine);
		throw withEngineStart(err, engine);
	} finally {
		await closeEngine(engine);
	}
}

/**
 * Spawn argv for opening a file in its default program: the system's own opener by its full path,
 * never through cmd.exe parsing. Throws when Windows' explorer.exe is not where it should be.
 */
export function openCommandFor(
	path: string,
	platform: NodeJS.Platform = process.platform,
	findWindowsProgram: typeof windowsProgram = windowsProgram,
): { cmd: string; args: string[] } {
	if (platform === "win32") {
		const cmd = findWindowsProgram("explorer.exe");
		if (cmd === undefined) throw new Error("explorer.exe not found");
		return { cmd, args: [path] };
	}
	if (platform === "darwin") return { cmd: "/usr/bin/open", args: [path] };
	return { cmd: "/usr/bin/xdg-open", args: [path] };
}

/** Folder of the launcher: dist/cli.js sits one level below the zip root; a source run uses cwd. */
function launcherDir(): string {
	const script = process.argv[1] ? resolve(process.argv[1]) : "";
	return basename(script) === "cli.js" && basename(dirname(script)) === "dist"
		? dirname(dirname(script))
		: process.cwd();
}

function openInBrowser(path: string): void {
	const { cmd, args } = openCommandFor(resolve(path));
	const child = spawn(cmd, args, {
		cwd: dirname(cmd),
		stdio: "ignore",
		detached: true,
	});
	child.on("error", () => {});
	child.unref();
}

export async function runCli(argv: readonly string[]): Promise<number> {
	if (argv.length === 0 && process.stdin.isTTY) {
		return runInteractive({
			input: process.stdin,
			output: process.stdout,
			reportsDir: join(launcherDir(), "reports"),
			opener: openInBrowser,
			check: checkAnswer,
			runner: async (run) => {
				try {
					const { htmlPath } = await compareToFiles(
						run.guide,
						run.mine,
						run.preset,
						run.outDir,
						undefined,
						undefined,
						true,
					);
					return { htmlPath };
				} catch (err) {
					throw new Error(formatError(err));
				}
			},
		});
	}
	const parsed = parseCliArgs(argv);
	if (parsed.kind === "help") {
		process.stdout.write(`${USAGE}\n`);
		return 0;
	}
	if (parsed.kind === "version") {
		process.stdout.write(`${versionLine()}\n`);
		return 0;
	}
	if (parsed.kind === "error") {
		process.stderr.write(`${parsed.message}\n`);
		return parsed.exitCode;
	}

	try {
		if (existsSync(parsed.outDir) && !statSync(parsed.outDir).isDirectory())
			throw new CliError(
				`--out needs a folder, and "${parsed.outDir}" is a file.`,
			);
		const paths = await compareToFiles(
			parsed.guidePath,
			parsed.minePath,
			parsed.preset,
			parsed.outDir,
			parsed.guideSets,
			parsed.mainSkill,
		);
		const { mdPath, jsonPath, htmlPath } = paths;

		process.stdout.write(`${mdPath}\n${jsonPath}\n${htmlPath}\n`);
		return 0;
	} catch (err) {
		process.stderr.write(`${formatError(err)}\n`);
		return 1;
	}
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
	const code = await runCli(process.argv.slice(2));
	process.exit(code);
}
