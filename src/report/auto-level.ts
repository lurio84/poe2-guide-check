import type { CompareReport } from "../compare/types.ts";

export const AUTO_LEVEL_START = "Your code says level ";

/** R-06-auto-level: the warning when the player's numbers are for another level than the one saved in the code; undefined otherwise. */
export function autoLevelWarning(compare: {
	tree?: CompareReport["tree"] | undefined;
}): string | undefined {
	const { level, savedLevel } = compare.tree?.user ?? {};
	if (savedLevel === undefined) return undefined;
	return `${AUTO_LEVEL_START}${savedLevel}, but Path of Building sets your level from your passives, so your numbers are for level ${level}. If that is not your level, set it by hand in Path of Building and copy the code again.`;
}
