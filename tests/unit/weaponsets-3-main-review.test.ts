import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	LoopItemRequest,
	LoopSlotsetRequest,
	Row,
} from "../../src/compare/types.ts";
import { diffAnoints, ownedNotables } from "../../src/diff/anoints.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { ItemUnit } from "../../src/diff/items.ts";
import type { ItemFact, ItemsFacts, TreeFacts } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { summarize } from "../../src/mcp/summary.ts";
import {
	buildFullReport,
	buildRankedDifferences,
	renderMarkdown,
} from "../../src/report/render.ts";

// R-33e rules 6-8 (spec/R-33.md): fix round 1 unit tests.

const itemWithAnoint = (name: string, anoint?: string): ItemFact => ({
	name,
	rarity: "RARE",
	text: anoint
		? `Rarity: RARE\n${name}\nTalisman\nImplicits: 1\n{enchant}Allocates ${anoint}\n+10 to Strength`
		: `Rarity: RARE\n${name}\nTalisman\nImplicits: 0\n+10 to Strength`,
});

const itemsFacts = (
	slots: { slot: string; item: ItemFact | null }[],
): ItemsFacts => ({
	slots,
	jewels: [],
	weaponSetCount: 3,
});

const treeFacts = (
	nodes: { id: number; name: string; allocMode: 0 | 1 | 2 | 3 }[],
): TreeFacts => ({
	treeVersion: "1_0",
	className: "Warrior",
	ascendClassName: "Master at Arms",
	nodes: nodes.map((n) => ({
		...n,
		type: "Notable",
		ascendancy: null,
		attribute: null,
		linked: [],
	})),
});

const baseReport = (overrides: Partial<CompareReport> = {}): CompareReport =>
	({
		basis: {
			config: "each build's own active set",
			preset: "none",
			configSetId: { guide: "1", user: "1" },
			ehpWeaponSet: {
				guide: { saved: 3, measured: 3, keptBy: "main-skill-set" },
				user: { saved: 3, measured: 3, keptBy: "main-skill-set" },
			},
			mainSkillWeaponSet: 3,
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		userFlags: userFlagsFor("identity", false),
		mainSkill: {
			guide: {
				group: 5,
				gem: "Pounce",
				CombinedDPS: 1000,
				FullDPS: 0,
				TotalDPS: 1000,
			},
			user: {
				group: 9,
				gem: "Pounce",
				CombinedDPS: 900,
				FullDPS: 0,
				TotalDPS: 900,
			},
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		spirit: {
			guide: { total: 100, reserved: 0, unreserved: 100, groups: [] },
			user: { total: 100, reserved: 0, unreserved: 100, groups: [] },
		},
		...overrides,
	}) as unknown as CompareReport;

const weapon1Row: Row = {
	key: "slot:Weapon 1",
	category: "Item",
	name: "Guide Mace",
	dps: 0,
	dpsPercent: 0,
	ehp: 500,
	ehpPercent: 8.5,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
};

describe("R-33e rules 6-8 (unit)", () => {
	test("[R-33e] Set 3 slotset equips anoint-adjusted guide text so the anoint is not counted twice", () => {
		const guideWeapon = itemWithAnoint("Guide Talisman", "Heavy Buffer");
		const userWeapon = itemWithAnoint("User Talisman");
		const guideSlots = [
			{ slot: "Weapon 1 Set 3", item: guideWeapon },
			{ slot: "Weapon 2 Set 3", item: null },
		];
		const userSlots = [
			{ slot: "Weapon 1 Set 3", item: userWeapon },
			{ slot: "Weapon 2 Set 3", item: null },
		];
		const units: DiffUnit[] = [
			{
				kind: "item",
				slot: "Weapon 1 Set 3",
				user: userWeapon,
				guide: guideWeapon,
				sameName: false,
			},
			{
				kind: "anoint",
				slot: "Weapon 1 Set 3",
				notable: "Heavy Buffer",
				user: userWeapon,
				guideAnoints: ["Heavy Buffer"],
			},
		];

		const first = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			guideSlots,
			userSlots,
			mainSkillInSet3: true,
		});
		const slotsetReq = first.loopRequests.find(
			(r): r is LoopSlotsetRequest => r.kind === "slotset",
		);
		const anointReq = first.loopRequests.find(
			(r): r is LoopItemRequest =>
				r.kind === "item" && r.id === "anoint:Weapon 1 Set 3:Heavy Buffer",
		);
		expect(slotsetReq).toBeDefined();
		expect(slotsetReq?.guideTexts[0]).not.toContain("Allocates Heavy Buffer");
		expect(slotsetReq?.guideTexts[0]).toContain("Implicits: 0");
		expect(anointReq?.guideText).toContain("{enchant}Allocates Heavy Buffer");

		const second = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			guideSlots,
			userSlots,
			mainSkillInSet3: true,
			loopResults: [
				{
					id: "slotset:Weapon 1 Set 3+Weapon 2 Set 3",
					dpsPct: 10.0,
					ehpPct: 1.0,
				},
				{
					id: "anoint:Weapon 1 Set 3:Heavy Buffer",
					dpsPct: 3.5,
					ehpPct: 0.2,
				},
			],
		});
		expect(second.units[0]).toMatchObject({
			measuredBy: "loop",
			dpsPct: 10.0,
			note: "without the guide's anoint Heavy Buffer",
		});
		expect(second.units[1]).toMatchObject({
			measuredBy: "loop",
			dpsPct: 3.5,
		});
	});

	test("[R-33e] Set 3 single-item fallback also uses anoint-adjusted guide text", () => {
		const guideWeapon = itemWithAnoint("Guide Talisman", "Heavy Buffer");
		const userWeapon = itemWithAnoint("User Talisman", "Crushing Verdict");
		const units: DiffUnit[] = [
			{
				kind: "item",
				slot: "Weapon 1 Set 3",
				user: userWeapon,
				guide: guideWeapon,
				sameName: false,
			},
		];
		const res = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			mainSkillInSet3: true,
		});
		const itemReq = res.loopRequests[0] as LoopItemRequest | undefined;
		expect(itemReq?.kind).toBe("item");
		expect(itemReq?.guideText).toContain("{enchant}Allocates Crushing Verdict");
		expect(itemReq?.guideText).not.toContain("Heavy Buffer");
	});

	test("[R-33e] ownedNotables and diffAnoints in rule-2 case: Weapon 1 inactive, allocMode 3 and Set 3 active", () => {
		const guide = itemsFacts([
			{
				slot: "Weapon 1 Set 3",
				item: itemWithAnoint("Guide Talisman", "Heavy Buffer"),
			},
		]);

		// Direction 1: user owns notable on Weapon 1 (inactive in set 3) -> guide Set 3 anoint MUST NOT be dropped.
		const userOnWeapon1 = itemsFacts([
			{
				slot: "Weapon 1",
				item: itemWithAnoint("User Mace", "Heavy Buffer"),
			},
			{
				slot: "Weapon 1 Set 3",
				item: itemWithAnoint("User Talisman"),
			},
		]);
		expect(
			ownedNotables(userOnWeapon1, treeFacts([]), true).has("heavy buffer"),
		).toBe(false);
		expect(
			diffAnoints(guide, userOnWeapon1, treeFacts([]), "identity", true, true),
		).toMatchObject([
			{ kind: "anoint", slot: "Weapon 1 Set 3", notable: "Heavy Buffer" },
		]);

		// Also allocMode 1 and 2 are inactive in set 3.
		const treeMode1And2 = treeFacts([
			{ id: 10, name: "Heavy Buffer", allocMode: 1 },
			{ id: 11, name: "Crushing Verdict", allocMode: 2 },
		]);
		expect(
			ownedNotables(itemsFacts([]), treeMode1And2, true).has("heavy buffer"),
		).toBe(false);
		expect(
			ownedNotables(itemsFacts([]), treeMode1And2, true).has(
				"crushing verdict",
			),
		).toBe(false);

		// Direction 2: user owns notable at allocMode 3 -> guide Set 3 anoint MUST NOT be emitted.
		const treeMode3 = treeFacts([
			{ id: 12, name: "Heavy Buffer", allocMode: 3 },
		]);
		const userBare = itemsFacts([
			{ slot: "Weapon 1 Set 3", item: itemWithAnoint("User Talisman") },
		]);
		expect(ownedNotables(userBare, treeMode3, true).has("heavy buffer")).toBe(
			true,
		);
		expect(
			diffAnoints(guide, userBare, treeMode3, "identity", true, true),
		).toEqual([]);

		// Set 3 slot anoint is also active in set 3.
		const userOnSet3 = itemsFacts([
			{
				slot: "Weapon 1 Set 3",
				item: itemWithAnoint("User Talisman", "Heavy Buffer"),
			},
		]);
		expect(
			ownedNotables(userOnSet3, treeFacts([]), true).has("heavy buffer"),
		).toBe(true);
		expect(
			diffAnoints(guide, userOnSet3, treeFacts([]), "identity", true, true),
		).toEqual([]);

		// Outside rule-2 case (default false): Weapon 1 active, allocMode 3 inactive.
		expect(
			ownedNotables(userOnWeapon1, treeFacts([]), false).has("heavy buffer"),
		).toBe(true);
		expect(ownedNotables(userBare, treeMode3, false).has("heavy buffer")).toBe(
			false,
		);
	});

	test("[R-33e] rule 7: nonzero slot:Weapon 1 row in rule-2 case is unranked in both Markdown and MCP JSON", () => {
		const report = baseReport({
			rows: [weapon1Row],
			unrankedRows: [{ key: "slot:Weapon 1", reason: "swap-slot" }],
		});
		const full = buildFullReport(report, {
			tree: { guide: "1_0", user: "1_0", same: true },
			target: { guide: "1_0", user: "1_0", same: true },
			ok: true,
			warnings: [],
		});
		expect(full.rankedDifferences.some((d) => d.key === "slot:Weapon 1")).toBe(
			false,
		);
		const md = renderMarkdown(full);
		expect(md).toContain("## Unranked rows");
		expect(md).toContain("| `slot:Weapon 1` |");

		const summary = JSON.parse(summarize(report, "report.json")) as {
			rows: { key: string }[];
			unrankedRows?: { key: string; reason: string }[];
		};
		expect(summary.rows.some((r) => r.key === "slot:Weapon 1")).toBe(false);
		expect(summary.unrankedRows).toEqual([
			{ key: "slot:Weapon 1", reason: "swap-slot" },
		]);

		// Outside rule-2 case (mainSkillWeaponSet absent): slot:Weapon 1 under identity IS ranked.
		const set1Report = baseReport({
			basis: {
				config: "each build's own active set",
				preset: "none",
				configSetId: { guide: "1", user: "1" },
			},
			rows: [weapon1Row],
		});
		expect(
			buildRankedDifferences(set1Report).some((d) => d.key === "slot:Weapon 1"),
		).toBe(true);
		const set1Summary = JSON.parse(summarize(set1Report, "report.json")) as {
			rows: { key: string }[];
			unrankedRows?: { key: string; reason: string }[];
		};
		expect(set1Summary.rows.some((r) => r.key === "slot:Weapon 1")).toBe(true);
		expect(set1Summary.unrankedRows).toBeUndefined();
	});

	test("[R-33e] rule 8: Set 3 loop ranked keys use loop:<description> like other loop rows", () => {
		const setUnit = {
			kind: "item",
			slot: "Weapon 1 Set 3",
			user: itemWithAnoint("Old Talisman"),
			guide: itemWithAnoint("New Talisman"),
			sameName: false,
			measuredBy: "loop",
			dpsPct: 12.16,
			ehpPct: 1.14,
			setKey: "slotset:Weapon 1 Set 3+Weapon 2 Set 3",
		} as ItemUnit & ClassifiedUnit;
		const singleItemUnit = {
			kind: "item",
			slot: "Weapon 2 Set 3",
			user: itemWithAnoint("Old Buckler"),
			guide: itemWithAnoint("New Buckler"),
			sameName: false,
			measuredBy: "loop",
			dpsPct: 4.0,
			ehpPct: 2.0,
		} as ItemUnit & ClassifiedUnit;
		const anointLoopUnit = {
			kind: "anoint",
			slot: "Weapon 1 Set 3",
			notable: "Heavy Buffer",
			user: itemWithAnoint("Old Talisman"),
			guideAnoints: ["Heavy Buffer"],
			measuredBy: "loop",
			dpsPct: 3.0,
			ehpPct: 0.5,
		} as ClassifiedUnit;
		const ranked = buildRankedDifferences(
			baseReport({ units: [setUnit, singleItemUnit, anointLoopUnit] }),
		);
		expect(ranked).toHaveLength(3);
		for (const entry of ranked) {
			expect(entry.key).toBe(`loop:${entry.name}`);
			expect(entry.key).not.toMatch(/^loop:(slotset|slot|anoint):/);
		}
	});
});
