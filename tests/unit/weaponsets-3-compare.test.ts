import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import { isSwapSlotRowKey } from "../../src/compare/rows.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import type { WeaponSetMapping } from "../../src/diff/weaponsets.ts";

// R-33b rules 2-4 (spec/R-33.md): compare classification with three weapon sets, synthetic inputs.
// assumed: Compare measures weapon set 1 and " Set 3" rows are inactive (not engine-probed; no
// three-set build loads at pin 601768b). Re-check on PoB2 v0.25+ before lifting the refusal.

const M = (s: string) => s as WeaponSetMapping;
const item = (name: string): ItemFact => ({
	name,
	rarity: "UNIQUE",
	text: `Rarity: UNIQUE\n${name}`,
});
const itemUnit = (slot: string, userSlot: string): DiffUnit =>
	({
		kind: "item",
		slot,
		userSlot,
		user: item("Bow"),
		guide: item("Staff"),
		sameName: false,
	}) as DiffUnit;
const row = (key: string) => ({
	key,
	category: "Item",
	name: key,
	dps: 100,
	dpsPercent: 10,
	ehp: 0,
	ehpPercent: 0,
});
const classifyOne = (unit: DiffUnit, mapping: string) => {
	const key = `slot:${unit.kind === "item" ? unit.slot : ""}`;
	const input = {
		units: [unit],
		rows: [row(key)],
		candidates: [{ category: "Item", key, evaluated: true }],
		weaponSetMapping: M(mapping),
		guideGroups: [],
	};
	return classifyUnits(input as unknown as Parameters<typeof classifyUnits>[0])
		.units[0];
};

describe("three weapon sets in compare classification (R-33b)", () => {
	test("[R-33b] a Set 3 row is a swap-slot row under any mapping", () => {
		expect(isSwapSlotRowKey("slot:Weapon 1 Set 3", M("identity"))).toBe(true);
		expect(isSwapSlotRowKey("slot:Weapon 2 Set 3", M("swap-2-3"))).toBe(true);
	});

	test("[R-33b] plain weapon rows are swap-slot rows when user set 1 is not guide set 1", () => {
		expect(isSwapSlotRowKey("slot:Weapon 1", M("cycle-231"))).toBe(true);
		expect(isSwapSlotRowKey("slot:Weapon 2", M("swap-1-3"))).toBe(true);
		expect(isSwapSlotRowKey("slot:Weapon 1", M("cycle-312"))).toBe(true);
	});

	test("[R-33b] plain weapon rows stay ranked when the mapping keeps set 1", () => {
		expect(isSwapSlotRowKey("slot:Weapon 1", M("identity"))).toBe(false);
		expect(isSwapSlotRowKey("slot:Weapon 1", M("swap-2-3"))).toBe(false);
		expect(isSwapSlotRowKey("slot:Gloves", M("cycle-231"))).toBe(false);
	});

	test("[R-33b] an item unit on a Set 3 slot is not measured (swap-slot)", () => {
		expect(
			classifyOne(itemUnit("Weapon 1 Set 3", "Weapon 1 Set 3"), "identity"),
		).toMatchObject({ measuredBy: "none", reason: "swap-slot" });
	});

	test("[R-33b] a plain weapon unit under a cycle mapping is not measured (swap-slot)", () => {
		expect(
			classifyOne(itemUnit("Weapon 1", "Weapon 1 Swap"), "cycle-231"),
		).toMatchObject({ measuredBy: "none", reason: "swap-slot" });
	});

	test("[R-33b] a plain weapon unit under swap-2-3 is still measured by its Compare row", () => {
		expect(
			classifyOne(itemUnit("Weapon 1", "Weapon 1"), "swap-2-3"),
		).toMatchObject({ measuredBy: "compare", rowKeys: ["slot:Weapon 1"] });
	});
});
