import { describe, expect, test } from "vitest";
import { diffTree, type TreeDiffUnit } from "../../src/diff/tree.ts";
import type { Attribute, NodeFact, TreeFacts } from "../../src/diff/types.ts";

// R-07 tree part on synthetic facts (no engine). Contract: contracts/R-07-tree.md.
// Node 1 is the ClassStart in every graph; every other node is "Normal" unless typed.

type Graph = {
	edges: [number, number][];
	types?: Record<number, string>;
	asc?: Record<number, string>;
};

function treeFacts(
	g: Graph,
	allocated: number[],
	attrs: Record<number, Attribute> = {},
): TreeFacts {
	const linked = (id: number) =>
		g.edges
			.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []))
			.sort((a, b) => a - b);
	const nodes: NodeFact[] = [...allocated]
		.sort((a, b) => a - b)
		.map((id) => ({
			id,
			name: `n${id}`,
			type: g.types?.[id] ?? (id === 1 ? "ClassStart" : "Normal"),
			ascendancy: g.asc?.[id] ?? null,
			attribute: attrs[id] ?? null,
			allocMode: 0,
			linked: linked(id),
		}));
	return {
		treeVersion: "0_5",
		className: "Witch",
		ascendClassName: "Lich",
		nodes,
	};
}

const add = (
	target: number | null,
	nodes: number[],
	shared: number[] = [],
): TreeDiffUnit => ({
	kind: "tree",
	op: "add",
	target,
	name: target === null ? "" : `n${target}`,
	nodes,
	shared,
	orphans: [],
});
const remove = (
	target: number | null,
	nodes: number[],
	orphans: number[] = [],
): TreeDiffUnit => ({
	kind: "tree",
	op: "remove",
	target,
	name: target === null ? "" : `n${target}`,
	nodes,
	shared: [],
	orphans,
});

function shuffled(f: TreeFacts, seed: number): TreeFacts {
	let s = seed;
	const rnd = () => {
		s = (s * 1103515245 + 12345) % 2147483648;
		return s / 2147483648;
	};
	const mix = <T>(xs: T[]) =>
		xs
			.map((x) => [rnd(), x] as const)
			.sort((a, b) => a[0] - b[0])
			.map(([, x]) => x);
	return {
		...f,
		nodes: mix(f.nodes.map((n) => ({ ...n, linked: mix(n.linked) }))),
	};
}

describe("tree diff on synthetic facts (R-07)", () => {
	test("[R-07] cheapest path: fewer points wins over a lexicographically smaller longer path", () => {
		// user: 1-2. To notable 20: 2-3-4-6-20 (3 travel) or 2-8-9-20 (2 travel).
		const g: Graph = {
			edges: [
				[1, 2],
				[2, 3],
				[3, 4],
				[4, 6],
				[6, 20],
				[2, 8],
				[8, 9],
				[9, 20],
			],
			types: { 20: "Notable" },
		};
		const user = treeFacts(g, [1, 2]);
		const guide = treeFacts(g, [1, 2, 3, 4, 6, 8, 9, 20]);
		expect(diffTree(guide, user)).toEqual([
			add(20, [8, 9, 20]),
			add(null, [3, 4, 6]),
		]);
	});

	test("[R-07] path tie: the lexicographically smallest id sequence, compared element by element outward", () => {
		// Three equal-cost paths to notable 20: 5-30-20, 7-3-20 and 5-6-20.
		const g: Graph = {
			edges: [
				[1, 2],
				[2, 5],
				[5, 30],
				[30, 20],
				[2, 7],
				[7, 3],
				[3, 20],
				[5, 6],
				[6, 20],
			],
			types: { 20: "Notable" },
		};
		const user = treeFacts(g, [1, 2]);
		const all = treeFacts(g, [1, 2, 3, 5, 6, 7, 20, 30]);
		// [5,6] < [5,30] < [7,3]: numeric, element-wise (not string order, not sum).
		expect(diffTree(all, user)).toEqual([
			add(20, [5, 6, 20]),
			add(null, [3, 7]),
			{ ...add(null, [30]), apart: [], after: "n20" },
		]);
		// Without node 6: [5,30] beats [7,3] although 3 < 30.
		const no6 = treeFacts(g, [1, 2, 3, 5, 7, 20, 30]);
		expect(diffTree(no6, user)).toEqual([
			add(20, [5, 30, 20]),
			add(null, [3, 7]),
		]);
	});

	test("[R-07] the path may start next to a user-only node (cheapest from the user's tree as it is)", () => {
		// user-only travel 40 hangs off 2; notable 20 is next to 40 but 3 steps away through the guide's own route.
		const g: Graph = {
			edges: [
				[1, 2],
				[2, 40],
				[40, 20],
				[2, 11],
				[11, 12],
				[12, 20],
			],
			types: { 20: "Notable" },
		};
		const user = treeFacts(g, [1, 2, 40]);
		const guide = treeFacts(g, [1, 2, 11, 12, 20]);
		expect(diffTree(guide, user)).toEqual([
			add(20, [20]),
			add(null, [11, 12]),
			remove(null, [40]),
		]);
	});

	test("[R-07] shared travel nodes are listed in every block that needs them and flagged", () => {
		// 2-3-4, then notables 10 and 11 off 4; keystone 13 behind notable 12 off 3.
		const g: Graph = {
			edges: [
				[1, 2],
				[2, 3],
				[3, 4],
				[4, 10],
				[4, 11],
				[3, 12],
				[12, 13],
			],
			types: { 10: "Notable", 11: "Notable", 12: "Notable", 13: "Keystone" },
		};
		const user = treeFacts(g, [1, 2]);
		const guide = treeFacts(g, [1, 2, 3, 4, 10, 11, 12, 13]);
		expect(diffTree(guide, user)).toEqual([
			add(10, [3, 4, 10], [3, 4]),
			add(11, [3, 4, 11], [3, 4]),
			add(12, [3, 12], [3]),
			add(13, [3, 12, 13], [3, 12]),
		]);
	});

	test("[R-07] leftover guide-only nodes: one unit per connected component; an unreachable target joins them", () => {
		// 2-5-6 and 2-8 are guide travel with no notable; 100-50 hangs off a ClassStart the user lacks.
		const g: Graph = {
			edges: [
				[1, 2],
				[2, 5],
				[5, 6],
				[2, 8],
				[100, 50],
			],
			types: { 100: "ClassStart", 50: "Notable" },
		};
		const user = treeFacts(g, [1, 2]);
		const guide = treeFacts(g, [1, 2, 5, 6, 8, 100, 50]);
		expect(diffTree(guide, user)).toEqual([
			add(null, [5, 6]),
			add(null, [8]),
			// The other class's start is no passive (R-08-path), and nothing joins 50 to this tree.
			{ ...add(null, [50]), apart: [] },
		]);
	});

	test("[R-07] removals: travel only the notable needs, shared travel and dead ends as leftovers, orphans", () => {
		// user-only: chain 3-4 to notable 5; travel 6 feeding notables 7 and 8; dead end 9;
		// notable 30 is the user's only link to common node 31 (the guide reaches 31 through 32).
		const g: Graph = {
			edges: [
				[1, 2],
				[2, 3],
				[3, 4],
				[4, 5],
				[2, 6],
				[6, 7],
				[6, 8],
				[2, 9],
				[1, 30],
				[30, 31],
				[1, 32],
				[32, 31],
			],
			types: { 5: "Notable", 7: "Notable", 8: "Notable", 30: "Notable" },
		};
		const user = treeFacts(g, [1, 2, 3, 4, 5, 6, 7, 8, 9, 30, 31]);
		const guide = treeFacts(g, [1, 2, 31, 32]);
		expect(diffTree(guide, user)).toEqual([
			add(null, [32]),
			remove(5, [5, 3, 4]),
			remove(7, [7]),
			remove(8, [8]),
			remove(30, [30], [31]),
			remove(null, [6], [7, 8]),
			remove(null, [9]),
		]);
	});

	test("[R-07] ascendancy nodes: one unit each, ascendancy start ignored, never part of a tree block", () => {
		const g: Graph = {
			edges: [
				[1, 2],
				[200, 201],
				[200, 202],
				[200, 203],
			],
			types: { 200: "AscendClassStart", 202: "Notable", 203: "Notable" },
			asc: { 200: "Lich", 201: "Lich", 202: "Lich", 203: "Lich" },
		};
		const user = treeFacts(g, [1, 2, 200, 201, 202]);
		const guide = treeFacts(g, [1, 2, 200, 201, 203]);
		expect(diffTree(guide, user)).toEqual([
			{ kind: "ascendancy", op: "add", nodeId: 203, name: "n203" },
			{ kind: "ascendancy", op: "remove", nodeId: 202, name: "n202" },
		]);
	});

	test("[R-07] attribute choice: one unit per shared node whose Str/Dex/Int choice differs", () => {
		const g: Graph = {
			edges: [
				[1, 2],
				[2, 3],
				[2, 4],
				[2, 5],
			],
		};
		const user = treeFacts(g, [1, 2, 4, 5], {
			2: "Strength",
			4: "Intelligence",
		});
		const guide = treeFacts(g, [1, 2, 3, 4, 5], {
			2: "Dexterity",
			3: "Intelligence",
			4: "Intelligence",
			5: "Strength",
		});
		expect(diffTree(guide, user)).toEqual([
			add(null, [3]),
			{
				kind: "attribute",
				nodeId: 2,
				name: "n2",
				user: "Strength",
				guide: "Dexterity",
			},
			{
				kind: "attribute",
				nodeId: 5,
				name: "n5",
				user: null,
				guide: "Strength",
			},
		]);
	});

	test("[R-07] identical trees give no units; output ignores the order of nodes and links", () => {
		const g: Graph = {
			edges: [
				[1, 2],
				[2, 3],
				[3, 4],
				[4, 10],
				[4, 11],
				[2, 5],
				[5, 30],
				[30, 20],
				[2, 7],
				[7, 6],
				[6, 20],
				[1, 9],
				[9, 12],
				[200, 201],
			],
			types: {
				10: "Notable",
				11: "Notable",
				12: "Keystone",
				20: "Notable",
				200: "AscendClassStart",
			},
			asc: { 200: "Lich", 201: "Lich" },
		};
		const user = treeFacts(g, [1, 2, 9, 12, 200], { 2: "Strength" });
		const guide = treeFacts(
			g,
			[1, 2, 3, 4, 10, 11, 5, 30, 20, 7, 6, 200, 201],
			{
				2: "Dexterity",
			},
		);
		expect(diffTree(user, user)).toEqual([]);
		const base = diffTree(guide, user);
		expect(base.map((u) => u.kind)).toEqual([
			"tree",
			"tree",
			"tree",
			"tree",
			"tree",
			"ascendancy",
			"attribute",
		]);
		for (const seed of [1, 7, 42, 1234]) {
			expect(diffTree(shuffled(guide, seed), shuffled(user, seed + 1))).toEqual(
				base,
			);
		}
	});

	test("[R-11m] a unit holds the lines PoB does not count, of the passives it adds or takes away", () => {
		const edges: [number, number][] = [
			[1, 10],
			[10, 20],
			[1, 11],
			[11, 21],
		];
		const facts = (nodes: number[]) => {
			const f = treeFacts({ edges, types: { 20: "Notable", 21: "Notable" } }, [
				1,
				...nodes,
			]);
			for (const n of f.nodes)
				if (n.id === nodes.at(-1)) n.uncounted = [`line of ${n.id}`];
			return f;
		};
		expect(diffTree(facts([10, 20]), facts([11, 21]))).toEqual([
			{ ...add(20, [10, 20]), uncounted: [{ of: "n20", line: "line of 20" }] },
			{
				...remove(21, [21, 11]),
				uncounted: [{ of: "n21", line: "line of 21" }],
			},
		]);
	});
});
