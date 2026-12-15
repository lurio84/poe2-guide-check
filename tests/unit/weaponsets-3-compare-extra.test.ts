import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import {
	pickEhpWeaponSet,
	thirdWeaponSetRefusal,
} from "../../src/compare/report.ts";
import { isSwapSlotRowKey } from "../../src/compare/rows.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import type { WeaponSetMapping } from "../../src/diff/weaponsets.ts";

// R-33b rules 2-3 and R-33d rules 1-2 (spec/R-33.md): extra synthetic cases for the refusal helper and anoint units.

const facts = (opts: {
	weaponSetCount?: 2 | 3;
	set3Node?: boolean;
	mainSkillWeaponSet?: 1 | 2 | 3;
}) =>
	({
		tree: {
			nodes: [
				{ id: 1, ascendancy: null, allocMode: 1 },
				...(opts.set3Node ? [{ id: 2, ascendancy: null, allocMode: 3 }] : []),
			],
		},
		items: {
			slots: [],
			...(opts.weaponSetCount ? { weaponSetCount: opts.weaponSetCount } : {}),
		},
		skills: {
			groups: [],
			...(opts.mainSkillWeaponSet
				? { mainSkillWeaponSet: opts.mainSkillWeaponSet }
				: {}),
		},
		config: {},
	}) as unknown as BuildFacts;

const MOVES_SET_1: WeaponSetMapping[] = [
	"swapped",
	"swap-1-3",
	"cycle-231",
	"cycle-312",
];
const KEEPS_SET_1: WeaponSetMapping[] = ["identity", "swap-2-3"];

const anointUnit = (slot: string): DiffUnit =>
	({
		kind: "anoint",
		slot,
		notable: "Heavy Buffer",
		user: null,
		guideAnoints: ["Heavy Buffer"],
	}) as DiffUnit;
const classifyAnoint = (slot: string, mapping: WeaponSetMapping) =>
	classifyUnits({
		units: [anointUnit(slot)],
		rows: [],
		candidates: [],
		weaponSetMapping: mapping,
		guideGroups: [],
	} as unknown as Parameters<typeof classifyUnits>[0]).units[0];

describe("three weapon sets refusal and anoint classification (R-33b)", () => {
	test("[R-33b] two-set builds are not refused", () => {
		expect(thirdWeaponSetRefusal(facts({}), facts({ weaponSetCount: 2 }))).toBe(
			null,
		);
	});

	// R-33d rule 1 replaces R-33b rule 1 (2026-12-15): three sets alone are accepted.
	test("[R-33d] a build with a set-3 node or weaponSetCount 3 is not refused", () => {
		expect(thirdWeaponSetRefusal(facts({}), facts({ set3Node: true }))).toBe(
			null,
		);
		expect(
			thirdWeaponSetRefusal(
				facts({ weaponSetCount: 3, mainSkillWeaponSet: 1 }),
				facts({}),
			),
		).toBe(null);
	});

	test("[R-33d] a main skill computed in weapon set 3 is refused, naming the build", () => {
		expect(
			thirdWeaponSetRefusal(
				facts({}),
				facts({ weaponSetCount: 3, mainSkillWeaponSet: 3 }),
			),
		).toBe(
			"User build's main skill is used only in the third weapon set, which this tool does not support yet.",
		);
	});

	test("[R-33d] when both main skills are in set 3 the guide is named", () => {
		expect(
			thirdWeaponSetRefusal(
				facts({ weaponSetCount: 3, mainSkillWeaponSet: 3 }),
				facts({ weaponSetCount: 3, mainSkillWeaponSet: 3 }),
			),
		).toBe(
			"Guide build's main skill is used only in the third weapon set, which this tool does not support yet.",
		);
	});

	test("[R-33d] pickEhpWeaponSet rejects weapon set 3", () => {
		expect(() =>
			pickEhpWeaponSet({
				saved: 3 as unknown as 1 | 2,
				ehp: [{ set: 3 as unknown as 1 | 2, TotalEHP: 1000 }],
			}),
		).toThrow(/weapon set 3/);
	});

	test("[R-33b] plain weapon rows follow whether the mapping moves user set 1", () => {
		for (const m of MOVES_SET_1) {
			expect(isSwapSlotRowKey("slot:Weapon 2", m)).toBe(true);
			expect(isSwapSlotRowKey("slot:Weapon 1 Swap", m)).toBe(true);
		}
		for (const m of KEEPS_SET_1) {
			expect(isSwapSlotRowKey("slot:Weapon 2", m)).toBe(false);
			expect(isSwapSlotRowKey("slot:Weapon 2 Swap", m)).toBe(true);
			expect(isSwapSlotRowKey("slot:Weapon 2 Set 3", m)).toBe(true);
		}
	});

	test("[R-33b] an anoint unit on a Set 3 slot is not measured (swap-slot)", () => {
		expect(classifyAnoint("Weapon 1 Set 3", "identity")).toMatchObject({
			measuredBy: "none",
			reason: "swap-slot",
		});
	});

	test("[R-33b] a plain weapon anoint unit is not measured when the mapping moves user set 1", () => {
		for (const m of MOVES_SET_1) {
			expect(classifyAnoint("Weapon 1", m)).toMatchObject({
				measuredBy: "none",
				reason: "swap-slot",
			});
		}
	});

	test("[R-33b] a plain weapon anoint unit is still tried when the mapping keeps user set 1", () => {
		for (const m of KEEPS_SET_1) {
			expect(classifyAnoint("Weapon 1", m)).not.toMatchObject({
				reason: "swap-slot",
			});
		}
	});
});
