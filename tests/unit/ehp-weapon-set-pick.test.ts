import { describe, expect, test } from "vitest";
import { pickEhpWeaponSet } from "../../src/compare/report.ts";
import { unrankedSwapSlotRows } from "../../src/compare/rows.ts";

// R-17k (spec/R-17.md): which weapon set TotalEHP is measured in, and why (basis.ehpWeaponSet).

describe("R-17k: pickEhpWeaponSet", () => {
	test("[R-17] one entry: PoB kept the saved set (main skill group bound to it)", () => {
		expect(
			pickEhpWeaponSet({ saved: 1, ehp: [{ set: 1, TotalEHP: 100 }] }),
		).toEqual({ saved: 1, measured: 1, keptBy: "main-skill-set" });
	});

	test("[R-17] the other set with higher TotalEHP is measured", () => {
		expect(
			pickEhpWeaponSet({
				saved: 2,
				ehp: [
					{ set: 2, TotalEHP: 32_021 },
					{ set: 1, TotalEHP: 311_163 },
				],
			}),
		).toEqual({ saved: 2, measured: 1, keptBy: "higher-ehp" });
	});

	test("[R-17] the saved set with higher TotalEHP is kept", () => {
		expect(
			pickEhpWeaponSet({
				saved: 1,
				ehp: [
					{ set: 1, TotalEHP: 25_307 },
					{ set: 2, TotalEHP: 24_367 },
				],
			}),
		).toEqual({ saved: 1, measured: 1, keptBy: "higher-ehp" });
	});

	test("[R-17] a tie (relative difference ≤ 1e-9) keeps the saved set", () => {
		expect(
			pickEhpWeaponSet({
				saved: 2,
				ehp: [
					{ set: 2, TotalEHP: 1_000_000 },
					{ set: 1, TotalEHP: 1_000_000.0001 },
				],
			}),
		).toEqual({ saved: 2, measured: 2, keptBy: "equal" });
	});
});

describe("R-12 / R-17k: unrankedSwapSlotRows", () => {
	test("[R-12] nonzero weapon rows under a swapped mapping, with reason swap-slot", () => {
		const rows = [
			{ key: "slot:Weapon 1", zero: false },
			{ key: "slot:Weapon 2", zero: true },
			{ key: "slot:Gloves", zero: false },
			{ key: "slot:Weapon 1 Swap", zero: false },
		];
		expect(unrankedSwapSlotRows(rows, "swapped")).toEqual([
			{ key: "slot:Weapon 1", reason: "swap-slot" },
			{ key: "slot:Weapon 1 Swap", reason: "swap-slot" },
		]);
		expect(unrankedSwapSlotRows(rows, "identity")).toEqual([
			{ key: "slot:Weapon 1 Swap", reason: "swap-slot" },
		]);
	});
});
