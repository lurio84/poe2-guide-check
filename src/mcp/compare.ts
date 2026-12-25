/** R-12: the `compare_builds` tool handler, kept apart from the stdio server so tests can call it. */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareOptionsFor, compareReport } from "../compare/report.ts";
import type { SkippedSupport } from "../compare/types.ts";
import { DEFAULT_PRESET, type PresetName } from "../config/presets.ts";
import { DecodeError, decodeShareCode } from "../decode.ts";
import { EngineError, EngineHost } from "../engine/host.ts";
import {
	type GuideSetSelection,
	guideVersionCheck,
	hasGuideSetSelection,
} from "../guide-sets.ts";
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
} from "../input/build-file-guide.ts";
import { ResolveError, resolveBuildInput } from "../input/resolve.ts";
import { ParseError } from "../parse.ts";
import { writtenMarkdown } from "../report/markdown-text.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	REPORT_LIMITS,
	reportJson,
} from "../report/render.ts";
import {
	clientMessage,
	engineStartMessage,
	writing,
} from "../util/client-error.ts";
import { ensurePrivateDir, writeFileFresh } from "../util/private-dir.ts";
import { cleanText } from "../util/text.ts";
import { UnsupportedTreeVersionError } from "../version.ts";
import { BUILD_TEXT_ERROR_NOTE, BUILD_TEXT_NOTE } from "./build-text.ts";
import { buildCompareResponse, tryRenderHtml } from "./html-fallback.ts";
import { LIMITS_NOTE, limitsBlock } from "./limits-note.ts";
import { reportPathsFor } from "./report-paths.ts";
import { headlinesOf, reportFactsOf, summarize } from "./summary.ts";

/** Room for the list of a guide's sets, which an unknown set name is answered with. */
const ERROR_MAX = 4000;

/** A path or name instead of the file's text: this tool opens no file it is told about. */
const BUILD_FILE_PATH = /^(?!\s*https?:)[^\r\n{<]+\.build["']?\s*$/i;
const BUILD_FILE_PATH_MESSAGE =
	"Give the text of the .build file as `guide`, not its path: this tool does not open files.";

let engine: EngineHost | undefined;

function getEngine(): EngineHost {
	engine ??= new EngineHost();
	return engine;
}

export async function shutdownEngine(): Promise<void> {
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

/** An error that may quote names from the build: one line, capped, and marked as such (R-12-text). */
function buildError(text: string) {
	return toolError(`${cleanText(text, ERROR_MAX)} [${BUILD_TEXT_ERROR_NOTE}]`);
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

/** R-19, R-17w: a guide set selection or a picked main skill gets its own report files; neither keeps the R-10c paths. */
function guidePathKey(
	guide: string,
	guideSets?: GuideSetSelection,
	mainSkill?: string,
): string {
	return [
		guide,
		...(hasGuideSetSelection(guideSets) ? [JSON.stringify(guideSets)] : []),
		...(mainSkill !== undefined ? [`main_skill ${mainSkill}`] : []),
	].join("\n");
}

/** Errors whose message is the answer: an unknown guide set (R-19), an unusable build. */
function isInputError(err: unknown): err is Error {
	return err instanceof ParseError || err instanceof BuildFileGuideError;
}

export async function handleCompareBuilds(
	guide: string,
	user: string,
	presetArg?: "none" | PresetName,
	guideSets?: GuideSetSelection,
	mainSkill?: string,
) {
	try {
		const preset = presetArg ?? DEFAULT_PRESET;
		// R-32c: a guide that is a game .build file is rebuilt, never decoded as a share code.
		const buildFileGuide = looksLikeBuildFile(guide);
		if (looksLikeBuildFile(user)) return toolError(BUILD_FILE_AS_MINE_MESSAGE);
		if (isBrokenBuildFile(guide)) return toolError(NOT_A_BUILD_FILE_MESSAGE);
		if (BUILD_FILE_PATH.test(guide)) return toolError(BUILD_FILE_PATH_MESSAGE);
		if (buildFileGuide) {
			try {
				assertBuildFileSize(guide);
				assertBuildFileGuidesSupported();
			} catch (err) {
				// Fixed messages that quote nothing from the build.
				if (err instanceof BuildFileGuideError) return toolError(err.message);
				throw err;
			}
			if (hasGuideSetSelection(guideSets)) {
				return toolError(BUILD_FILE_WITH_GUIDE_SETS_MESSAGE);
			}
		}
		const guideDecoded = buildFileGuide
			? ({ ok: true, xml: "" } as const)
			: await decodeInput("guide", guide);
		if (!guideDecoded.ok) return toolError(guideDecoded.message);

		const userDecoded = await decodeInput("user", user);
		if (!userDecoded.ok) return toolError(userDecoded.message);

		let guideXml = guideDecoded.xml;
		let extraWarnings: string[] = [];
		let guideSkippedSlots: string[] = [];
		let guideSkippedSupports: SkippedSupport[] = [];
		if (buildFileGuide) {
			const rebuilt = await rebuildGuideFromBuildFile(getEngine(), guide);
			guideXml = rebuilt.xml;
			extraWarnings = rebuilt.warnings;
			guideSkippedSlots = rebuilt.skippedSlots;
			guideSkippedSupports = rebuilt.skippedSupports;
		}
		const report = await compareReport(getEngine(), guideXml, userDecoded.xml, {
			...compareOptionsFor(preset, guideSets, mainSkill),
			...(buildFileGuide
				? {
						guideSource: "build-file" as const,
						guideSkippedSlots,
						guideSkippedSupports,
					}
				: {}),
		});
		const baseVersion = guideVersionCheck(guideXml, userDecoded.xml, guideSets);
		const version = {
			...baseVersion,
			warnings: [...baseVersion.warnings, ...extraWarnings],
		};
		const full = buildFullReport(report, version, undefined, "mcp");
		const md = writtenMarkdown(full);
		const { html, note: htmlNote } = tryRenderHtml(full);
		const { jsonPath, mdPath, htmlPath } = reportPathsFor(
			guidePathKey(guide, guideSets, mainSkill),
			user,
			preset,
		);
		await ensurePrivateDir(join(tmpdir(), "poe2gc"));
		const writes = [
			writing(
				jsonPath,
				writeFileFresh(jsonPath, JSON.stringify(reportJson(report, full))),
			),
			writing(mdPath, writeFileFresh(mdPath, md)),
		];
		if (html !== undefined) {
			writes.push(writing(htmlPath, writeFileFresh(htmlPath, html)));
		}
		await Promise.all(writes);
		const summaryText = summarize(report, jsonPath, {
			mdPath,
			...(html !== undefined ? { htmlPath } : {}),
			headlines: headlinesOf(full),
			...reportFactsOf(full),
			notice: GGG_NOTICE,
			limitsNote: LIMITS_NOTE,
			versionWarnings: version.warnings,
		});
		const { content } = buildCompareResponse(
			summaryText,
			htmlNote,
			limitsBlock(REPORT_LIMITS),
		);
		return {
			content: [...content, { type: "text" as const, text: BUILD_TEXT_NOTE }],
		};
	} catch (err) {
		if (err instanceof UnsupportedTreeVersionError)
			return toolError(err.message);
		if (isInputError(err)) return buildError(err.message);
		// R-12-error: the client gets the reason without local paths, stderr the whole error.
		console.error("compare_builds failed:", err);
		const start = engineStartMessage(engine?.startError, err);
		if (start !== undefined) return toolError(start);
		if (err instanceof EngineError) {
			return buildError(`Engine error (${err.code}): ${clientMessage(err)}`);
		}
		return buildError(`compare_builds failed: ${clientMessage(err)}`);
	}
}
