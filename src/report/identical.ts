/** R-11-same: the notice of a report whose two codes hold the same build. */
import type { CompareReport, MainSkill } from "../compare/types.ts";
import { noDpsInCode } from "./default-attack.ts";

export const SAME_BUILD_START = "The two builds are the same";

const sameSkill = (a: MainSkill, b: MainSkill): boolean =>
	a.gem === b.gem &&
	(["CombinedDPS", "TotalDPS", "FullDPS", "AverageDamage"] as const).every(
		(k) => a[k] === b[k],
	);

const sameProfiles = (p: CompareReport["profiles"]): boolean =>
	p === undefined ||
	[p.guideConfig, p.realistic, p.pobDefault].every(
		({ guide, user }) =>
			guide?.CombinedDPS === user.CombinedDPS &&
			guide?.TotalEHP === user.TotalEHP,
	);

/**
 * Undefined unless nothing this tool reads differs (no unit, config option or row with a number) and both builds
 * measure the same: a difference the tool does not list, such as a rune tattoo, must not be called "the same".
 */
export function sameBuildNotice(
	compare: Pick<
		CompareReport,
		"dpsComparable" | "mainSkill" | "playerHasNoSkill" | "playerHasNoMainSkill"
	> & {
		units: readonly unknown[];
		config: readonly { same: boolean }[];
		rows: readonly { dpsPercent: number; ehpPercent: number }[];
		unmappedRows?: readonly unknown[];
		basis?: { guideSource?: string };
		profiles?: CompareReport["profiles"];
	},
): string | undefined {
	const { basis, mainSkill } = compare;
	// Without a main skill (R-17v rules 3 and 4) the DPS is not compared, but two equal codes are still equal.
	if (
		basis?.guideSource === "build-file" ||
		!(compare.dpsComparable || noDpsInCode(compare))
	)
		return undefined;
	const differs =
		compare.units.length > 0 ||
		(compare.unmappedRows ?? []).length > 0 ||
		compare.config.some((c) => !c.same) ||
		compare.rows.some((r) => r.dpsPercent !== 0 || r.ehpPercent !== 0) ||
		!sameSkill(mainSkill.guide, mainSkill.user) ||
		!sameProfiles(compare.profiles);
	if (differs) return undefined;
	return `${SAME_BUILD_START}, so there is nothing to change. If you expected differences, check that you didn't paste the same code twice.`;
}
