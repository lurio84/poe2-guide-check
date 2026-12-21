import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import {
	pickEhpWeaponSet,
	thirdWeaponSetRefusal,
} from "../../src/compare/report.ts";
import { isSwapSlotRowKey } from "../../src/compare/rows.ts";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { ItemUnit } from "../../src/diff/items.ts";
import type { BuildFacts, ItemFact } from "../../src/diff/types.ts";
import {
	userFlagsFor,
	type WeaponSetMapping,
	weaponSetSlots,
} from "../../src/diff/weaponsets.ts";
import {
	buildFullReport,
	buildRankedDifferences,
	renderMarkdown,
} from "../../src/report/render.ts";

// R-33e (spec/R-33.md): unit tests for rules 1-4.

const item = (name: string): ItemFact => ({
	name,
	rarity: "RARE",
	text: `Rarity: RARE\n${name}\nTalisman\nImplicits: 0\n+10 to Strength`,
});

const facts = (mainSkillWeaponSet: 1 | 2 | 3): BuildFacts =>
	({
		tree: { nodes: [] },
		items: { slots: [], weaponSetCount: 3 },
		skills: { groups: [], mainSkillWeaponSet },
		config: {},
	}) as unknown as BuildFacts;

const itemUnit = (slot: string, userSlot?: string): DiffUnit =>
	({
		kind: "item",
		slot,
		...(userSlot ? { userSlot } : {}),
		user: item("User Weapon"),
		guide: item("Guide Weapon"),
		sameName: false,
	}) as DiffUnit;

const anointUnit = (slot: string): DiffUnit =>
	({
		kind: "anoint",
		slot,
		notable: "Heavy Buffer",
		user: item("User Weapon"),
		guideAnoints: ["Heavy Buffer"],
	}) as DiffUnit;

const OTHER_MAPPINGS: WeaponSetMapping[] = [
	"swap-2-3",
	"swap-1-3",
	"cycle-231",
	"cycle-312",
];

describe("R-33e main skill in weapon set 3 (unit)", () => {
	test("[R-33e] thirdWeaponSetRefusal with allowBoth refuses only when exactly one main is in set 3", () => {
		expect(
			thirdWeaponSetRefusal(facts(3), facts(3), { allowBoth: true }),
		).toBeNull();
		expect(
			thirdWeaponSetRefusal(facts(1), facts(1), { allowBoth: true }),
		).toBeNull();
		expect(thirdWeaponSetRefusal(facts(3), facts(1), { allowBoth: true })).toBe(
			"Guide build's main skill is used only in the third weapon set, which this tool does not support yet.",
		);
		expect(thirdWeaponSetRefusal(facts(1), facts(3), { allowBoth: true })).toBe(
			"User build's main skill is used only in the third weapon set, which this tool does not support yet.",
		);
	});

	test("[R-33e] pickEhpWeaponSet accepts weapon set 3 when allowThirdSet is true", () => {
		expect(
			pickEhpWeaponSet({ saved: 3, ehp: [{ set: 3, TotalEHP: 5000 }] }, true),
		).toEqual({ saved: 3, measured: 3, keptBy: "main-skill-set" });
		expect(weaponSetSlots(3)).toEqual(["Weapon 1 Set 3", "Weapon 2 Set 3"]);
	});

	test("[R-33e] classifyUnits in rule-2 case measures Set 3 via slotset and marks set 1/2 as swap-slot", () => {
		const guideSlots = [
			{ slot: "Weapon 1", item: item("W1") },
			{ slot: "Weapon 2", item: null },
			{ slot: "Weapon 1 Swap", item: item("W1S") },
			{ slot: "Weapon 2 Swap", item: null },
			{ slot: "Weapon 1 Set 3", item: item("Guide Talisman") },
			{ slot: "Weapon 2 Set 3", item: null },
		];
		for (const mapping of ["identity", "swapped"] as const) {
			const units = [
				itemUnit("Weapon 1"),
				itemUnit("Weapon 1 Swap"),
				itemUnit("Weapon 1 Set 3"),
				anointUnit("Weapon 1"),
				anointUnit("Weapon 1 Set 3"),
			];
			const first = classifyUnits({
				units,
				rows: [],
				weaponSetMapping: mapping,
				userFlags: userFlagsFor(mapping, false),
				guideGroups: [],
				guideSlots,
				guideActiveWeaponSet: 1,
				userActiveWeaponSet: 1,
				mainSkillInSet3: true,
			});
			expect(first.loopRequests.map((r) => r.id)).toEqual([
				"slotset:Weapon 1 Set 3+Weapon 2 Set 3",
				"anoint:Weapon 1 Set 3:Heavy Buffer",
			]);
			expect(
				first.loopRequests.some((r) => r.id === "slotset:Weapon 1+Weapon 2"),
			).toBe(false);

			const second = classifyUnits({
				units,
				rows: [],
				weaponSetMapping: mapping,
				userFlags: userFlagsFor(mapping, false),
				guideGroups: [],
				guideSlots,
				guideActiveWeaponSet: 1,
				userActiveWeaponSet: 1,
				mainSkillInSet3: true,
				loopResults: [
					{
						id: "slotset:Weapon 1 Set 3+Weapon 2 Set 3",
						dpsPct: 12.16,
						ehpPct: 1.14,
					},
					{
						id: "anoint:Weapon 1 Set 3:Heavy Buffer",
						dpsPct: 2.0,
						ehpPct: 0.5,
					},
				],
			});
			expect(second.units[0]).toMatchObject({
				measuredBy: "none",
				reason: "swap-slot",
			});
			expect(second.units[1]).toMatchObject({
				measuredBy: "none",
				reason: "swap-slot",
			});
			expect(second.units[2]).toMatchObject({
				measuredBy: "loop",
				dpsPct: 12.16,
				ehpPct: 1.14,
				setKey: "slotset:Weapon 1 Set 3+Weapon 2 Set 3",
			});
			expect(second.units[3]).toMatchObject({
				measuredBy: "none",
				reason: "swap-slot",
			});
			expect(second.units[4]).toMatchObject({
				measuredBy: "loop",
				dpsPct: 2.0,
				ehpPct: 0.5,
			});
		}
	});

	test("[R-33e] under the other four mappings every weapon unit is swap-slot in the rule-2 case", () => {
		for (const mapping of OTHER_MAPPINGS) {
			const res = classifyUnits({
				units: [
					itemUnit("Weapon 1"),
					itemUnit("Weapon 1 Swap"),
					itemUnit("Weapon 1 Set 3"),
					anointUnit("Weapon 1 Set 3"),
				],
				rows: [],
				weaponSetMapping: mapping,
				userFlags: userFlagsFor(mapping, false),
				guideGroups: [],
				mainSkillInSet3: true,
			});
			expect(res.loopRequests).toEqual([]);
			for (const u of res.units) {
				expect(u).toMatchObject({ measuredBy: "none", reason: "swap-slot" });
			}
		}
		expect(isSwapSlotRowKey("slot:Weapon 1", "identity", true)).toBe(true);
		expect(isSwapSlotRowKey("slot:Weapon 1", "identity", false)).toBe(false);
	});

	test("[R-33e] a ranked Set 3 row reads as the third weapon set and its key names Set 3", () => {
		const unit = {
			kind: "item",
			slot: "Weapon 1 Set 3",
			user: item("Old Talisman"),
			guide: item("New Talisman"),
			sameName: false,
			measuredBy: "loop",
			dpsPct: 12.16,
			ehpPct: 1.14,
			setKey: "slotset:Weapon 1 Set 3+Weapon 2 Set 3",
		} as ItemUnit & ClassifiedUnit;
		const report = {
			basis: {
				config: "each build's own active set",
				preset: "none",
				configSetId: { guide: "1", user: "1" },
				ehpWeaponSet: {
					guide: { saved: 3, measured: 3, keptBy: "main-skill-set" },
					user: { saved: 3, measured: 3, keptBy: "main-skill-set" },
				},
			},
			dpsStat: "TotalDPS",
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			mainSkill: {
				guide: { group: 5, gem: "Pounce", TotalDPS: 1000, TotalEHP: 5000 },
				user: { group: 9, gem: "Pounce", TotalDPS: 900, TotalEHP: 4900 },
			},
			dpsComparable: true,
			config: [],
			units: [unit],
			rows: [],
			unmappedRows: [],
			spirit: {
				guide: { total: 100, reserved: 0, unreserved: 100, groups: [] },
				user: { total: 100, reserved: 0, unreserved: 100, groups: [] },
			},
		} as unknown as CompareReport;
		const ranked = buildRankedDifferences(report);
		expect(ranked).toHaveLength(1);
		expect(ranked[0]?.key).toContain("Set 3");
		expect(ranked[0]?.name).toContain("third weapon set");
		const full = buildFullReport(report, {
			tree: { guide: "1_0", user: "1_0", same: true },
			target: { guide: "1_0", user: "1_0", same: true },
			ok: true,
			warnings: [],
		});
		const md = renderMarkdown(full);
		expect(md).toContain("third weapon set");
		expect(md).toContain(
			"EHP measured in: guide weapon set 3 (saved: 3), your weapon set 3 (saved: 3)",
		);
	});
});
