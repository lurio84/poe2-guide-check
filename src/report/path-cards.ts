/** R-11-path: a guide passive path is one ranked change with its points; how it is named, and what two paths share. */
import type { ClassifiedUnit, CompareReport } from "../compare/types.ts";
import { formatPct, type RankedDifference } from "./render.ts";
import {
	type NodeNames,
	socketNodeNames,
	treeUnitLabel,
} from "./tree-label.ts";

type TreeUnit = Extract<ClassifiedUnit, { kind: "tree" }>;
type Entry = RankedDifference;
type UnitsOf = (e: Entry) => readonly ClassifiedUnit[];

const NAMES_SHOWN = 3;

/** "Raw Power (weapon set 1)", or the first passives of a group that leads to no notable. */
function pathLabel(
	u: TreeUnit,
	nodeNames: NodeNames,
	mapping: CompareReport["weaponSetMapping"],
): string {
	const names = new Set(
		u.nodes.map((id) => nodeNames?.[String(id)]?.trim() || `node ${id}`),
	);
	if (u.name || names.size <= NAMES_SHOWN)
		return treeUnitLabel(u, nodeNames, mapping);
	return `${[...names].slice(0, NAMES_SHOWN).join(", ")} and ${names.size - NAMES_SHOWN} more`;
}

/** "Path to Raw Power: 4 passive points" */
export function pathTitle(u: TreeUnit, compare: CompareReport): string {
	const label = pathLabel(
		u,
		socketNodeNames(compare),
		compare.weaponSetMapping,
	);
	return `${u.name ? "Path to" : "Passives"} ${label}: ${u.nodes.length} passive points`;
}

/**
 * What taking the guide's path costs, for a change that is one path or one passive, or a jewel that needs a path to a
 * new socket; its number is only what it adds. Ascendancy passives have no such change: Path of Building's Compare does not measure them.
 */
export function pathCostRemark(
	units: readonly ClassifiedUnit[],
): string | undefined {
	const [u] = units;
	if (units.length !== 1 || !u) return undefined;
	const n =
		u.kind === "tree" && u.op === "add"
			? u.nodes.length
			: u.kind === "jewel"
				? (u.place?.points ?? 0)
				: 0;
	if (n === 0) return undefined;
	return `Cost: ${n} passive point${n === 1 ? "" : "s"}. If you have none free, you have to give up others, and what you lose with those is not counted here.`;
}

/** The guide's jewel or charm of a change that is only that, and the socket or slot it fills. */
function filledPlace([u, ...more]: readonly ClassifiedUnit[]):
	| { item: string; word: "socket" | "slot"; at: number | string }
	| undefined {
	if ((u?.kind !== "jewel" && u?.kind !== "item") || !u.guide || more.length)
		return undefined;
	const item = u.guide.name;
	if (u.kind === "jewel")
		return { item, word: "socket", at: u.place?.nodeId ?? u.nodeId };
	return u.slot.startsWith("Charm ")
		? { item, word: "slot", at: u.slot }
		: undefined;
}

/** A jewel or charm measured where a better-ranked card already puts one: only one of them fits. Per card, gains only. */
export function sameSocketRemarks(
	cards: readonly Entry[],
	unitsOf: UnitsOf,
): Map<Entry, string> {
	const out = new Map<Entry, string>();
	const taken = new Map<number | string, string>();
	for (const entry of cards) {
		const place = filledPlace(unitsOf(entry));
		if (!place || !isGain(entry)) continue;
		const other = taken.get(place.at);
		if (other === undefined) taken.set(place.at, place.item);
		else
			out.set(
				entry,
				`Same ${place.word}: the card of ${other} uses it too, so only one of the two fits there.`,
			);
	}
	return out;
}

/**
 * The words for what the player cannot take as they are: a path, or a skill that comes with a passive they lack
 * (R-08-usable item 8). Undefined for any other unit.
 */
export const notConnectedText = (u: ClassifiedUnit): string | undefined =>
	((u.kind === "tree" && u.apart) || (u.kind === "skill-group" && u.locked)) &&
	u.measuredBy === "none" &&
	"note" in u
		? `not measured: ${u.note}`
		: undefined;

/**
 * The `node:` rows that are only parts of a path, or of one that is not measured: they stay in the JSON and are
 * neither ranked nor listed. A passive that is a path by itself keeps its row.
 */
export function pathPartRows(units: readonly ClassifiedUnit[]): Set<string> {
	const parts = new Set<string>();
	const own = new Set<string>();
	for (const u of units) {
		if (u.kind !== "tree" || u.op !== "add") continue;
		if (u.measuredBy === "compare") for (const k of u.rowKeys) own.add(k);
		else for (const id of u.nodes) parts.add(`node:${id}`);
	}
	for (const k of own) parts.delete(k);
	return parts;
}

/** The guide passives an entry would add; undefined when it is not about passives. */
function passivesOf(e: Entry, unitsOf: UnitsOf): Set<number> | undefined {
	const row = /^node:(\d+)$/.exec(e.key)?.[1];
	if (row) return new Set([Number(row)]);
	const [u, ...more] = unitsOf(e);
	return u?.kind === "tree" && more.length === 0 ? new Set(u.nodes) : undefined;
}

const sharedCount = (a: ReadonlySet<number>, b: ReadonlySet<number>): number =>
	[...a].filter((id) => b.has(id)).length;

const isGain = (e: Entry): boolean =>
	e.verdict === "adopt" || e.verdict === "try";

/**
 * Two cards never say the same passives twice: a path that lies whole in a better-ranked card's path, or holds it
 * whole, gets no card (`mergedInto`), and the next entry takes its place. Never a gain into a loss or a loss into a gain:
 * they are different advice. When both show the same figures, the one with fewer points has the card.
 */
export function mergeContainedPaths(
	ranked: readonly Entry[],
	cardsOf: (ranked: readonly Entry[]) => readonly Entry[],
	unitsOf: UnitsOf,
): void {
	const shown = (e: Entry): string =>
		[e.dpsPercent, e.ehpPercent].map((n) => formatPct(n)).join();
	/** A shorter path inside this one with the same figures: the other points add nothing. */
	const shorter = (entry: Entry, ids: ReadonlySet<number>) =>
		ranked.find((e) => {
			if (e.mergedInto !== undefined || isGain(e) !== isGain(entry))
				return false;
			const own = shown(e) === shown(entry) && passivesOf(e, unitsOf);
			return own && own.size < ids.size && sharedCount(own, ids) === own.size;
		});
	const next = (): boolean => {
		const cards = new Set(cardsOf(ranked));
		const above: { entry: Entry; ids: Set<number> }[] = [];
		for (const entry of ranked) {
			const ids = cards.has(entry) ? passivesOf(entry, unitsOf) : undefined;
			if (!ids) continue;
			const less = shorter(entry, ids);
			if (less) {
				entry.mergedInto = less.key;
				return true;
			}
			const same = above.find(
				(a) =>
					isGain(a.entry) === isGain(entry) &&
					sharedCount(a.ids, ids) === Math.min(a.ids.size, ids.size),
			);
			if (same) {
				entry.mergedInto = same.entry.key;
				return true;
			}
			above.push({ entry, ids });
		}
		return false;
	};
	while (next());
}

/** "Shared points: 4 of its 7 points are also in the path to Raw Power.", per card that shares some with a better-ranked one. */
export function sharedPointRemarks(
	cards: readonly Entry[],
	unitsOf: UnitsOf,
	compare: CompareReport,
): Map<Entry, string> {
	const out = new Map<Entry, string>();
	const above: { ids: Set<number>; label: string }[] = [];
	for (const entry of cards) {
		const [unit] = unitsOf(entry);
		const ids = passivesOf(entry, unitsOf);
		if (!ids || unit?.kind !== "tree") continue;
		const [most] = above
			.map((a) => ({ ...a, n: sharedCount(a.ids, ids) }))
			.sort((a, b) => b.n - a.n);
		if (most && most.n > 0)
			out.set(
				entry,
				`Shared points: ${most.n} of its ${ids.size} points ${most.n === 1 ? "is" : "are"} also in the path to ${most.label}.`,
			);
		above.push({
			ids,
			label: pathLabel(
				unit,
				socketNodeNames(compare),
				compare.weaponSetMapping,
			),
		});
	}
	return out;
}
