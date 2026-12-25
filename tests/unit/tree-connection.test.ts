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
const adds = (
	edges: [number, number][],
	guide: Alloc,
	user: Alloc,
	over: Partial<TreeFacts> = {},
	mapping: WeaponSetMapping = "identity",
) =>
	diffTree(facts(edges, guide), facts(edges, user, over), mapping)
		.filter((u): u is TreeUnit => u.kind === "tree" && u.op === "add")
		.map((u) => [
			u.nodes,
			...(u.apart ? [u.apart] : []),
			...(u.after === undefined ? [] : [u.after]),
		]);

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
	expect(noteOf({ apart: [], after: "Kite Runner" })).toBe(
		"it connects once you take the path to Kite Runner",
	);
	// The guide path is the way that is open to them: their own set's points are not.
	expect(noteOf({ apart: [1], after: null })).toBe(
		"it connects once you take other guide paths",
	);
});
