import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import { diffTree, type TreeUnit } from "../../src/diff/tree.ts";
import type { TreeFacts } from "../../src/diff/types.ts";
import {
	userFlagsFor,
	type WeaponSetMapping,
} from "../../src/diff/weaponsets.ts";

// R-08-path (spec/R-08-path.md): Path of Building's rule for what a passive can hang from (PassiveSpec.lua,
// CanPathThroughAllocMode): one of every weapon set only from others of every set, one of a set also from its own.
// Node 1 is the class's start, 9 another class's; 20 and up are notables.

type Alloc = Record<number, number>;
const facts = (
	edges: [number, number][],
	alloc: Alloc,
	over: Partial<TreeFacts> = {},
): TreeFacts => ({
	treeVersion: "1_0",
	className: "Witch",
	ascendClassName: "",
	nodes: Object.entries(alloc).map(([key, allocMode]) => {
		const id = Number(key);
		return {
			id,
			name: `n${id}`,
			type:
				id === 1 || id === 9 ? "ClassStart" : id >= 20 ? "Notable" : "Normal",
			ascendancy: null,
			attribute: null,
			allocMode,
			linked: edges.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : [])),
		};
	}),
	...over,
});
/** `needs`: the passives that unlock one, by its id. */
const adds = (
	edges: [number, number][],
	guide: Alloc,
	user: Alloc,
	over: Partial<TreeFacts> = {},
	mapping: WeaponSetMapping = "identity",
	needs: Record<number, number[]> = {},
) => {
	const g = facts(edges, guide);
	for (const n of g.nodes)
		if (needs[n.id])
			n.needs = needs[n.id]?.map((id) => ({ id, name: `n${id}` }));
	return diffTree(g, facts(edges, user, over), mapping)
		.filter((u): u is TreeUnit => u.kind === "tree" && u.op === "add")
		.map((u) => [
			u.nodes,
			...(u.apart ? [u.apart] : []),
			...(u.after === undefined ? [] : [u.after]),
			...(u.locked ? [u.locked] : []),
		]);
};

describe("what connects to the player's tree (R-08-path)", () => {
	const line: [number, number][] = [
		[1, 2],
		[2, 3],
		[3, 20],
	];

	test("[R-08-path] a passive of every set cannot hang from one of a weapon set; one of the same set can", () => {
		expect(adds(line, { 1: 0, 2: 0, 3: 0, 20: 0 }, { 1: 0, 2: 0 })).toEqual([
			[[3, 20]],
		]);
		expect(adds(line, { 1: 0, 2: 0, 3: 0, 20: 0 }, { 1: 0, 2: 1 })).toEqual([
			[[3, 20], [1]],
		]);
		expect(adds(line, { 1: 0, 2: 1, 3: 1, 20: 1 }, { 1: 0, 2: 1 })).toEqual([
			[[3, 20]],
		]);
		expect(adds(line, { 1: 0, 2: 2, 3: 2, 20: 2 }, { 1: 0, 2: 1 })).toEqual([
			[[3, 20], [1]],
		]);
	});

	test("[R-08-path] the guide's sets are read in the player's numbering", () => {
		const guide = { 1: 0, 2: 2, 3: 2, 20: 2 };
		expect(adds(line, guide, { 1: 0, 2: 1 }, {}, "swapped")).toEqual([
			[[3, 20]],
		]);
	});

	test("[R-08-path] a longer path that connects is preferred to a shorter one that does not", () => {
		const edges: [number, number][] = [
			[1, 2],
			[2, 20],
			[1, 3],
			[3, 4],
			[4, 20],
		];
		expect(adds(edges, { 1: 0, 3: 0, 4: 0, 20: 0 }, { 1: 0, 2: 1 })).toEqual([
			[[3, 4, 20]],
		]);
	});

	test("[R-08-path] passives of the player that do not reach their own start hold nothing", () => {
		expect(adds(line, { 1: 0, 2: 0, 3: 0, 20: 0 }, { 1: 0, 3: 0 })).toEqual([
			[[20], []],
			[[2]],
		]);
	});

	test("[R-08-path] another class's start is in no path and nothing hangs from it, unless the player may start there", () => {
		const edges: [number, number][] = [
			[1, 2],
			[9, 20],
		];
		const guide = { 9: 0, 20: 0 };
		expect(adds(edges, guide, { 1: 0, 2: 0 })).toEqual([[[20], []]]);
		expect(adds(edges, guide, { 1: 0, 2: 0 }, { otherStarts: [9] })).toEqual([
			[[20]],
		]);
	});

	test("[R-08-path] a passive the player may take without a path costs one point and carries nothing else", () => {
		const guide = { 1: 0, 2: 0, 3: 0, 20: 0 };
		expect(adds(line, guide, { 1: 0 }, { freeNodes: [20] })).toEqual([
			[[20]],
			[[2, 3]],
		]);
		const beyond: [number, number][] = [
			[1, 2],
			[20, 21],
		];
		expect(
			adds(beyond, { 1: 0, 20: 0, 21: 0 }, { 1: 0, 2: 0 }, { freeNodes: [20] }),
		).toEqual([[[20]], [[21], []]]);
	});

	test("[R-08-path] a group behind a guide path that connects names it: the one with the fewest points", () => {
		const edges: [number, number][] = [
			[1, 2],
			[2, 3],
			[3, 20],
			[2, 21],
			[21, 5],
			[20, 5],
		];
		expect(
			adds(edges, { 1: 0, 2: 0, 3: 0, 5: 0, 20: 0, 21: 0 }, { 1: 0 }),
		).toEqual([[[2, 3, 20]], [[2, 21]], [[5], [], "n21"]]);
		// Behind a path that does not connect either, it is only not connected.
		expect(adds(edges, { 1: 0, 3: 0, 5: 0, 20: 0 }, { 1: 0, 2: 1 })).toEqual([
			[[3, 20], [1]],
			[[5], []],
		]);
	});

	test("[R-08-path] a group that touches the player's weapon set points and also follows a guide path says the path", () => {
		const edges: [number, number][] = [
			[1, 2],
			[1, 20],
			[2, 5],
			[20, 5],
		];
		expect(adds(edges, { 1: 0, 5: 0, 20: 0 }, { 1: 0, 2: 1 })).toEqual([
			[[20]],
			[[5], [1], "n20"],
		]);
	});

	test("[R-08-path] a group that needs two guide paths names neither", () => {
		// 5 (weapon set 1) hangs from 20, 6 (set 2) from 21; neither carries the other.
		const edges: [number, number][] = [
			[1, 20],
			[1, 21],
			[20, 5],
			[5, 6],
			[6, 21],
		];
		expect(adds(edges, { 1: 0, 5: 1, 6: 2, 20: 1, 21: 2 }, { 1: 0 })).toEqual([
			[[20]],
			[[21]],
			[[5, 6], [], null],
		]);
	});
});

describe("passives that others unlock (R-08-path)", () => {
	const line: [number, number][] = [
		[1, 2],
		[2, 20],
		[20, 21],
		[1, 22],
		[1, 23],
	];
	const guide = { 1: 0, 2: 0, 20: 0, 21: 0 };
	const lockedAdds = (
		needs: Record<number, number[]>,
		user: Alloc = { 1: 0 },
		guideNodes: Alloc = guide,
		edges = line,
		over: Partial<TreeFacts> = {},
	) => adds(edges, guideNodes, user, over, "identity", needs);

	test("[R-08-path] a locked one is no path until the player has all that unlock it; the ones before it still are", () => {
		expect(lockedAdds({ 21: [30, 31] })).toEqual([
			[[2, 20]],
			[[2, 20, 21], [], { until: ["n30", "n31"] }],
		]);
		expect(lockedAdds({ 21: [30, 31] }, { 1: 0, 30: 0 })).toEqual([
			[[2, 20]],
			[[2, 20, 21], [], { until: ["n31"] }],
		]);
		expect(lockedAdds({ 21: [30, 31] }, { 1: 0, 30: 0, 31: 0 })).toEqual([
			[[2, 20]],
			[[2, 20, 21]],
		]);
	});

	test("[R-08-path] what the path itself takes counts, also when the player has the rest; alone it is not enough", () => {
		expect(lockedAdds({ 21: [20] })).toEqual([[[2, 20]], [[2, 20, 21]]]);
		expect(lockedAdds({ 21: [20, 30] }, { 1: 0, 30: 0 })).toEqual([
			[[2, 20]],
			[[2, 20, 21]],
		]);
		// The list is what the player has not, the path's own included.
		expect(lockedAdds({ 21: [20, 30] })).toEqual([
			[[2, 20]],
			[[2, 20, 21], [], { until: ["n20", "n30"] }],
		]);
	});

	test("[R-08-path] nothing goes through a locked one: another way is taken, else the way is locked", () => {
		const around: [number, number][] = [
			[1, 2],
			[2, 20],
			[1, 3],
			[3, 4],
			[4, 20],
		];
		const nodes = { 1: 0, 2: 0, 3: 0, 4: 0, 20: 0 };
		expect(lockedAdds({ 2: [30] }, { 1: 0 }, nodes, around)).toEqual([
			[[3, 4, 20]],
			[[2], [], { until: ["n30"] }],
		]);
		expect(lockedAdds({ 2: [30] })).toEqual([
			[[2, 20], [], { until: ["n30"], way: true }],
			[[2, 20, 21], [], { until: ["n30"], way: true }],
		]);
	});

	test("[R-08-path] the way that takes what unlocks it is preferred to a shorter one that does not", () => {
		const edges: [number, number][] = [
			[1, 21],
			[1, 20],
			[20, 21],
		];
		expect(
			lockedAdds({ 21: [20] }, { 1: 0 }, { 1: 0, 20: 0, 21: 0 }, edges),
		).toEqual([[[20]], [[20, 21]]]);
	});

	test("[R-08-path] one that needs what lies behind it leads nowhere", () => {
		expect(lockedAdds({ 20: [21] })).toEqual([
			[[2, 20], [], { until: ["n21"] }],
			[[2, 20, 21], []],
		]);
	});

	test("[R-08-path] of a chain of locks, the first one is named", () => {
		expect(lockedAdds({ 20: [30], 21: [20] })).toEqual([
			[[2, 20], [], { until: ["n30"] }],
			[[2, 20, 21], [], { until: ["n30"], way: true }],
		]);
	});

	test("[R-08-path] a jewel that allows a passive with no path to it does not unlock it", () => {
		expect(
			lockedAdds({ 21: [30] }, { 1: 0 }, guide, line, { freeNodes: [21] }),
		).toEqual([[[2, 20]], [[21], [], { until: ["n30"] }]]);
	});
});

test("[R-08-path] why a path that does not connect as it is has no figure", () => {
	const noteOf = (over: Partial<TreeUnit>) => {
		const unit: TreeUnit = {
			kind: "tree",
			op: "add",
			target: null,
			name: "",
			nodes: [5],
			shared: [],
			orphans: [],
			...over,
		};
		const { units } = classifyUnits({
			units: [unit],
			rows: [],
			candidates: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
		});
		return units[0] && "note" in units[0] ? units[0].note : undefined;
	};
	expect(noteOf({ apart: [] })).toBe("it does not connect to your tree");
	expect(noteOf({ apart: [1, 2] })).toBe(
		"it connects only through your weapon set 1 and 2 points",
	);
	const locked = (until: string[], way = false) =>
		noteOf({ apart: [], locked: { until, ...(way ? { way } : {}) } });
	expect(locked(["The Unseen Path"])).toBe(
		"it is locked until you take The Unseen Path",
	);
	expect(
		locked(["Mutewind Agility", "Brinerot Ferocity", "Redblade Discipline"]),
	).toBe(
		"it is locked until you take Mutewind Agility, Brinerot Ferocity and Redblade Discipline",
	);
	expect(locked(["Spring Forest", "Autumn Forest"], true)).toBe(
		"the way to it is locked until you take Spring Forest and Autumn Forest",
	);
	expect(noteOf({ apart: [], after: "Kite Runner" })).toBe(
		"it connects once you take the path to Kite Runner",
	);
	// The guide path is the way that is open to them: their own set's points are not.
	expect(noteOf({ apart: [1], after: null })).toBe(
		"it connects once you take other guide paths",
	);
});
