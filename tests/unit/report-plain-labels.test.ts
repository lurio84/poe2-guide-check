import { describe, expect, test } from "vitest";
import { nameNodeRow } from "../../src/compare/report.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import type { ItemUnit } from "../../src/diff/items.ts";
import { makeNodeLabeler } from "../../src/diff/node-labels.ts";
import type { ItemFact, NodeFact } from "../../src/diff/types.ts";
import {
	buildFullReport,
	buildRankedDifferences,
	renderMarkdown,
} from "../../src/report/render.ts";

const item = (name: string): ItemFact => ({
	name,
	rarity: "RARE",
	text: `Rarity: RARE\n${name}\nStaff`,
});

function compareWith(units: ClassifiedUnit[], rows: Row[] = []): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "none",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "swapped",
		mainSkill: {
			guide: { group: 1, gem: "A", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
			user: { group: 1, gem: "A", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units,
		rows,
		unmappedRows: [],
	};
}

const node = (
	id: number,
	linked: number[],
	type = "Normal",
	name = "",
): NodeFact => ({
	id,
	name,
	type,
	ascendancy: null,
	attribute: null,
	allocMode: 0,
	linked,
});

describe("plain report labels", () => {
	test("a weapon set compared against the other set reads in plain words", () => {
		const mk = (slot: string, userSlot: string): ItemUnit & ClassifiedUnit =>
			({
				kind: "item",
				slot,
				userSlot,
				user: item("Old staff"),
				guide: item("New staff"),
				sameName: false,
				measuredBy: "loop",
				dpsPct: -5,
				ehpPct: -2,
				setKey: "slotset:Weapon 1+Weapon 2",
			}) as ItemUnit & ClassifiedUnit;
		const ranked = buildRankedDifferences(
			compareWith([
				mk("Weapon 1", "Weapon 1 Swap"),
				mk("Weapon 2", "Weapon 2 Swap"),
			]),
		);
		const text = ranked.map((r) => `${r.name} ${r.flags.join(" ")}`).join("\n");
		expect(text).toContain(
			"item set in guide's main weapon set vs your swap set",
		);
		expect(text).not.toContain("/ user");
		expect(text).not.toContain("Swap,");
	});

	test("an unnamed small passive is named after the nearest notable, lowest id on a tie", () => {
		// 3209 - 10 - 11(Notable "Far") ; 3209 - 20(Notable "Zed") ; 3209 - 15(Notable "Alpha")
		const nodes = [
			node(3209, [10, 20, 15]),
			node(10, [3209, 11]),
			node(11, [10], "Notable", "Far"),
			node(20, [3209], "Notable", "Zed"),
			node(15, [3209], "Notable", "Alpha"),
		];
		const label = makeNodeLabeler(nodes);
		expect(label(3209)).toBe("small passive near Alpha");
		expect(label(20)).toBe("Zed");
		const row = {
			key: "node:3209",
			name: "node:3209",
			category: "Tree",
		} as Row;
		const named = nameNodeRow(row, label);
		expect(named.name).toBe("small passive near Alpha");
		expect(named.key).toBe("node:3209");
		expect(nameNodeRow({ ...row, name: "Iron Will" }, label).name).toBe(
			"Iron Will (near Alpha)",
		);
	});

	test("a named small passive says where it is; notables and far-off ones keep their name", () => {
		const nodes = [
			node(3209, [20, 15], "Normal", "Evasion"),
			node(20, [3209], "Notable", "Zed"),
			node(15, [3209], "Notable", "Alpha"),
			node(7, [8], "Normal", "Evasion"),
			node(8, [7], "Normal", "Evasion"),
		];
		const label = makeNodeLabeler(nodes);
		expect(label(3209)).toBe("Evasion (near Alpha)");
		expect(label(3209, "Evasion")).toBe("Evasion (near Alpha)");
		expect(label(20)).toBe("Zed");
		expect(label(7)).toBe("Evasion");
		const row = {
			key: "node:3209",
			name: "Evasion",
			category: "Tree",
		} as Row;
		const named = nameNodeRow(row, label);
		expect(named.name).toBe("Evasion (near Alpha)");
		expect(named.key).toBe("node:3209");
	});

	test("compare pairs and tree-unit names read as display names, not node ids", () => {
		const unit = {
			kind: "tree",
			op: "add",
			target: 3209,
			name: "Evasion",
			nodes: [3209],
			shared: [],
			orphans: [],
			measuredBy: "compare",
			rowKeys: ["node:3209"],
		} as unknown as ClassifiedUnit;
		const report = {
			...compareWith([unit]),
			tree: {
				guide: { level: 1, allocated: 0, ascendancy: 0 },
				user: { level: 1, allocated: 0, ascendancy: 0 },
				nodeNames: { "3209": "Evasion (near Alpha)" },
			},
		} as unknown as CompareReport;
		const md = renderMarkdown(
			buildFullReport(report, {
				tree: { guide: "0_4", user: "0_4", same: true },
				target: { guide: "0_4", user: "0_4", same: true },
				ok: true,
				warnings: [],
			}),
		);
		expect(md).toContain("tree (add): Evasion (near Alpha) (1 node)");
		expect(md).toContain("compare (Evasion (near Alpha))");
		expect(md).not.toContain("nodes 3209");
	});

	test("an unnamed small passive with no notable in reach keeps its node id", () => {
		const label = makeNodeLabeler([node(7, [8]), node(8, [7])]);
		expect(label(7)).toBe("small passive (node 7)");
	});

	test("[R-33d] Set 3 weapon slots read as the third set in labels and top details", () => {
		const mk = (
			slot: string,
			userSlot: string,
			setKey: string,
		): ItemUnit & ClassifiedUnit =>
			({
				kind: "item",
				slot,
				userSlot,
				user: item("Old talisman"),
				guide: item("New talisman"),
				sameName: false,
				measuredBy: "loop",
				dpsPct: 5,
				ehpPct: 2,
				setKey,
			}) as ItemUnit & ClassifiedUnit;
		const report = compareWith([
			mk("Weapon 1 Set 3", "Weapon 1 Swap", "slotset:Weapon 1 Set 3"),
			mk("Weapon 1 Swap", "Weapon 1 Set 3", "slotset:Weapon 1 Swap"),
			mk("Weapon 1", "Weapon 1 Set 3", "slotset:Weapon 1"),
		]);
		const ranked = buildRankedDifferences(report);
		const text = ranked.map((r) => `${r.name} ${r.flags.join(" ")}`).join("\n");
		expect(text).toContain("guide's third weapon set vs your swap set");
		expect(text).toContain("guide's swap weapon set vs your third set");
		expect(text).toContain("guide's main weapon set vs your third set");
		expect(text).not.toContain("guide's main weapon set vs your swap set");

		const full = buildFullReport(report, {
			tree: { guide: "1_0", user: "1_0", same: true },
			target: { guide: "1_0", user: "1_0", same: true },
			ok: true,
			warnings: [],
		});
		const detailLabels = full.topDifferences.map((d) => d.detail?.label ?? "");
		expect(detailLabels).toContain(
			"Weapon 1 Set 3 (your set 2 = guide's set 3)",
		);
		expect(detailLabels).toContain(
			"Weapon 1 Swap (your set 3 = guide's set 2)",
		);
		expect(detailLabels).toContain("Weapon 1 (your set 3 = guide's set 1)");
	});

	test("[R-33d] tree footnote states the three-set formula only when weapon set 3 points are present", () => {
		const version = {
			tree: { guide: "1_0", user: "1_0", same: true },
			target: { guide: "1_0", user: "1_0", same: true },
			ok: true,
			warnings: [],
		};
		const twoSet = {
			...compareWith([]),
			tree: {
				guide: {
					passivePoints: 100,
					ascendancyPoints: 8,
					weaponSet1Points: 4,
					weaponSet2Points: 4,
				},
				user: {
					passivePoints: 100,
					ascendancyPoints: 8,
					weaponSet1Points: 4,
					weaponSet2Points: 4,
				},
			},
		} as unknown as CompareReport;
		const threeSet = {
			...twoSet,
			tree: {
				...twoSet.tree,
				guide: { ...twoSet.tree?.guide, weaponSet3Points: 6 },
			},
		} as unknown as CompareReport;
		const md2 = renderMarkdown(buildFullReport(twoSet, version));
		const md3 = renderMarkdown(buildFullReport(threeSet, version));
		expect(md2).toContain("subtract min(weapon set 1, weapon set 2)");
		expect(md3).toContain(
			"subtract (weapon set 1 + weapon set 2 + weapon set 3) - max(weapon set 1, weapon set 2, weapon set 3)",
		);
		expect(md3).not.toContain("min(weapon set 1, weapon set 2)");
	});
});
