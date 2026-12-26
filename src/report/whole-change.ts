/**
 * R-11-whole-change: a piece that is a loss alone and part of a gain. "Yours is better, keep it" on its card would
 * contradict the measured whole change, so the whole is the entry with the card and each piece says so.
 */

import type { CompareReport } from "../compare/types.ts";
import type { RankedDifference } from "./render.ts";
import { combinedMeasurement } from "./top-detail.ts";
import { USABLE_CARD_MIN_PCT, usableGain } from "./usable-cards.ts";

type Entry = RankedDifference;

/** Starts `instead` when the whole change is the one to make. */
export const DO_INSTEAD = "Do this instead: ";

/** A ranked loop entry of several pieces, and the ranked Compare rows of its pieces, at least one of them a loss alone. */
export type WholeChange = { whole: Entry; parts: Entry[] };

const isGain = (e: Entry): boolean =>
	e.verdict === "adopt" || e.verdict === "try";
const isLoss = (e: Entry): boolean =>
	e.verdict === "keep-yours" || e.verdict === "not-counted";

/** The gain by the numbers shown, whether or not the player can make the change now. */
const shownGain = (e: Entry): number => usableGain({ ...e, needs: undefined });

/** Which whole changes this rule is for. `verdict` is asked here because the entries have none yet. */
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
		return parts.some((p) => isLoss({ ...p, verdict: verdict(p) }))
			? [{ whole, parts }]
			: [];
	});
}

/** The gaining piece to keep a card for: one that alone gains more than the whole, or one to change while the whole must wait. */
function betterPart({ whole, parts }: WholeChange): Entry | undefined {
	const gains = (e: Entry) => [usableGain(e), shownGain(e)] as const;
	const more = (a: Entry, b: Entry): number => {
		const [x, y] = [gains(a), gains(b)];
		return x[0] - y[0] || x[1] - y[1];
	};
	const [best] = parts.filter(isGain).sort((a, b) => more(b, a));
	if (!best || more(best, whole) <= 0) return undefined;
	return shownGain(best) >= shownGain(whole) ||
		usableGain(best) >= USABLE_CARD_MIN_PCT
		? best
		: undefined;
}

/**
 * Gives the card to the whole change, or to the piece that alone gains more, and tells the other rows which one it
 * is. A piece the player can change now keeps its own card while the whole, a bigger gain, needs something first.
 */
export function markWholeChanges(
	changes: readonly WholeChange[],
	compare: CompareReport,
	figures: (e: Entry) => string,
): void {
	const say = (e: Entry, flag: string, instead?: string) => {
		if (!e.flags.includes(flag)) e.flags.push(flag);
		if (instead) e.instead = instead;
	};
	for (const change of changes) {
		const { whole, parts } = change;
		const better = betterPart(change);
		// By the numbers shown, so not only because the whole must wait.
		const beaten =
			better !== undefined && shownGain(better) >= shownGain(whole);
		const alone = better && combinedMeasurement(better.key, compare)?.alone;
		if (beaten) {
			whole.mergedInto = better.key;
			say(whole, `${alone} gains more`);
		}
		for (const part of parts) {
			// With a better piece the others that gain are changes of their own.
			if (part === better || (better && isGain(part))) continue;
			const c = combinedMeasurement(part.key, compare);
			if (!c) continue;
			part.mergedInto = whole.key;
			if (beaten) {
				const why = `${alone} gains more than ${c.whole}`;
				say(part, why, `Careful: ${why}`);
			} else {
				const act = c.together.replace(/^if you /, "");
				say(part, `${act} instead (${figures(whole)})`, `${DO_INSTEAD}${act}`);
			}
		}
	}
}
