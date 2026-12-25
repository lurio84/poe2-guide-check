import { expect, test } from "vitest";
import { diffItems } from "../../src/diff/items.ts";
import {
	inEitherWeaponSet,
	placedItems,
	placeGuideItems,
	withGuidePlaces,
} from "../../src/diff/placement.ts";
import type {
	ItemFact,
	ItemsFacts,
	JewelFact,
	SocketClass,
} from "../../src/diff/types.ts";

// spec/R-07.md "Same item in another slot": the pairing order and the cases PoB is not needed for.
// The measured numbers are in tests/engine/same-item-other-slot.test.ts.

const item = (name: string, mod: string): ItemFact => ({
	name,
	rarity: "MAGIC",
	text: `Rarity: MAGIC\n${name}\n${mod}`,
});
type Worn = [base: string, name: string, mod: string];
type Jewel = { at: number; is: Worn; radius?: true; in?: SocketClass };

const SLOTS = [1, 2, 3, 4, 5, 6].map((n) => `Charm ${n}`);

function build(p: {
	limit?: number;
	charms?: (Worn | null)[];
	jewels?: Jewel[];
	/** Allocated sockets besides the filled ones. */
	empty?: [number, SocketClass?][];
}): ItemsFacts {
	const limit = p.limit ?? 3;
	const worn = (p.charms ?? []).flatMap((c, i) =>
		c ? [{ slot: SLOTS[i] as string, c }] : [],
	);
	const jewels = (p.jewels ?? []).map(
		(j): JewelFact => ({
			nodeId: j.at,
			item: item(j.is[1], j.is[2]),
			base: j.is[0],
			socketClass: j.in ?? "normal",
			...(j.radius ? { perSocket: true as const } : {}),
		}),
	);
	return {
		slots: SLOTS.map((slot) => {
			const c = worn.find((w) => w.slot === slot)?.c;
			return { slot, item: c ? item(c[1], c[2]) : null };
		}),
		jewels,
		charmLimit: limit,
		charms: worn.map(({ slot, c }, i) => ({
			slot,
			base: c[0],
			counts: i < limit,
		})),
		sockets: [
			...jewels.map((j) => ({
				nodeId: j.nodeId,
				socketClass: j.socketClass ?? "normal",
			})),
			...(p.empty ?? []).map(([nodeId, c]) => ({
				nodeId,
				socketClass: c ?? "normal",
			})),
		].sort((a, b) => a.nodeId - b.nodeId),
	};
}

/** [user's place, user's item, guide's item, guide's own place or why it has none] per unit. */
function compared(guide: ItemsFacts, user: ItemsFacts) {
	const placement = placeGuideItems(guide, user);
	const units = withGuidePlaces(
		diffItems(placedItems(guide, placement), user),
		guide,
		placement,
	);
	return units.map((u) => [
		u.kind === "item" ? u.slot : u.nodeId,
		u.user?.name ?? null,
		u.guide?.name ?? null,
		u.unplaced ?? (u.kind === "item" ? u.guideSlot : u.guideNodeId) ?? null,
	]);
}

const ruby = (name: string, mod = name): Worn => ["Ruby", name, mod];
const sapphire = (name: string, mod = name): Worn => ["Sapphire", name, mod];

test("[R-07] same-base candidates: same name first, then the same slot, then slot order", () => {
	const guide = build({
		charms: [ruby("A", "a1"), ruby("B", "b1"), ruby("C", "c1")],
	});
	const user = build({
		charms: [ruby("X", "x"), ruby("Y", "y"), ruby("A", "a2")],
	});
	expect(compared(guide, user)).toEqual([
		["Charm 1", "X", "C", "Charm 3"],
		["Charm 2", "Y", "B", null],
		["Charm 3", "A", "A", "Charm 1"],
	]);
});

test("[R-07] a guide charm past the guide's own limit is tried wherever the player has a place for it", () => {
	const guide = build({ limit: 1, charms: [ruby("A"), ruby("B")] });
	const three = build({ charms: [sapphire("Z"), ruby("X"), ruby("Y")] });
	expect(compared(guide, three)).toEqual([
		["Charm 1", "Z", null, null],
		["Charm 2", "X", "A", "Charm 1"],
		["Charm 3", "Y", "B", "Charm 2"],
	]);
	expect(placeGuideItems(guide, three).overGuideLimit).toEqual(["Charm 3"]);
	const free = build({ limit: 2, charms: [ruby("X")] });
	expect(compared(guide, free)).toEqual([
		["Charm 1", "X", "A", null],
		["Charm 2", null, "B", null],
	]);
	expect(placeGuideItems(guide, free).overGuideLimit).toEqual(["Charm 2"]);
	// One the player already wears is never tried a second time.
	const worn = build({ charms: [ruby("X"), ruby("B")] });
	expect(compared(guide, worn)).toEqual([
		["Charm 1", "X", "A", null],
		["Charm 2", "B", null, null],
		["Charm 2", null, "B", "guide-charm-worn"],
	]);
	const user = build({ limit: 1, charms: [ruby("X")] });
	expect(compared(guide, user)).toEqual([
		["Charm 1", "X", "A", null],
		["Charm 2", null, "B", "guide-charm-limit"],
	]);
	expect(placeGuideItems(guide, user).slots).toEqual([
		{ from: "Charm 2", to: null, unplaced: "guide-charm-limit" },
	]);
});

test("[R-07] a charm the guide's PoB has unticked is listed with that reason", () => {
	const guide = build({ charms: [ruby("A")] });
	guide.charms = [
		{ slot: "Charm 1", base: "Ruby", counts: false, unticked: true },
	];
	const user = build({ charms: [ruby("X")] });
	expect(compared(guide, user)).toEqual([
		["Charm 1", "X", null, null],
		["Charm 1", null, "A", "guide-charm-unticked"],
	]);
	// The same charm, ticked on one side only, is the same item.
	expect(compared(guide, build({ charms: [ruby("A")] }))).toEqual([]);
	expect(compared(guide, build({ charms: [null, ruby("A")] }))).toEqual([]);
});

test("[R-07] a charm is added in a free slot the player has, never in a hidden one", () => {
	const guide = build({ charms: [ruby("A"), ruby("B"), ruby("C")] });
	const added = build({ charms: [ruby("C"), null, ruby("B")] });
	expect(compared(guide, added)).toEqual([["Charm 2", null, "A", "Charm 1"]]);
	const full = build({ limit: 2, charms: [ruby("C"), ruby("B"), ruby("Z")] });
	expect(compared(guide, full)).toEqual([
		["Charm 3", "Z", null, null],
		["Charm 1", null, "A", "no-free-charm-slot"],
	]);
});

test("[R-08-charm-place] a charm with no slot left is tried in the slots whose charm counts, and in no other case", () => {
	const guide = build({
		limit: 4,
		charms: [ruby("A"), ruby("B"), ruby("C"), ruby("D"), ruby("E")],
	});
	const left = (user: ItemsFacts, theirs = guide) => {
		const placement = placeGuideItems(theirs, user);
		return withGuidePlaces([], theirs, placement).flatMap((u) =>
			u.kind === "item" ? [[u.guide?.name, u.unplaced, u.tryIn ?? null]] : [],
		);
	};
	const E = ["E", "guide-charm-limit", null];
	const both = ["Charm 1", "Charm 2"];
	const three = [sapphire("X"), sapphire("Y"), sapphire("Z")];
	const C = ["C", "no-free-charm-slot", both];
	const D = ["D", "no-free-charm-slot", both];
	// E is not one the guide counts.
	const worn = three.slice(0, 2);
	expect(left(build({ limit: 2, charms: worn }))).toEqual([C, D, E]);
	// The player's third charm is over their limit of 2: nothing is tried there (E is compared with it).
	expect(left(build({ limit: 2, charms: three }))).toEqual([C, D]);
	// The pairs are the ones of a guide without the left-over charms.
	const two = build({ limit: 2, charms: worn });
	const fits = build({ limit: 2, charms: [ruby("A"), ruby("B")] });
	expect(compared(guide, two).filter((u) => u[3] === null)).toEqual(
		compared(fits, two).filter((u) => u[3] === null),
	);
	// A limit of 0: no slot to try it in.
	expect(left(build({ limit: 0 })).map(([, , tryIn]) => tryIn)).toEqual([
		null,
		null,
		null,
		null,
		null,
	]);
	// A charm that counts in only one of the two weapon sets the report measures in is one of them.
	const inSets = inEitherWeaponSet(
		build({ limit: 1, charms: three }),
		build({ limit: 3, charms: three }),
	);
	expect(left(inSets)).toEqual([
		["D", "no-free-charm-slot", [...both, "Charm 3"]],
		E,
	]);
});

test("[R-07] a charm is never placed above the player's charm limit, and none of 0 has its own reason", () => {
	const guide = build({ charms: [ruby("A"), ruby("B"), ruby("C")] });
	const worn = (limit: number, ...charms: Worn[]) =>
		compared(guide, build({ limit, charms })).filter((u) => u[1] === null);
	expect(worn(2, ruby("A"), ruby("B"))).toEqual([
		["Charm 3", null, "C", "no-free-charm-slot"],
	]);
	expect(worn(2, ruby("A"))).toEqual([
		["Charm 2", null, "B", null],
		["Charm 3", null, "C", "no-free-charm-slot"],
	]);
	expect(worn(1)).toEqual([
		["Charm 1", null, "A", null],
		["Charm 2", null, "B", "no-free-charm-slot"],
		["Charm 3", null, "C", "no-free-charm-slot"],
	]);
	expect(worn(0).map((u) => u[3])).toEqual(Array(3).fill("no-charm-slots"));
});

test("[R-07] a charm counts, and a slot exists, if it does in either weapon set", () => {
	const charms = [ruby("A"), ruby("B"), ruby("C")];
	const both = inEitherWeaponSet(
		build({ limit: 2, charms }),
		build({ limit: 3, charms }),
	);
	expect(both.charmLimit).toBe(3);
	expect(both.charms?.map((c) => c.counts)).toEqual([true, true, true]);
});

test("[R-07] the Lich's phylactery is its own class", () => {
	const guide = build({
		jewels: [
			{ at: 1, is: ruby("A") },
			{ at: 9, is: ruby("B"), in: "phylactery" },
		],
	});
	const user = build({
		jewels: [
			{ at: 1, is: ruby("B") },
			{ at: 9, is: ruby("A"), in: "phylactery" },
		],
	});
	expect(compared(guide, user)).toEqual([
		[1, "B", "A", null],
		[9, "A", "B", null],
	]);
});

test("[R-07] a jewel with nothing to replace and no free socket goes to a guide socket the user lacks", () => {
	const guide = build({
		jewels: [
			{ at: 1, is: ruby("A") },
			{ at: 2, is: ruby("B") },
		],
	});
	// Its own socket is not allocated: it stays there, where Compare tries every socket.
	expect(
		compared(guide, build({ jewels: [{ at: 1, is: ruby("A") }] })),
	).toEqual([[2, null, "B", null]]);
	// Its own socket holds the jewel both share.
	expect(
		compared(guide, build({ jewels: [{ at: 1, is: ruby("B") }] })),
	).toEqual([[2, null, "A", 1]]);
	// A free allocated socket comes first.
	expect(
		compared(
			guide,
			build({ jewels: [{ at: 1, is: ruby("A") }], empty: [[7]] }),
		),
	).toEqual([[7, null, "B", 2]]);
});

test("[R-07] radius jewels stay per socket, also next to a jewel both builds hold elsewhere", () => {
	const guide = build({
		jewels: [
			{ at: 1, is: sapphire("R"), radius: true },
			{ at: 2, is: ruby("A") },
		],
	});
	const user = build({ jewels: [{ at: 1, is: ruby("A") }], empty: [[2]] });
	expect(compared(guide, user)).toEqual([[1, "A", "R", null]]);
	const moved = build({
		jewels: [{ at: 2, is: sapphire("R"), radius: true }],
		empty: [[1]],
	});
	expect(compared(guide, moved)).toEqual([
		[1, null, "R", null],
		[2, "R", "A", null],
	]);
});
