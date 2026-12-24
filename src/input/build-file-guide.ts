/** R-32c: a guide given as a game `.build` file, detected by shape and rebuilt through `fromBuildFile`. */
import type { SkippedSupport } from "../compare/types.ts";
import type { EngineHost } from "../engine/host.ts";
import { cleanText, LINE_MAX } from "../util/text.ts";
import {
	loadSupportedTreeVersions,
	newestSupportedTreeVersion,
} from "../version.ts";
import {
	BUILD_FILE_TOO_BIG_MESSAGE,
	isBuildFileTooBig,
	parseBuildFile,
} from "./build-file.ts";

/** Plain-message refusal; callers show `message` as is. */
export class BuildFileGuideError extends Error {}

export const BUILD_FILE_UNSUPPORTED_MESSAGE =
	"Guides given as a game .build file need Path of Building 1.0 data; not supported yet.";
export const BUILD_FILE_AS_MINE_MESSAGE =
	"Your character must be a Path of Building code (from poe.ninja or Path of Building 2); a game .build file is only accepted as the guide.";
export const BUILD_FILE_WITH_GUIDE_SETS_MESSAGE =
	"A game .build file holds a single set of each kind, so the guide set options cannot be used with it.";

/** A `.build` file by its name or its first character, that does not hold one: cut short, or something else. */
export const NOT_A_BUILD_FILE_MESSAGE = "That file is not a game .build file.";

/**
 * True for text that is a `.build` file: a JSON object (the file the game writes). A PoB share code
 * (base64), PoB XML (`<`) and a pobb.in link never start with `{`. Invalid contents are then
 * reported by `parseBuildFile`, not taken for another input kind. Text over the size limit is not
 * read as JSON: its `{` is enough, and `assertBuildFileSize` refuses it.
 */
export function looksLikeBuildFile(text: string): boolean {
	const t = text.replace(/^\uFEFF/, "").trim();
	if (!t.startsWith("{")) return false;
	if (isBuildFileTooBig(t)) return true;
	try {
		const json: unknown = JSON.parse(t);
		return typeof json === "object" && json !== null && !Array.isArray(json);
	} catch {
		return false;
	}
}

/** True for text that starts like a `.build` file and is not one, such as a cut one: no code or link starts with `{`. */
export function isBrokenBuildFile(text: string): boolean {
	return /^\uFEFF?\s*\{/.test(text) && !looksLikeBuildFile(text);
}

/** Throws when the text is over the `.build` size limit; callers check before starting the engine. */
export function assertBuildFileSize(text: string): void {
	if (isBuildFileTooBig(text)) {
		throw new BuildFileGuideError(BUILD_FILE_TOO_BIG_MESSAGE);
	}
}

/**
 * Throws unless tree version 1_0 is among the supported tree versions: at a pin without it a 1.0
 * file would be rebuilt onto an older tree. Shut whenever 1_0 is held (`HELD_TREE_VERSIONS` in
 * `src/version.ts`, empty since the R-34 lift on 2026-12-14, or `held` passed in by tests).
 */
export function assertBuildFileGuidesSupported(held?: readonly string[]): void {
	if (!loadSupportedTreeVersions(undefined, held).includes("1_0")) {
		throw new BuildFileGuideError(BUILD_FILE_UNSUPPORTED_MESSAGE);
	}
}

/**
 * Rebuilds the guide XML; `warnings` carries what the rebuild assumed and the unallocated nodes,
 * `skippedSlots` the PoB slots whose item could not be rebuilt (R-32e, for `guideSkippedSlots`),
 * and `skippedSupports` the unknown support gems skipped (R-32e rule 6, for `guideSkippedSupports`).
 */
export async function rebuildGuideFromBuildFile(
	engine: EngineHost,
	text: string,
): Promise<{
	xml: string;
	warnings: string[];
	skippedSlots: string[];
	skippedSupports: SkippedSupport[];
}> {
	let parsed: ReturnType<typeof parseBuildFile>;
	try {
		parsed = parseBuildFile(text);
	} catch (err) {
		throw new BuildFileGuideError(
			err instanceof Error ? err.message : String(err),
		);
	}
	const rebuilt = await engine.call<{
		xml: string;
		assumed: string[];
		unallocated?: { id: number; stringId: string }[];
		skippedSlots?: string[];
		skippedSupports?: SkippedSupport[];
	}>("fromBuildFile", {
		build: parsed,
		treeVersion: newestSupportedTreeVersion(),
	});
	const warnings = rebuilt.assumed.map(
		(a) => `Guide .build file: ${cleanText(a, LINE_MAX)}`,
	);
	const missing = rebuilt.unallocated ?? [];
	if (missing.length > 0) {
		warnings.push(
			`Guide .build file: passive nodes that could not be allocated (not measured): ${missing
				.map((n) => `${n.id} (${n.stringId})`)
				.join(", ")}`,
		);
	}
	return {
		xml: rebuilt.xml,
		warnings,
		skippedSlots: rebuilt.skippedSlots ?? [],
		skippedSupports: rebuilt.skippedSupports ?? [],
	};
}
