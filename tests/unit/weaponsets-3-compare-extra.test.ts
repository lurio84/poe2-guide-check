import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import { thirdWeaponSetRefusal } from "../../src/compare/report.ts";
import { isSwapSlotRowKey } from "../../src/compare/rows.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import type { WeaponSetMapping } from "../../src/diff/weaponsets.ts";

// R-33b rules 1-3 (spec/R-33.md): extra synthetic cases for the refusal helper and anoint units.

const facts = (opts: { weaponSetCount?: 2 | 3; set3Node?: boolean }) =>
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
		skills: { groups: [] },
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

	test("[R-33b] a user build with a set-3 node is refused, naming the user", () => {
		expect(thirdWeaponSetRefusal(facts({}), facts({ set3Node: true }))).toBe(
			"User build has a third weapon set, which this tool does not support yet.",
		);
	});

	test("[R-33b] a guide build with weaponSetCount 3 is refused, naming the guide", () => {
		expect(thirdWeaponSetRefusal(facts({ weaponSetCount: 3 }), facts({}))).toBe(
			"Guide build has a third weapon set, which this tool does not support yet.",
		);
	});

	test("[R-33b] when both builds have three sets the guide is named", () => {
		expect(
			thirdWeaponSetRefusal(
				facts({ set3Node: true }),
				facts({ weaponSetCount: 3 }),
			),
		).toBe(
			"Guide build has a third weapon set, which this tool does not support yet.",
		);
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
