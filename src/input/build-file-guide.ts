/** R-32c: a guide given as a game `.build` file, detected by shape and rebuilt through `fromBuildFile`. */
import type { EngineHost } from "../engine/host.ts";
import { loadSupportedTreeVersions } from "../version.ts";
import { parseBuildFile } from "./build-file.ts";

/** Plain-message refusal; callers show `message` as is. */
export class BuildFileGuideError extends Error {}

export const BUILD_FILE_UNSUPPORTED_MESSAGE =
	"Guides given as a game .build file need Path of Building 1.0 data; not supported yet.";
export const BUILD_FILE_AS_MINE_MESSAGE =
	"Your character must be a Path of Building code, XML or pobb.in link; a game .build file is only accepted as the guide.";
export const BUILD_FILE_WITH_GUIDE_SETS_MESSAGE =
	"A game .build file holds a single set of each kind, so the guide set options cannot be used with it.";

/**
 * True for text that is a `.build` file: a JSON object (the file the game writes). A PoB share code
 * (base64), PoB XML (`<`) and a pobb.in link never start with `{`. Invalid contents are then
 * reported by `parseBuildFile`, not taken for another input kind.
 */
export function looksLikeBuildFile(text: string): boolean {
	const t = text.replace(/^\uFEFF/, "").trim();
	if (!t.startsWith("{")) return false;
	try {
		const json: unknown = JSON.parse(t);
		return typeof json === "object" && json !== null && !Array.isArray(json);
	} catch {
		return false;
	}
}

/**
 * Throws unless tree version 1_0 is among the supported tree versions: at a pin without it a 1.0
 * file would be rebuilt onto the 0.5 tree. Stays shut while R-34 holds 1_0 (`HELD_TREE_VERSIONS`
 * in `src/version.ts`), even at a pin that ships it; opens when the hold is lifted.
 */
export function assertBuildFileGuidesSupported(): void {
	if (!loadSupportedTreeVersions().includes("1_0")) {
		throw new BuildFileGuideError(BUILD_FILE_UNSUPPORTED_MESSAGE);
	}
}

/** R-32e: the newest tree version the tool supports (R-34 hold applied), for `fromBuildFile`. */
function newestSupportedTreeVersion(): string | undefined {
	const supported = loadSupportedTreeVersions();
	return supported[supported.length - 1];
}

/**
 * Rebuilds the guide XML; `warnings` carries what the rebuild assumed and the unallocated nodes,
 * `skippedSlots` the PoB slots whose item could not be rebuilt (R-32e, for `guideSkippedSlots`).
 */
export async function rebuildGuideFromBuildFile(
	engine: EngineHost,
	text: string,
): Promise<{ xml: string; warnings: string[]; skippedSlots: string[] }> {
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
	}>("fromBuildFile", {
		build: parsed,
		treeVersion: newestSupportedTreeVersion(),
	});
	const warnings = rebuilt.assumed.map((a) => `Guide .build file: ${a}`);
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
	};
}
