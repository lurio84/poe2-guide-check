/**
 * R-11-whole-change: a piece that is a loss alone and part of a gain. "Yours is better, keep it" on its card would
 * contradict the measured whole change, so the whole is the entry with the card and each piece says so. So would
 * "Only one fits" on a jewel of an adopted jewel set, where they all fit.
 */

import type { CompareReport } from "../compare/types.ts";
import type { RankedDifference } from "./render.ts";
import { combinedMeasurement } from "./top-detail.ts";
import { USABLE_CARD_MIN_PCT, usableGain } from "./usable-cards.ts";

type Entry = RankedDifference;

/** Start `instead` when the whole change is the one to make. */
const DO_INSTEAD = "Do this instead: ";
const BUT_DEPENDS = ", but it depends on the fight";
const DO_INSTEAD_DEPENDS = `Do this instead${BUT_DEPENDS}: `;

/** The change to make in place of a piece that is a loss alone, as its row's few words; undefined for any other row. */
export function insteadWords({
	instead,
}: Pick<Entry, "instead">): string | undefined {
	const start = [DO_INSTEAD, DO_INSTEAD_DEPENDS].find((s) =>
		instead?.startsWith(s),
	);
	if (!instead || !start) return undefined;
	const act = instead.slice(start.length).replace(/ together$/, "");
	return start === DO_INSTEAD ? act : `${act}${BUT_DEPENDS}`;
}

/** A ranked loop entry of several pieces, and the ranked Compare rows of its pieces, at least one of them a loss alone. */
export type WholeChange = { whole: Entry; parts: Entry[] };

const isGain = (e: Entry): boolean =>
	e.verdict === "adopt" || e.verdict === "try";
const isLoss = (e: Entry): boolean =>
	e.verdict === "keep-yours" || e.verdict === "not-counted";

/** The gain by the numbers shown, whether or not the player can make the change now. */
const shownGain = (e: Entry): number => usableGain({ ...e, needs: undefined });

/** Which whole changes this rule is for. `verdict`: how to ask an entry's, which it may not have yet. */
export function findWholeChanges(
	loopEntries: readonly Entry[],
	rowsOf: (whole: Entry) => readonly Entry[],
	compare: CompareReport,
	verdict: (e: Entry) => Entry["verdict"],
): WholeChange[] {
	return loopEntries.flatMap((whole) => {
		if (!isGain({ ...whole, verdict: verdict(whole) })) return [];
		const parts = rowsOf(whole).filter((row) => {
			const c = combinedMeasurement(row.key, compare);
			return c && whole.flags.includes(c.setKey);
		});
		return parts.some(
			(p) => p.oneOf !== undefined || isLoss({ ...p, verdict: verdict(p) }),
		)
			? [{ whole, parts }]
			: [];
	});
}

/** As the report prints it, to one decimal: figures the reader cannot tell apart are a tie. */
const printed = (pct: number): number => Number(pct.toFixed(1));

/** The smaller of an entry's two changes, the one `usableGain` leaves out. */
const otherGain = ({ dpsPercent, ehpPercent }: Entry): number =>
	printed(
		Math.abs(dpsPercent) > Math.abs(ehpPercent) ? ehpPercent : dpsPercent,
	);

/** Over 0 when `a` shows more than `b`: by the bigger change, then, on a tie, by the other one. */
const shownOver = (a: Entry, b: Entry): number =>
	printed(shownGain(a)) - printed(shownGain(b)) || otherGain(a) - otherGain(b);

/**
 * The gaining piece to keep a card for: one that alone is as good as the whole or better (it is the smaller change),
 * or one to change while the whole must wait.
 */
function betterPart({ whole, parts }: WholeChange): Entry | undefined {
	const over = (a: Entry, b: Entry): number =>
		printed(usableGain(a)) - printed(usableGain(b)) || shownOver(a, b);
	const [best] = parts.filter(isGain).sort((a, b) => over(b, a));
	if (!best || over(best, whole) < 0) return undefined;
	return shownOver(best, whole) >= 0 || usableGain(best) >= USABLE_CARD_MIN_PCT
		? best
		: undefined;
}

/** What `markWholeChanges` decided about one whole change: `better` alone is enough, and `parts` are the rows to tell. */
export type MarkedChange = {
	whole: Entry;
	better?: Entry;
	parts: { row: Entry; gain: boolean }[];
};

/**
 * Gives the card to the whole change, or to the piece that alone gains more. A piece the player can change now keeps
 * its own card while the whole, a bigger gain, needs something first.
 */
export function markWholeChanges(
	changes: readonly WholeChange[],
): MarkedChange[] {
	return changes.map((change) => {
		const { whole, parts } = change;
		const best = betterPart(change);
		// With a better piece the others that gain are changes of their own.
		const told = parts.filter((p) => p !== best && !(best && isGain(p)));
		for (const p of told) {
			p.mergedInto = whole.key;
			// Together they all fit.
			delete p.oneOf;
		}
		// By the numbers shown, so not only because the whole must wait.
		const beaten = best !== undefined && shownOver(best, whole) >= 0;
		if (beaten) whole.mergedInto = best.key;
		return {
			whole,
			...(beaten ? { better: best } : {}),
			parts: told.map((row) => ({ row, gain: isGain(row) })),
		};
	});
}

/** How the piece that has the card does against the whole, before "than/as the whole". */
function againstWhole(better: Entry, whole: Entry): [string, string] {
	if (printed(shownGain(better)) > printed(shownGain(whole)))
		return ["gains more", "than"];
	return otherGain(better) > otherGain(whole)
		? ["does better", "than"]
		: ["gains as much", "as"];
}

/** What a row says about the whole change it is a piece of: its flag, and the line of its panel. */
function pieceWords(
	{ whole, better }: MarkedChange,
	{ row, gain }: MarkedChange["parts"][number],
	compare: CompareReport,
	figures: (e: Entry) => string,
): [flag: string, panel?: string] | undefined {
	const c = combinedMeasurement(row.key, compare);
	if (!c) return undefined;
	if (better) {
		const [does, than] = againstWhole(better, whole);
		const why = `${combinedMeasurement(better.key, compare)?.alone} ${does} ${than} ${c.whole}`;
		return [why, `Careful: ${why}`];
	}
	const act = c.together.replace(/^if you /, "");
	const depends = whole.verdict === "depends";
	const end = `${depends ? ", but that depends on the fight" : ""} (${figures(whole)})`;
	if (!gain)
		return [
			`${act} instead${end}`,
			`${depends ? DO_INSTEAD_DEPENDS : DO_INSTEAD}${act}`,
		];
	// Not "instead": the row's own verdict is to adopt it.
	if (shownOver(whole, row) > 0)
		return [
			`${c.gainsMore}${end}`,
			`Better still${depends ? BUT_DEPENDS : ""}: ${act}`,
		];
	// The row shows as much or more, but only the whole can be used now.
	return [`${c.whole}: ${figures(whole)}`];
}

/**
 * Tells the rows of each marked change which change to make. After the cards are checked (R-10d), so that a whole
 * change that depends on the fight is not advised without saying so.
 */
export function tellPieces(
	marked: readonly MarkedChange[],
	compare: CompareReport,
	figures: (e: Entry) => string,
): void {
	const flag = (e: Entry, text: string) => {
		if (!e.flags.includes(text)) e.flags.push(text);
	};
	for (const change of marked) {
		const { whole, better, parts } = change;
		if (better)
			flag(
				whole,
				`${combinedMeasurement(better.key, compare)?.alone} ${againstWhole(better, whole)[0]}`,
			);
		for (const part of parts) {
			const [text, panel] = pieceWords(change, part, compare, figures) ?? [];
			if (text) flag(part.row, text);
			if (panel) part.row.instead = panel;
		}
	}
}
