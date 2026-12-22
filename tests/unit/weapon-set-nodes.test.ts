import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import type { Row } from "../../src/compare/types.ts";
import {
	weaponSetNodes,
	withRowSets,
	withUnitSets,
} from "../../src/compare/weapon-set-nodes.ts";
import type { TreeUnit } from "../../src/diff/tree.ts";
import type { NodeFact, TreeFacts } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";

// R-17q and R-33f (spec/R-17.md, spec/R-33.md), pure Node part.

const node = (
	id: number,
	allocMode: number,
	ascendancy: string | null = null,
): NodeFact => ({
	id,
	name: `N${id}`,
	type: "Normal",
	ascendancy,
	attribute: null,
	allocMode,
	linked: [],
});
/** Node 10 in every set, 11 / 12 / 13 in sets 1 / 2 / 3, 14 an ascendancy node. */
const TREE: TreeFacts = {
	treeVersion: "1_0",
	className: "Witch",
	ascendClassName: "",
	nodes: [
		node(10, 0),
		node(11, 1),
		node(12, 2),
		node(13, 3),
		node(14, 1, "Lich"),
	],
};
const path = (
	target: number | null,
	nodes: number[],
	op: "add" | "remove" = "add",
): TreeUnit => ({
	kind: "tree",
	op,
	target,
	name: "",
	nodes,
	shared: [],
	orphans: [],
});
const row = (id: number): Row => ({
	key: `node:${id}`,
	category: "Tree",
	name: `N${id}`,
	dps: 1,
	dpsPercent: 1,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

describe("guide passives of one weapon set (R-17q, R-33f)", () => {
	test("[R-17q] each passive is measured in the user's set its guide set maps to", () => {
		expect(weaponSetNodes(TREE, "identity", false).nodeSets).toEqual({
			11: 1,
			12: 2,
			13: false,
		});
		expect(weaponSetNodes(TREE, "swapped", false).nodeSets).toEqual({
			11: 2,
			12: 1,
			13: false,
		});
	});

	test("[R-33f] a guide set that maps to the user's set 3 is not measured either, unless both main skills are in set 3", () => {
		// cycle-231: user sets 1, 2, 3 are the guide's 2, 3, 1.
		expect(weaponSetNodes(TREE, "cycle-231", false).nodeSets).toEqual({
			11: false,
			12: 1,
			13: false,
		});
		expect(weaponSetNodes(TREE, "cycle-231", true).nodeSets).toEqual({
			11: 3,
			12: 1,
			13: 2,
		});
	});

	test("[R-17q] a unit names the one set of its set-bound nodes, in the guide's numbering", () => {
		const sets = withUnitSets(
			[
				path(12, [10, 12]),
				path(12, [11, 12]),
				path(10, [10]),
				path(12, [12], "remove"),
			],
			weaponSetNodes(TREE, "swapped", false),
		).map((u) => (u as TreeUnit).weaponSet);
		expect(sets).toEqual([2, undefined, undefined, undefined]);
	});

	test("[R-17q] rows of set-bound passives carry the guide's set", () => {
		const rows = withRowSets(
			[row(10), row(12), { ...row(0), key: "slot:Belt" }],
			weaponSetNodes(TREE, "swapped", false),
		);
		expect(rows.map((r) => r.weaponSet)).toEqual([undefined, 2, undefined]);
		expect(rows[0]).not.toHaveProperty("weaponSet");
	});

	test("[R-33f] a path to a set-3 passive is not measured; one that only passes through is, by its other nodes", () => {
		const { nodeSets } = weaponSetNodes(TREE, "identity", false);
		const { units } = classifyUnits({
			units: [
				path(13, [10, 13]),
				path(null, [13]),
				path(null, [10, 13]),
				path(12, [13, 12]),
			],
			rows: [row(10), row(12)],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", true),
			guideGroups: [],
			nodeSets,
		});
		const none = { measuredBy: "none", reason: "other" };
		expect(units).toMatchObject([
			none,
			none,
			{ measuredBy: "compare", rowKeys: ["node:10"] },
			{ measuredBy: "compare", rowKeys: ["node:12"] },
		]);
	});
});
