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
const AILMENTS = ["poison", "bleed", "ignite"] as const;
/** PoB2's `data.misc.DotDpsCap`, rounded down (Data.lua): for each kind of damage over time and for their sum. */
const DOT_CAP = 35_791_394;
const listed = (names: readonly string[]): string =>
	names.length < 2
		? names.join("")
		: `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** The builds whose damage over time is at the limit; the guide's matters only where the two DPS are compared. */
function atLimit({
	dpsAilments,
	dpsComparable,
}: Pick<CompareReport, "dpsAilments" | "dpsComparable">) {
	const full = (side: AilmentDps | undefined) =>
		AILMENTS.reduce((sum, a) => sum + (side?.[a] ?? 0), 0) >= DOT_CAP;
	return {
		user: full(dpsAilments?.user),
		guide: dpsComparable && full(dpsAilments?.guide),
	};
}

/** R-17x: the numbers leave out what is above the limit, so the line goes above the cards. */
export const ailmentsAtLimit = (
	compare: Parameters<typeof atLimit>[0],
): boolean => Object.values(atLimit(compare)).some(Boolean);

function limitSentence(
	compare: Parameters<typeof atLimit>[0],
): string | undefined {
	const { user, guide } = atLimit(compare);
	if (!user && !guide) return undefined;
	const [whose, effect] = !guide
		? ["yours is", "a change to it can read +0.0 %"]
		: !user
			? ["the guide's is", "the comparison leaves out anything above it"]
			: [
					"both builds are",
					"a change to yours can read +0.0 %, and the comparison leaves out anything above it",
				];
	return `Path of Building counts at most ${DOT_CAP.toLocaleString("en-US")} DPS of damage over time, and ${whose} at that limit: ${effect}.`;
}

type AilmentReport = Pick<
	CompareReport,
	"dpsAilments" | "profiles" | "mainSkill"
>;

/** The poison, bleed and ignite that are over 1 % of a build's DPS, when the report's DPS counts them. */
export function ailmentsInDps(
	compare: AilmentReport,
	side: "guide" | "user",
): DpsAilment[] {
	const main = compare.mainSkill[side];
	const total =
		compare.profiles?.realistic[side]?.CombinedDPS ??
		main.CombinedDPS + (main.minion?.CombinedDPS ?? 0);
	return AILMENTS.filter(
		(a) => (compare.dpsAilments?.[side]?.[a] ?? 0) > total / 100,
	);
}

/**
 * R-17x: the line that names the damage over time in the report's DPS; undefined when there is none, or when
 * it is under 1 % of the DPS of each build.
 */
export function dpsAilmentsNote(
	compare: AilmentReport & Pick<CompareReport, "dpsComparable">,
): string | undefined {
	const counted = compare.dpsAilments;
	if (!counted) return undefined;
	const { guide, user } = counted;
	const either = [
		...ailmentsInDps(compare, "guide"),
		...ailmentsInDps(compare, "user"),
	];
	const all = AILMENTS.filter((a) => either.includes(a));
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
	const limit = limitSentence(compare);
	if (limit !== undefined) sentences.push(limit);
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
