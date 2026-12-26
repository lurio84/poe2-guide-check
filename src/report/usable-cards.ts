/**
 * R-11-usable: the cards are changes the user can make now. A change with something unmet (R-08-usable)
 * takes a card only when too few usable ones are left; the better ones it leaves out are listed below.
 */

import type {
	ClassifiedUnit,
	Row,
	Usable,
	UsableNow,
} from "../compare/types.ts";
import { needsText } from "../compare/usable.ts";

/** A smaller change is no reason to leave a bigger, not yet usable one out of the cards (R-07 minor units). */
export const USABLE_CARD_MIN_PCT = 0.5;

type Numbers = { dpsPercent: number; ehpPercent: number } & Usable;

const dominant = (dps: number, ehp: number): number =>
	Math.abs(dps) > Math.abs(ehp) ? dps : ehp;

/** The gain the user gets now: the change's own number, its usable level's, or 0 when it cannot be done yet. */
export function usableGain(entry: Numbers): number {
	if (!entry.needs?.length) return dominant(entry.dpsPercent, entry.ehpPercent);
	const now = entry.usableNow;
	return now ? Math.max(0, dominant(now.dpsPct, now.ehpPct)) : 0;
}

/** `adopt` entries (ranked order) in the order they take the cards. */
export function cardOrder<T extends Numbers>(adopt: readonly T[]): T[] {
	const gains = adopt.map((entry) => ({ entry, gain: usableGain(entry) }));
	const usable = gains.filter((g) => g.gain >= USABLE_CARD_MIN_PCT);
	return [
		...usable.sort((a, b) => b.gain - a.gain),
		...gains.filter((g) => g.gain < USABLE_CARD_MIN_PCT),
	].map((g) => g.entry);
}

/** The not yet usable entries left out of the cards that are worth more than some card, by the numbers shown. */
export function betterButUnusable<T extends Numbers>(
	adopt: readonly T[],
	cards: readonly T[],
): T[] {
	const shown = (e: T) => dominant(e.dpsPercent, e.ehpPercent);
	const least = Math.min(...cards.map(shown));
	return adopt.filter(
		(e) => e.needs?.length && !cards.includes(e) && shown(e) > least,
	);
}

/** Copies `needs` and `usableNow` from the entry's row or units, and its sentence into the flags. */
export function attachUsable(
	entry: { flags: string[] } & Usable,
	from: readonly (Row | ClassifiedUnit)[],
): void {
	const source = from.find((s) => s.needs?.length);
	const text = needsText(source?.needs);
	if (!source?.needs || text === undefined) return;
	entry.needs = source.needs;
	if (source.usableNow) entry.usableNow = source.usableNow;
	if (!entry.flags.includes(text)) entry.flags.push(text);
}

type Format = (dpsPercent: number, ehpPercent: number) => string;

/** The level the gem would have, the corruption of the user's own gem included. */
export const levelInUse = ({ level, corruptLevel = 0 }: UsableNow): number =>
	corruptLevel === 0 ? level : Math.max(level + corruptLevel, 1);

/** "level 15", or "level 16 (15 +1 corruption)" when the user's own gem is corrupted, as on the card's sides. */
function levelText(now: UsableNow): string {
	const { level, corruptLevel = 0 } = now;
	if (corruptLevel === 0) return `level ${level}`;
	const sign = corruptLevel > 0 ? "+" : "-";
	return `level ${levelInUse(now)} (${level} ${sign}${Math.abs(corruptLevel)} corruption)`;
}

/** A card of the top list: "adopt", "try", or "depends" when it was one until its conditions were checked (R-10d). */
const isTopCard = (verdict: string | undefined): boolean =>
	verdict === "adopt" || verdict === "try" || verdict === "depends";

/** The card's own lines, as `Label: text`: what is missing, and what the user gets now. */
export function usableRemarks(
	entry: Numbers & { verdict?: string },
	format: Format,
): string[] {
	const text = needsText(entry.needs);
	if (text === undefined || !isTopCard(entry.verdict)) return [];
	const now = entry.usableNow;
	return [
		`Not usable yet: ${text}`,
		...(now
			? [`Usable now: ${levelText(now)}, ${format(now.dpsPct, now.ehpPct)}`]
			: []),
	];
}

/** The card's flags without the sentence its remarks already say. */
export function cardFlags(
	entry: { flags: string[]; verdict?: string } & Usable,
): string[] {
	const text = isTopCard(entry.verdict) ? needsText(entry.needs) : undefined;
	return entry.flags.filter((f) => f !== text);
}

/** The Checklist line's ending: what the change leaves unmet. */
export function needsNote(unit: Pick<Usable, "needs">): string {
	const text = needsText(unit.needs);
	return text === undefined ? "" : `; ${text}`;
}

/** How many better changes get a line of their own; the others are counted. */
const NOT_YET_LINES = 3;

/** One Summary line per better change that has no card because the user cannot make it yet. `format` leaves out a figure that reads 0.0. */
export function notYetLines(
	entries: readonly (Numbers & { name: string })[],
	format: Format,
): string[] {
	const lines = entries.slice(0, NOT_YET_LINES).map((e) => {
		const now = e.usableNow;
		const instead = now
			? `; ${levelText(now)} works now (${format(now.dpsPct, now.ehpPct)})`
			: "";
		return `Not shown above: ${e.name} is a bigger gain than one of the cards above (${format(e.dpsPercent, e.ehpPercent)}), but you can't use it yet: ${needsText(e.needs)}${instead}.`;
	});
	const more = entries.length - lines.length;
	return more > 0
		? [
				...lines,
				`Not shown above: and ${more} more you can't use yet, see Ranked differences.`,
			]
		: lines;
}
