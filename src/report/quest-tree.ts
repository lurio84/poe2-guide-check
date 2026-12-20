/** R-09q: quest rewards are 1_0 tree nodes since PoB2 v0.27.0 (#2951/#2970); 0.5 trees have none. */
import type { VersionCheck } from "../version.ts";

export const QUEST_TREE_WARNING =
	"Quest rewards are not counted on 0.5 passive trees (Path of Building 2 v0.27.0 moved them to the 1.0 tree).";

/** True for a tree version written as `<major>_<minor>` with major 0; an empty version is PoB2's default (current) tree. */
function isPre10Tree(version: string): boolean {
	const m = /^(\d+)_(\d+)$/.exec(version);
	return m !== null && Number(m[1]) < 1;
}

/**
 * The R-09q warning line: only on a report with the realistic/pobDefault profiles (a preset), the
 * only place the tool adds quest rewards, and only when at least one side is on a pre-1_0 tree.
 */
export function questTreeWarning(
	version: Pick<VersionCheck, "tree">,
	compare: { profiles?: unknown },
): string | undefined {
	if (compare.profiles === undefined) return undefined;
	return isPre10Tree(version.tree.guide) || isPre10Tree(version.tree.user)
		? QUEST_TREE_WARNING
		: undefined;
}
