import type { CompareReport, DpsStat } from "../compare/types.ts";

/** R-17t: the text side of the DPS stat both builds can use. */

type DpsStatReport = Pick<CompareReport, "dpsStat" | "skippedDpsStats">;

const NAMES: Readonly<Record<Exclude<DpsStat, "none">, string>> = {
	FullDPS: "Full DPS",
	CombinedDPS: "Combined DPS",
	TotalDPS: "Hit DPS",
	AverageDamage: "average hit",
};

/** The warning about the DPS lines Path of Building shows as infinite; undefined without one. */
export function dpsStatWarning(compare: DpsStatReport): string | undefined {
	const infinite = (compare.skippedDpsStats ?? []).filter(
		(s) => s.reason === "infinite",
	);
	if (infinite.length === 0) return undefined;
	const lines = infinite.map((s) => {
		const whose = [
			...(s.user ? ["your build"] : []),
			...(s.guide ? ["the guide"] : []),
		];
		return `an infinite ${NAMES[s.stat]} for ${whose.join(" and ")}`;
	});
	const instead =
		compare.dpsStat === "none"
			? "so DPS is not measured"
			: `so DPS here is the main skill's ${NAMES[compare.dpsStat]} on both sides`;
	return `Path of Building shows ${lines.join(" and ")}, ${instead}.`;
}

/** The header line when the player counts skills in Full DPS and the guide none or others; undefined otherwise. */
export function dpsStatNote(
	compare: DpsStatReport &
		Pick<CompareReport, "guideHasNoFullDps" | "fullDpsSkillsDiffer">,
): string | undefined {
	if (compare.guideHasNoFullDps)
		return "DPS: this is your Full DPS. The guide counts no skill in Full DPS and your main skill does no damage itself, so there is no DPS to compare.";
	if (compare.fullDpsSkillsDiffer)
		return "DPS: this is your Full DPS. The guide counts other skills in Full DPS and your main skill does no damage itself, so there is no DPS to compare.";
	const reasons = (compare.skippedDpsStats ?? []).map((s) => s.reason);
	if (reasons.includes("guide-has-none"))
		return "DPS: your PoB counts skills in Full DPS but the guide counts none, so DPS here is the main skill's alone on both sides.";
	if (reasons.includes("other-skills"))
		return "DPS: your PoB and the guide's count different skills in Full DPS, so DPS here is the main skill's alone on both sides.";
	return undefined;
}
