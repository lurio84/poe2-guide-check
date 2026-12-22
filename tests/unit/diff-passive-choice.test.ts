import { describe, expect, test } from "vitest";
import { diffTree } from "../../src/diff/tree.ts";
import type { NodeFact, TreeFacts } from "../../src/diff/types.ts";

const facts = (extra: Partial<NodeFact>): TreeFacts => ({
	treeVersion: "1_0",
	className: "Ranger",
	ascendClassName: "Deadeye",
	nodes: [
		{
			id: 5,
			name: "Option",
			type: "Notable",
			ascendancy: "Deadeye",
			attribute: null,
			allocMode: 0,
			linked: [],
			...extra,
		},
	],
});
const chosen = (effectId: number, name: string) => ({
	choice: { node: "Own Name", effectId, name },
});

describe("passive choice units", () => {
	test("[R-07-choice] options are compared by effectId, not by name", () => {
		expect(
			diffTree(facts(chosen(1, "Same")), facts(chosen(2, "Same"))),
		).toEqual([
			{
				kind: "passive-choice",
				nodeId: 5,
				name: "Own Name",
				guide: { effectId: 1, name: "Same" },
				user: { effectId: 2, name: "Same" },
			},
		]);
		expect(diffTree(facts(chosen(1, "A")), facts(chosen(1, "B")))).toEqual([]);
	});

	test("[R-07-choice] a side without a saved option gives no unit", () => {
		expect(diffTree(facts({}), facts(chosen(2, "B")))).toEqual([]);
		expect(diffTree(facts(chosen(1, "A")), facts({}))).toEqual([]);
	});
});
