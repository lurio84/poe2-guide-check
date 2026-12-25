import type {
	AilmentDps,
	CompareReport,
	DpsAilment,
	DpsStat,
} from "../compare/types.ts";

/** R-17t: the text side of the DPS stat both builds can use. */

type DpsStatReport = Pick<CompareReport, "dpsStat" | "skippedDpsStats">;

const NAMES: Readonly<Record<Exclude<DpsStat, "none">, string>> = {
	FullDPS: "Full DPS",
	CombinedDPS: "Combined DPS",
	TotalDPS: "Hit DPS",
	AverageDamage: "average hit",
};

const AILMENT_LINES: Readonly<Record<string, string>> = {
	WithPoisonDPS: "Total DPS inc. Poison",
	WithBleedDPS: "Total DPS inc. Bleed",
	WithIgniteDPS: "Total DPS inc. Ignite",
};
/** PoB2's `data.misc.DotDpsCap`, rounded down (Data.lua). */
const AILMENT_CAP = 35_791_394;
const listed = (names: readonly string[]): string =>
	names.length < 2
		? names.join("")
		: `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const atLimit = (user: AilmentDps, a: DpsAilment) =>
	(user[a] ?? 0) >= AILMENT_CAP;

/** R-17x: the numbers cannot show a change to an ailment of the player's, so the line goes above the cards. */
export const ailmentsAtLimit = ({
	dpsAilments,
}: Pick<CompareReport, "dpsAilments">): boolean =>
	(["poison", "bleed", "ignite"] as const).some((a) =>
		atLimit(dpsAilments?.user ?? {}, a),
	);

/**
 * R-17x: the line that names the damage over time in the report's DPS; undefined when there is none, or when
 * it is under 1 % of the DPS of each build.
 */
export function dpsAilmentsNote(
	compare: Pick<
		CompareReport,
		"dpsAilments" | "dpsComparable" | "profiles" | "mainSkill"
	>,
): string | undefined {
	const counted = compare.dpsAilments;
	if (!counted) return undefined;
	const { guide, user } = counted;
	const matters = (a: DpsAilment) =>
		(["guide", "user"] as const).some((side) => {
			const main = compare.mainSkill[side];
			const total =
				compare.profiles?.realistic[side]?.CombinedDPS ??
				main.CombinedDPS + (main.minion?.CombinedDPS ?? 0);
			return (counted[side]?.[a] ?? 0) > total / 100;
		});
	const all = (["poison", "bleed", "ignite"] as const).filter(matters);
	if (all.length === 0) return undefined;
	const sentences = [
		`DPS here includes ${listed(all)} (Path of Building's "${AILMENT_LINES[counted.line] ?? "Combined DPS"}").`,
	];
	// Two different skills are not compared, so whose ailment it is explains nothing.
	if (guide && compare.dpsComparable) {
		const theirs = listed(all.filter((a) => user[a] === undefined));
		const mine = listed(all.filter((a) => guide[a] === undefined));
		if (theirs) sentences.push(`Only the guide has ${theirs}.`);
		if (mine) sentences.push(`Only your build has ${mine}.`);
	}
	const capped = all.filter((a) => atLimit(user, a));
	if (capped.length > 0) {
		const most = `Path of Building counts at most ${AILMENT_CAP.toLocaleString("en-US")} DPS`;
		sentences.push(
			capped.length === 1
				? `${most} of ${capped[0]}, and yours is at that limit: a change to it can read +0.0 %.`
				: `${most} each of ${listed(capped)}, and yours are at that limit: a change to them can read +0.0 %.`,
		);
	}
	return sentences.join(" ");
}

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
	if (compare.guideHasNoFullDps || compare.fullDpsSkillsDiffer)
		return `DPS: this is your Full DPS. The guide's counts ${compare.guideHasNoFullDps ? "no skill" : "other skills"}, and your main skill has no DPS number of its own to compare instead.`;
	const reasons = (compare.skippedDpsStats ?? []).map((s) => s.reason);
	if (reasons.includes("guide-has-none"))
		return "DPS: your PoB counts skills in Full DPS but the guide counts none, so DPS here is the main skill's alone on both sides.";
	if (reasons.includes("other-skills"))
		return "DPS: your PoB and the guide's count different skills in Full DPS, so DPS here is the main skill's alone on both sides.";
	return undefined;
}
