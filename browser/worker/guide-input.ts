// R-32d: the guide as a share code or as the text of a game `.build` file, for the worker.
// The pipeline is R-32c's (src/input/build-file-guide.ts); this file only wires it for the worker.

import { compareOptionsFor, compareReport } from "../../src/compare/report.ts";
import type { SkippedSupport } from "../../src/compare/types.ts";
import type { PresetName } from "../../src/config/presets.ts";
import type { EngineHost } from "../../src/engine/host.ts";
import { guideVersionCheck } from "../../src/guide-sets.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";
import {
	assertBuildFileGuidesSupported,
	BUILD_FILE_AS_MINE_MESSAGE,
	BuildFileGuideError,
	looksLikeBuildFile,
	rebuildGuideFromBuildFile,
} from "../../src/input/build-file-guide.ts";

export type GuideInput =
	| { kind: "code"; code: string }
	| { kind: "build-file"; text: string };

/**
 * Tells a `.build` file from a share code by its shape (never by file name) and refuses early,
 * before any download: a `.build` as the character, a closed R-32c gate, an unreadable file.
 * Throws `BuildFileGuideError` with the plain message.
 */
export function classifyGuide(guideRaw: string, userRaw: string): GuideInput {
	if (looksLikeBuildFile(userRaw)) {
		throw new BuildFileGuideError(BUILD_FILE_AS_MINE_MESSAGE);
	}
	if (!looksLikeBuildFile(guideRaw)) {
		return { kind: "code", code: guideRaw.trim() };
	}
	assertBuildFileGuidesSupported();
	try {
		parseBuildFile(guideRaw);
	} catch (err) {
		throw new BuildFileGuideError(
			err instanceof Error ? err.message : String(err),
		);
	}
	return { kind: "build-file", text: guideRaw };
}

/** Worker error code for a `BuildFileGuideError`: R-32d rule 4. */
export function buildFileErrorCode(err: BuildFileGuideError): string {
	return /^Invalid \.build file/.test(err.message) ? "bad_code" : "bad_request";
}

type Report = Awaited<ReturnType<typeof compareReport>>;
type Version = ReturnType<typeof guideVersionCheck>;

/**
 * Rebuilds a `.build` guide (when it is one) and compares it with the character; the rebuild's
 * assumptions join the version warnings as "Guide .build file: ..." lines, as in the CLI.
 */
export async function compareGuide(
	host: EngineHost,
	guide: { xml: string } | { buildFile: string },
	userXml: string,
	preset: "none" | PresetName,
): Promise<{ report: Report; version: Version; guideXml: string }> {
	let guideXml: string;
	let extraWarnings: string[] = [];
	let guideSkippedSlots: string[] = [];
	let guideSkippedSupports: SkippedSupport[] = [];
	const fromFile = "buildFile" in guide;
	if (fromFile) {
		const rebuilt = await rebuildGuideFromBuildFile(host, guide.buildFile);
		guideXml = rebuilt.xml;
		extraWarnings = rebuilt.warnings;
		guideSkippedSlots = rebuilt.skippedSlots;
		guideSkippedSupports = rebuilt.skippedSupports;
	} else {
		guideXml = guide.xml;
	}
	const report = await compareReport(host, guideXml, userXml, {
		...compareOptionsFor(preset, undefined),
		...(fromFile
			? {
					guideSource: "build-file" as const,
					guideSkippedSlots,
					guideSkippedSupports,
				}
			: {}),
	});
	const base = guideVersionCheck(guideXml, userXml, undefined);
	return {
		report,
		guideXml,
		version: { ...base, warnings: [...base.warnings, ...extraWarnings] },
	};
}
