/**
 * R-10d, R-11i (spec/R-10.md, spec/R-11.md): the words for what a card's number rests on. The figures are
 * measured in src/compare/card-checks.ts.
 */
import type {
	CardCheck,
	CompareReport,
	ConditionCheck,
} from "../compare/types.ts";
import {
	dpsPhrase,
	formatPct,
	type RankedDifference,
	verdictOf,
} from "./render.ts";

export type CardNotes = {
	/** Replaces the verdict "adopt": the change is not a gain in a state the player's own build asks for. */
	depends?: string;
	/** "Label: text" lines */
	remarks: string[];
};

/** How a "depends" verdict starts; the page tells it from "adopt" by it. */
export const DEPENDS_START = "it depends on the fight";

const QUESTIONS: readonly [RegExp, string, string][] = [
	[/^Are you (.+)$/, "you are", "you are not"],
	[/^Is (?:the )?enemy (.+)$/, "the enemy is", "the enemy is not"],
	[/^Do you have (.+)$/, "you have", "you do not have"],
	[/^Do you (.+)$/, "you", "you do not"],
	[/^Have you (.+)$/, "you have", "you have not"],
];

/** PoB2's option label as part of a sentence: "Is the enemy Shocked?" -> "the enemy is Shocked". */
export function conditionPhrase(label: string, on: boolean): string {
	const text = label.trim().replace(/[?:]+$/, "");
	for (const [pattern, yes, no] of QUESTIONS) {
		const m = pattern.exec(text);
		if (m) return `${on ? yes : no} ${m[1]}`;
	}
	return `Path of Building's "${text}" is ${on ? "on" : "off"}`;
}

const figure = (c: ConditionCheck): string =>
	c.dpsPercent !== undefined
		? dpsPhrase(c.dpsPercent)
		: `EHP ${formatPct(c.ehpPercent ?? 0)}`;

const listed = (parts: readonly string[]): string =>
	parts.length < 2
		? parts.join("")
		: `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

function conditionNotes(
	entry: RankedDifference,
	conditions: readonly ConditionCheck[],
): CardNotes {
	const lost: ConditionCheck[] = [];
	const weaker: ConditionCheck[] = [];
	for (const c of conditions) {
		const value = c.dpsPercent ?? c.ehpPercent ?? 0;
		const own =
			c.dpsPercent !== undefined ? entry.dpsPercent : entry.ehpPercent;
		const verdict = verdictOf({
			...entry,
			...(c.dpsPercent !== undefined
				? { dpsPercent: value }
				: { ehpPercent: value }),
		});
		if (verdict !== "adopt" || Number(value.toFixed(1)) <= 0) lost.push(c);
		else if (value < own / 2) weaker.push(c);
	}
	const when = (cs: readonly ConditionCheck[]) =>
		listed(
			cs.map((c) => `${figure(c)} when ${conditionPhrase(c.label, c.on)}`),
		);
	return {
		...(lost.length > 0
			? {
					depends: `${DEPENDS_START}. ${when(lost)}; the number above is for when ${lost.length === 1 ? "that is not true" : "none of that is true"}`,
				}
			: {}),
		remarks: weaker.length > 0 ? [`Careful: only ${when(weaker)}`] : [],
	};
}

const checkOf = (
	entry: Pick<RankedDifference, "source" | "key">,
	compare: CompareReport,
): CardCheck | undefined =>
	compare.cardChecks?.find(
		(c) => c.source === entry.source && c.key === entry.key,
	);

/** What the entry's card says beyond its number; empty for an entry with no check. */
export function cardNotes(
	entry: RankedDifference,
	compare: CompareReport,
): CardNotes {
	const check = checkOf(entry, compare);
	const notes = conditionNotes(entry, check?.conditions ?? []);
	return check?.dpsWithoutCulling === undefined
		? notes
		: {
				...notes,
				remarks: [
					...notes.remarks,
					`Mostly Culling Strike: Path of Building counts killing enemies early as extra DPS. Without that part: ${dpsPhrase(check.dpsWithoutCulling)}`,
				],
			};
}
