// R-32d: the guide as a share code or as the text of a game `.build` file, for the worker.
// The pipeline is R-32c's (src/input/build-file-guide.ts); this file only wires it for the worker.
// R-19: the guide's stages for the page's picker and the stage a run compares (src/guide-sets.ts).

import { compareOptionsFor, compareReport } from "../../src/compare/report.ts";
import type { SkippedSupport } from "../../src/compare/types.ts";
import type { PresetName } from "../../src/config/presets.ts";
import type { EngineHost } from "../../src/engine/host.ts";
import {
	GUIDE_SET_KINDS,
	type GuideSetSelection,
	type GuideStages,
	guideRefusal,
	guideStages,
	guideVersionCheck,
	hasGuideSetSelection,
} from "../../src/guide-sets.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";
import {
	assertBuildFileGuidesSupported,
	BUILD_FILE_AS_MINE_MESSAGE,
	BUILD_FILE_WITH_GUIDE_SETS_MESSAGE,
	BuildFileGuideError,
	looksLikeBuildFile,
	rebuildGuideFromBuildFile,
} from "../../src/input/build-file-guide.ts";
import { ParseError, parseBuild } from "../../src/parse.ts";
import { weaponSet3ItemSets } from "../../src/weapon-set-format.ts";
import { decodeShareCode } from "./shims/decode.ts";

export type GuideInput =
	| { kind: "code"; code: string }
	| { kind: "build-file"; text: string };

/** The `run` message's `guideSets` is not a selection the worker understands (error code `bad_set`). */
export class GuideSetChoiceError extends ParseError {}

/**
 * The guide sets a `run` message asks for, or undefined for the guide's active sets. Anything but an
 * object of known kinds with text values throws: a choice is never dropped in silence.
 */
export function readGuideSets(value: unknown): GuideSetSelection | undefined {
	if (value === undefined) return undefined;
	const entries =
		typeof value === "object" && value !== null && !Array.isArray(value)
			? Object.entries(value)
			: [];
	const known: readonly string[] = GUIDE_SET_KINDS;
	if (
		entries.length === 0 ||
		entries.some(([k, v]) => !known.includes(k) || typeof v !== "string")
	) {
		throw new GuideSetChoiceError(
			`The guide stage choice is not valid. It names one or more of ${known.join(", ")}, each with a set's id or title.`,
		);
	}
	return Object.fromEntries(entries) as GuideSetSelection;
}

/**
 * The guide's stages for the page's picker. Null when there is nothing to pick (a `.build` file, one
 * set of each kind) and when the guide cannot be read: the run itself reports that.
 */
export async function listGuideStages(
	guideRaw: string,
): Promise<GuideStages | null> {
	return (await readGuideStages(guideRaw)).stages;
}

/** The same, with why the guide has nothing to compare at all (`refused`), so the page can say so before a run. */
export async function readGuideStages(guideRaw: string): Promise<{
	stages: GuideStages | null;
	refused?: ReturnType<typeof guideRefusal>;
}> {
	if (looksLikeBuildFile(guideRaw)) return { stages: null };
	try {
		const xml = await decodeShareCode(guideRaw);
		const info = parseBuild(xml);
		const refusedItems = weaponSet3ItemSets(xml);
		const refused = guideRefusal(info, refusedItems);
		return refused
			? { stages: null, refused }
			: { stages: guideStages(info, refusedItems) ?? null };
	} catch {
		return { stages: null };
	}
}

/** R-19: how to compare another stage, for the report's levelling-stage notice: the page has a picker. */
export const STAGE_ADVICE =
	'To compare one of those, pick it under "Guide stage" on the Guide Check page.';

/**
 * Tells a `.build` file from a share code by its shape (never by file name) and refuses early,
 * before any download: a `.build` as the character, a closed R-32c gate, an unreadable file, a
 * `.build` with a guide set choice (as in the CLI).
 * Throws `BuildFileGuideError` with the plain message.
 */
export function classifyGuide(
	guideRaw: string,
	userRaw: string,
	guideSets?: GuideSetSelection,
): GuideInput {
	if (looksLikeBuildFile(userRaw)) {
		throw new BuildFileGuideError(BUILD_FILE_AS_MINE_MESSAGE);
	}
	if (!looksLikeBuildFile(guideRaw)) {
		return { kind: "code", code: guideRaw.trim() };
	}
	assertBuildFileGuidesSupported();
	if (hasGuideSetSelection(guideSets)) {
		throw new BuildFileGuideError(BUILD_FILE_WITH_GUIDE_SETS_MESSAGE);
	}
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

/** A `.build` guide names passives, gems, an ascendancy or a slot that the pinned Path of Building does not have. */
export class UnsupportedBuildFileError extends Error {}

/** lua/build-file.lua `refuse`: the names it cannot look up. Its other refusals are about the file's shape. */
const UNKNOWN_IN_BUILD_FILE =
	/fromBuildFile: (unknown (?:ascendancy|passive id|gem id|inventory slot) .*)/;

async function rebuildGuide(host: EngineHost, text: string) {
	try {
		return await rebuildGuideFromBuildFile(host, text);
	} catch (err) {
		const what = UNKNOWN_IN_BUILD_FILE.exec(
			err instanceof Error ? err.message : "",
		)?.[1];
		throw what === undefined ? err : new UnsupportedBuildFileError(what);
	}
}

type Report = Awaited<ReturnType<typeof compareReport>>;
type Version = ReturnType<typeof guideVersionCheck>;

/**
 * Rebuilds a `.build` guide (when it is one) and compares it with the character; the rebuild's
 * assumptions join the version warnings as "Guide .build file: ..." lines, as in the CLI.
 * `guideSets` (R-19) picks the guide's sets, as the CLI's `--guide-*` options do; `mainSkill` (R-17w)
 * the player's skill, as `--main-skill` does.
 */
export async function compareGuide(
	host: EngineHost,
	guide: { xml: string } | { buildFile: string },
	userXml: string,
	preset: "none" | PresetName,
	guideSets?: GuideSetSelection,
	mainSkill?: string,
): Promise<{ report: Report; version: Version; guideXml: string }> {
	let guideXml: string;
	let extraWarnings: string[] = [];
	let guideSkippedSlots: string[] = [];
	let guideSkippedSupports: SkippedSupport[] = [];
	const fromFile = "buildFile" in guide;
	if (fromFile) {
		const rebuilt = await rebuildGuide(host, guide.buildFile);
		guideXml = rebuilt.xml;
		extraWarnings = rebuilt.warnings;
		guideSkippedSlots = rebuilt.skippedSlots;
		guideSkippedSupports = rebuilt.skippedSupports;
	} else {
		guideXml = guide.xml;
	}
	const report = await compareReport(host, guideXml, userXml, {
		...compareOptionsFor(preset, guideSets, mainSkill),
		...(fromFile
			? {
					guideSource: "build-file" as const,
					guideSkippedSlots,
					guideSkippedSupports,
				}
			: {}),
	});
	const base = guideVersionCheck(guideXml, userXml, guideSets);
	return {
		report,
		guideXml,
		version: { ...base, warnings: [...base.warnings, ...extraWarnings] },
	};
}
