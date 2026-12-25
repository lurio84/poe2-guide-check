/**
 * R-07 "Same item in another slot": which user charm or jewel each guide one is compared with.
 * The result names, for every guide charm and jewel, the user's slot or socket where it is compared;
 * nothing is moved in the guide build itself, so its own totals never see this.
 */
import { type ItemDiffUnit, normalizeItemText } from "./items.ts";
import {
	type CharmFact,
	type ItemFact,
	type ItemsFacts,
	type JewelFact,
	rawItemText,
} from "./types.ts";

/** Why a guide item has no place on the user's build: it is listed, never measured. */
export type UnplacedReason =
	/** A charm past the guide's own charm limit, and no place for it on the user's build. */
	| "guide-charm-limit"
	/** A charm past the guide's own charm limit that the user already wears. */
	| "guide-charm-worn"
	/** A charm the guide's PoB has unticked (only with preset "none": the others tick them all). */
	| "guide-charm-unticked"
	/** The user's charm slots are all in use: it is measured in place of the charms in `tryIn`. */
	| "no-free-charm-slot"
	/** The user's charm limit is 0. */
	| "no-charm-slots"
	/** No socket left to try the jewel in. */
	| "no-free-socket";

/** `to: null`: not compared: the user has the same item in `same`, or `unplaced` says why. */
export type Move<P> =
	| { from: P; to: P }
	| { from: P; to: null; same: P }
	| {
			from: P;
			to: null;
			unplaced: UnplacedReason;
			/** R-08-charm-place: the user's slots, in order, whose charm counts; it is measured in each of them. */
			tryIn?: P[];
	  };

/** Only the guide items that are not compared in their own slot or socket. */
export type GuidePlacement = {
	slots: Move<string>[];
	sockets: Move<number>[];
	/** The user's slots where a charm past the guide's own charm limit is tried. */
	overGuideLimit?: string[];
};

/** On the row of a charm in `overGuideLimit`. */
export const OVER_GUIDE_LIMIT_NOTE =
	"the guide's own build does not count this charm (over its charm limit)";

type Entry<P> = {
	place: P;
	/** Only items of one group are paired: charms that count or not; the jewel's socket class. */
	group: string;
	base: string;
	name: string;
	text: string;
	/** A charm PoB has unticked: a saved tick, not its position, keeps it from counting. */
	unticked?: boolean;
};

type Pairs<P> = {
	/** Same content, by guide entry. */
	same: Map<Entry<P>, Entry<P>>;
	/** Different items compared with each other, by guide entry. */
	different: Map<Entry<P>, Entry<P>>;
};

function pairEntries<P>(
	guide: readonly Entry<P>[],
	user: readonly Entry<P>[],
	/** User places that take part in the same-content match only. */
	reserved: ReadonlySet<P> = new Set(),
): Pairs<P> {
	type Rule = (g: Entry<P>, u: Entry<P>) => boolean;
	const free = new Set(user);
	const paired = new Set<Entry<P>>();
	const run = (rules: readonly Rule[], out: Map<Entry<P>, Entry<P>>) => {
		for (const rule of rules) {
			for (const g of guide) {
				if (paired.has(g)) continue;
				for (const u of free) {
					if (!rule(g, u)) continue;
					out.set(g, u);
					paired.add(g);
					free.delete(u);
					break;
				}
			}
		}
	};
	const group: Rule = (g, u) => g.group === u.group;
	const text: Rule = (g, u) => group(g, u) && g.text === u.text;
	const tick: Rule = (g, u) =>
		(g.unticked || u.unticked) === true && g.text === u.text;
	const base: Rule = (g, u) => group(g, u) && g.base === u.base;
	const name: Rule = (g, u) => base(g, u) && g.name === u.name;
	const place: Rule = (g, u) => g.place === u.place;
	const same: Pairs<P>["same"] = new Map();
	run(
		[
			(g, u) => text(g, u) && place(g, u),
			text,
			(g, u) => tick(g, u) && place(g, u),
			tick,
		],
		same,
	);
	for (const u of [...free]) if (reserved.has(u.place)) free.delete(u);
	const different: Pairs<P>["different"] = new Map();
	run(
		[
			(g, u) => name(g, u) && place(g, u),
			name,
			(g, u) => base(g, u) && place(g, u),
			base,
			group,
		],
		different,
	);
	return { same, different };
}

const entryOf = <P>(
	place: P,
	group: string,
	base: string,
	item: ItemFact,
): Entry<P> => ({
	place,
	group,
	base,
	name: item.name,
	text: normalizeItemText(rawItemText(item)),
});

function charmEntries(items: ItemsFacts): Entry<string>[] {
	const bySlot = new Map(items.slots.map((s) => [s.slot, s.item]));
	return (items.charms ?? []).flatMap((c) => {
		const item = bySlot.get(c.slot);
		if (!item) return [];
		const entry = entryOf(c.slot, c.counts ? "counts" : "unused", c.base, item);
		return [{ ...entry, unticked: c.unticked === true }];
	});
}

/** The user's empty charm slots, none above the charm limit and none when that many charms already count. */
function freeCharmSlots(
	user: ItemsFacts,
	worn: readonly Entry<string>[],
): string[] {
	const limit = user.charmLimit ?? 0;
	if (worn.filter((e) => e.group === "counts").length >= limit) return [];
	const filled = new Set(
		user.slots.filter((s) => s.item !== null).map((s) => s.slot),
	);
	return Array.from({ length: limit }, (_, i) => `Charm ${i + 1}`).filter(
		(slot) => !filled.has(slot),
	);
}

/**
 * The charms past the guide's own limit that no other pairing took: each against a charm of the user's that
 * counts and has no partner, else in a free slot, else without a place.
 */
function placeOverLimit(
	charms: readonly Entry<string>[],
	leftWorn: readonly Entry<string>[],
	free: readonly string[],
): Map<Entry<string>, string | UnplacedReason> {
	const out = new Map<Entry<string>, string | UnplacedReason>();
	const worn = new Set(leftWorn.map((u) => u.text));
	const tried = charms.filter((g) => !worn.has(g.text));
	for (const g of charms) if (worn.has(g.text)) out.set(g, "guide-charm-worn");
	const asCounted = new Map(tried.map((g) => [{ ...g, group: "counts" }, g]));
	const { different } = pairEntries([...asCounted.keys()], leftWorn);
	const slots = [...free];
	for (const [key, g] of asCounted)
		out.set(
			g,
			different.get(key)?.place ?? slots.shift() ?? "guide-charm-limit",
		);
	return out;
}

const isSlot = (s: string): boolean => s.startsWith("Charm ");

function placeCharms(
	guide: ItemsFacts,
	user: ItemsFacts,
): { slots: Move<string>[]; overGuideLimit?: string[] } {
	if (!guide.charms || !user.charms) return { slots: [] };
	const theirs = charmEntries(guide);
	const worn = charmEntries(user);
	const { same, different } = pairEntries(theirs, worn);
	const free = freeCharmSlots(user, worn);
	const tryIn = worn.filter((u) => u.group === "counts").map((u) => u.place);
	const moves: Move<string>[] = [];
	const over: Entry<string>[] = [];
	for (const g of theirs) {
		const twin = same.get(g);
		if (twin) {
			if (twin.place !== g.place)
				moves.push({ from: g.place, to: null, same: twin.place });
			continue;
		}
		const rival = different.get(g);
		if (!rival && g.group === "unused") {
			if (g.unticked)
				moves.push({
					from: g.place,
					to: null,
					unplaced: "guide-charm-unticked",
				});
			else over.push(g);
			continue;
		}
		const to = rival?.place ?? free.shift();
		if (to === undefined)
			moves.push({
				from: g.place,
				to: null,
				...(user.charmLimit
					? {
							unplaced: "no-free-charm-slot",
							...(tryIn.length > 0 ? { tryIn } : {}),
						}
					: { unplaced: "no-charm-slots" }),
			});
		else if (to !== g.place) moves.push({ from: g.place, to });
	}
	const paired = new Set([...same.values(), ...different.values()]);
	const left = worn.filter((u) => u.group === "counts" && !paired.has(u));
	const overGuideLimit: string[] = [];
	for (const [g, at] of placeOverLimit(over, left, free)) {
		const from = g.place;
		if (!isSlot(at)) {
			moves.push({ from, to: null, unplaced: at as UnplacedReason });
			continue;
		}
		overGuideLimit.push(at);
		if (at !== from) moves.push({ from, to: at });
	}
	return {
		slots: moves,
		...(overGuideLimit.length > 0 ? { overGuideLimit } : {}),
	};
}

/** A jewel whose own position matters (radius, distance to the class start) is compared per socket. */
const isMovable = (j: JewelFact): boolean =>
	j.base !== undefined && j.perSocket !== true;

const jewelEntries = (jewels: readonly JewelFact[]): Entry<number>[] =>
	jewels
		.filter(isMovable)
		.map((j) =>
			entryOf(j.nodeId, j.socketClass ?? "normal", j.base ?? "", j.item),
		);

function placeJewels(guide: ItemsFacts, user: ItemsFacts): Move<number>[] {
	if (!user.sockets) return [];
	const theirs = jewelEntries(guide.jewels);
	const worn = jewelEntries(user.jewels);
	const fixed = new Set(
		guide.jewels.filter((j) => !isMovable(j)).map((j) => j.nodeId),
	);
	const userFixed = new Set(
		user.jewels.filter((j) => !isMovable(j)).map((j) => j.nodeId),
	);
	const { same, different } = pairEntries(theirs, worn, fixed);
	const target = new Map<Entry<number>, number>();
	const taken = new Set(fixed);
	const assign = (g: Entry<number>, node: number) => {
		target.set(g, node);
		taken.add(node);
	};
	for (const [g, u] of different) assign(g, u.place);

	const allocated = new Set(user.sockets.map((s) => s.nodeId));
	const filled = new Set(user.jewels.map((j) => j.nodeId));
	const left = () => theirs.filter((g) => !same.has(g) && !target.has(g));
	// Its own socket, when the user's jewel there is only compared per socket.
	for (const g of left())
		if (userFixed.has(g.place) && !taken.has(g.place)) assign(g, g.place);
	// A free allocated socket of the same class: its own, else the lowest id.
	const freeSocket = (g: Entry<number>) =>
		(user.sockets ?? [])
			.filter(
				(s) =>
					(s.socketClass ?? "normal") === g.group &&
					!filled.has(s.nodeId) &&
					!taken.has(s.nodeId),
			)
			.map((s) => s.nodeId);
	for (const g of left())
		if (freeSocket(g).includes(g.place)) assign(g, g.place);
	for (const g of left()) {
		const node = freeSocket(g)[0];
		if (node !== undefined) assign(g, node);
	}
	// None: a guide socket the user has not allocated, where Compare measures the best socket.
	for (const g of left()) if (!allocated.has(g.place)) assign(g, g.place);
	for (const g of left()) {
		const node =
			theirs.find(
				(o) =>
					o.group === g.group && !allocated.has(o.place) && !taken.has(o.place),
			)?.place ??
			user.jewels.find(
				(j) =>
					!isMovable(j) &&
					(j.socketClass ?? "normal") === g.group &&
					!taken.has(j.nodeId),
			)?.nodeId;
		if (node !== undefined) assign(g, node);
	}

	const moves: Move<number>[] = [];
	for (const g of theirs) {
		const twin = same.get(g);
		const to = target.get(g);
		if (twin) {
			if (twin.place !== g.place)
				moves.push({ from: g.place, to: null, same: twin.place });
		} else if (to === undefined)
			moves.push({ from: g.place, to: null, unplaced: "no-free-socket" });
		else if (to !== g.place) moves.push({ from: g.place, to });
	}
	return moves;
}

/** Pure: where each guide charm and jewel is compared on the user's build. */
export function placeGuideItems(
	guide: ItemsFacts,
	user: ItemsFacts,
): GuidePlacement {
	return { ...placeCharms(guide, user), sockets: placeJewels(guide, user) };
}

/** Where a moved guide item stands in the comparison: the same item, on the user's. */
const placeOf = <P>(m: Move<P>): P | null =>
	m.to ?? ("same" in m ? m.same : null);

/** The guide's items as compared: moved ones in the user's slot or socket, the rest as they are. */
export function placedItems(
	guide: ItemsFacts,
	{ slots, sockets }: GuidePlacement,
): ItemsFacts {
	if (slots.length === 0 && sockets.length === 0) return guide;
	const itemIn = new Map(guide.slots.map((s) => [s.slot, s.item]));
	const placed = new Map(itemIn);
	for (const m of slots) placed.set(m.from, null);
	for (const m of slots) {
		const slot = placeOf(m);
		if (slot !== null) placed.set(slot, itemIn.get(m.from) ?? null);
	}
	const leaves = new Set(sockets.map((m) => m.from));
	const jewels = new Map(
		guide.jewels.filter((j) => !leaves.has(j.nodeId)).map((j) => [j.nodeId, j]),
	);
	for (const m of sockets) {
		const nodeId = placeOf(m);
		const jewel = guide.jewels.find((j) => j.nodeId === m.from);
		// A guide radius jewel keeps its socket, over a jewel the user already has there.
		if (nodeId !== null && jewel && !jewels.has(nodeId))
			jewels.set(nodeId, { ...jewel, nodeId });
	}
	return {
		...guide,
		slots: [...placed].map(([slot, item]) => ({ slot, item })),
		jewels: [...jewels.values()].sort((a, b) => a.nodeId - b.nodeId),
	};
}

/**
 * `units` (from the placed items) with the guide's real slot or socket where it differs, and one unit
 * for each guide item that has no place: item units first, then jewels, as R-07 orders them.
 */
export function withGuidePlaces(
	units: readonly ItemDiffUnit[],
	guide: ItemsFacts,
	{ slots, sockets, overGuideLimit = [] }: GuidePlacement,
): ItemDiffUnit[] {
	const slotFrom = new Map(slots.map((m) => [m.to, m.from]));
	const nodeFrom = new Map(sockets.map((m) => [m.to, m.from]));
	const items: ItemDiffUnit[] = [];
	const jewels: ItemDiffUnit[] = [];
	for (const u of units) {
		if (u.kind === "item") {
			const guideSlot = u.guide ? slotFrom.get(u.slot) : undefined;
			items.push({
				...u,
				...(guideSlot === undefined ? {} : { guideSlot }),
				...(u.guide && overGuideLimit.includes(u.slot)
					? { overGuideLimit: true as const }
					: {}),
			});
		} else {
			const guideNodeId = u.guide ? nodeFrom.get(u.nodeId) : undefined;
			jewels.push(guideNodeId === undefined ? u : { ...u, guideNodeId });
		}
	}
	const only = { user: null, sameName: false };
	for (const m of slots) {
		if (!("unplaced" in m)) continue;
		const item = guide.slots.find((s) => s.slot === m.from)?.item ?? null;
		const { from: slot, unplaced, tryIn } = m;
		items.push({
			kind: "item",
			slot,
			...only,
			guide: item,
			unplaced,
			...(tryIn ? { tryIn } : {}),
		});
	}
	for (const m of sockets) {
		if (!("unplaced" in m)) continue;
		const item = guide.jewels.find((j) => j.nodeId === m.from)?.item ?? null;
		const { from: nodeId, unplaced } = m;
		jewels.push({ kind: "jewel", nodeId, ...only, guide: item, unplaced });
	}
	return [...items, ...jewels];
}

/** A build's items read in two of its weapon sets: a charm counts, and a slot exists, if it does in either. */
export function inEitherWeaponSet(a: ItemsFacts, b: ItemsFacts): ItemsFacts {
	const charms = new Map((a.charms ?? []).map((c) => [c.slot, c]));
	for (const c of b.charms ?? []) {
		if (c.counts || !charms.has(c.slot)) charms.set(c.slot, c);
	}
	return {
		...a,
		charmLimit: Math.max(a.charmLimit ?? 0, b.charmLimit ?? 0),
		charms: [...charms.values()].sort((x, y) => (x.slot < y.slot ? -1 : 1)),
	};
}

/** `items` with the charm limit and counted charms PoB reads under another config (`measured`). */
export function withMeasuredCharms(
	items: ItemsFacts,
	measured: ItemsFacts,
): ItemsFacts {
	if (!items.charms) return items;
	const bySlot = new Map((measured.charms ?? []).map((c) => [c.slot, c]));
	return {
		...items,
		charmLimit: measured.charmLimit ?? 0,
		charms: items.charms.map(
			// PoB empties slots 4 to 6 when the measured limit is lower: such a charm does not count.
			({ slot, base }): CharmFact =>
				bySlot.get(slot) ?? { slot, base, counts: false },
		),
	};
}
