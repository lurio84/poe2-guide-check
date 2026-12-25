/** R-11m (spec/R-11.md): the lines of the two sides of a card that Path of Building does not count, and what the card says. */
import type { ClassifiedUnit, DpsAilment } from "../compare/types.ts";
import { dpsPhrase, formatPct, type RankedDifference } from "./render.ts";

/** A line and, for a gem or passive, whose it is. */
export type UncountedLine = { line: string; of?: string };

/** On an entry: the uncounted lines one side of it has and the other has not. */
export type Unread = {
	whose: "guide's" | "yours";
	/** On a "yours is better" they could turn: the guide's lines about the change that decides it. */
	deciding: UncountedLine[];
	other: UncountedLine[];
};

type Side = "guide" | "user";

/** What an item gives by itself, says about crafting, or costs its wearer. */
const SKIPPED =
	/^(grants skill|can roll|can have|used when|corrupting|lose|take)\b/i;
/** Lines no damage or EHP number holds, or that make it worse. */
const NEVER_DECIDES =
	/quantity of gold|experience|recover|regenerat|leech|recoup|\bbreaks? (?:\S+ ){0,2}armour|duration|glory|^runic ward: |\b(less|reduced|fewer|lower|slower|cannot)\b/i;
/** Only a limit or a cost: no line of these makes the skill deal more. */
const DRAWBACK =
	/\bcan only\b|\bonly roll\b|\bnot contribute\b|^you are dazed\b|\btake damage equal\b|\bdamage to you\b/i;
const ON_ENEMIES =
	/^inflict\b|\b(you|skill) inflict|\binflicted\b|\bsupported (skills|attacks)\b|^(bonded: )?enemies (in|you)\b|\bignit(e|ing) enemies\b/i;
const ON_YOU = /hitting you|\btaken from\b|\bprevented\b/i;
/** More hits of the skill itself. */
const MORE_HITS =
	/\badditional (aftershock|bolt|fissure|projectile|trap)s?\b(?! when forking)|\b(branch|echo|repeat)\b.* times?\b|\bperformed twice\b/i;
const DECIDES = {
	dps: (line: string) =>
		(/damage|critical|penetrat|(?<!movement )speed/i.test(line) ||
			MORE_HITS.test(line)) &&
		!ON_YOU.test(line),
	ehp: (line: string) =>
		/resist|armour|evasion|energy shield|\blife\b|\bblock|deflect|runic ward|\bguard\b|damage taken|hitting you/i.test(
			line,
		) && !ON_ENEMIES.test(line),
};

/** How hard an ailment hits: it matters where the build's DPS counts that ailment (R-17x). */
const AILMENT_STRENGTH = /\bmagnitudes?\b|\baggravat/i;
const AILMENT: Readonly<Record<DpsAilment, RegExp>> = {
	poison: /poison/i,
	bleed: /bleed/i,
	ignite: /ignite/i,
};

/** `ailments`: the ones the player's DPS counts. */
export const decides = (
	line: string,
	metric: "dps" | "ehp",
	ailments: readonly DpsAilment[] = [],
): boolean =>
	!NEVER_DECIDES.test(line) &&
	!DRAWBACK.test(line) &&
	(DECIDES[metric](line) ||
		(metric === "dps" &&
			AILMENT_STRENGTH.test(line) &&
			ailments.some((a) => AILMENT[a].test(line))));

/** The gems of a skill group are not read: most of what a skill's text says is no number of the build. */
function linesOf(unit: ClassifiedUnit, side: Side): UncountedLine[] {
	switch (unit.kind) {
		case "item":
		case "jewel":
			return (unit[side]?.uncounted ?? []).map((line) => ({
				line,
				of: unit[side]?.name ?? "",
			}));
		case "support": {
			const gem = unit[side];
			return gem?.enabled
				? (gem.uncounted ?? []).map((line) => ({ line, of: unit.name }))
				: [];
		}
		case "tree":
		case "ascendancy":
			return (unit.op === "add") === (side === "guide")
				? (unit.uncounted ?? [])
				: [];
		default:
			return [];
	}
}

const withoutNumbers = (line: string): string => line.replace(/[\d.]+/g, "#");

/** The uncounted lines `side` has and the other side has not, whatever their numbers. */
function onlyOn(side: Side, units: readonly ClassifiedUnit[]): UncountedLine[] {
	const all = (s: Side) => units.flatMap((u) => linesOf(u, s));
	const theirs = new Set(
		all(side === "guide" ? "user" : "guide").map((l) => withoutNumbers(l.line)),
	);
	const items = units.filter((u) => u.kind === "item" || u.kind === "jewel");
	const seen = new Set<string>();
	return all(side)
		.filter(({ line }) => {
			const isNew = !SKIPPED.test(line) && !seen.has(line);
			seen.add(line);
			return isNew && !theirs.has(withoutNumbers(line));
		})
		.map((l) =>
			// The card already names its only item.
			items.length === 1 && items.length === units.length
				? { line: l.line }
				: l,
		);
}

/** A shown loss of this or more stays one unless a line at least doubles the stat, so no line turns the verdict. */
const TOO_BIG_TO_TURN = 50;

/** `metric`: the change the entry's verdict follows; `change`: how much it is, in percent; `ailments`: see `decides`. */
export function unreadLines(
	units: readonly ClassifiedUnit[],
	verdict: string | undefined,
	metric: "dps" | "ehp",
	change: number,
	ailments: readonly DpsAilment[],
): Unread | undefined {
	const keep = verdict === "keep-yours";
	if (!keep && verdict !== "adopt" && verdict !== "try") return undefined;
	const lines = onlyOn(keep ? "guide" : "user", units);
	if (lines.length === 0) return undefined;
	const canTurn = keep && Number(change.toFixed(1)) > -TOO_BIG_TO_TURN;
	const deciding = canTurn
		? lines.filter((l) => decides(l.line, metric, ailments))
		: [];
	const about = (l: UncountedLine) =>
		Number(decides(l.line, "dps", ailments) || decides(l.line, "ehp"));
	return {
		whose: keep ? "guide's" : "yours",
		deciding,
		other: lines
			.filter((l) => !deciding.includes(l))
			.sort((a, b) => about(b) - about(a)),
	};
}

const andMore = (lines: readonly unknown[]): string =>
	lines.length > 1 ? ` and ${lines.length - 1} more` : "";

/** What stands in for the verdict of a "yours is better" that an uncounted line could turn. */
export function noVerdictText(
	entry: RankedDifference,
	metric: "dps" | "ehp",
): string | undefined {
	const lines = entry.unread?.deciding ?? [];
	const [first] = lines;
	if (!first) return undefined;
	const figure =
		metric === "dps"
			? dpsPhrase(entry.dpsPercent)
			: `EHP ${formatPct(entry.ehpPercent)}`;
	return `No verdict: Path of Building does not count "${first.line}"${first.of ? ` (${first.of})` : ""}${andMore(lines)}, so the guide's may be better than ${figure} suggests.`;
}

/** The line about uncounted lines that do not decide the verdict. */
export function uncountedNote(unread: Unread | undefined): string[] {
	const [first] = unread?.other ?? [];
	return unread && first
		? [
				`Not counted by Path of Building: "${first.line}" (${unread.whose})${andMore(unread.other)}.`,
			]
		: [];
}
