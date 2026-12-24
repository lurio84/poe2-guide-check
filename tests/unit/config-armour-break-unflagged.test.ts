import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type {
	ConfigSignalSkill,
	ConfigSignals,
} from "../../src/config/signals.ts";

// R-09r (spec/R-09.md): a named armour-break source gives its review row also when PoB2 raises no
// CanArmourBreak for it. At fe64d19 PoB2 maps no stat of these to the flag: Corrosion
// (Data/Skills/sup_dex.lua:1569, `armour_break_for_%_of_poison_damage_over_poison_duration` is mapped only
// inside Poisonburst Arrow, act_dex.lua:5795), Ferocious Roar (act_str.lua:5421) and Armour Break II / III
// (sup_str.lua:229-288, the gem data holds no armour-break stat).

const skill = (name: string, supports: string[] = []): ConfigSignalSkill => ({
	name,
	group: 1,
	weaponSet: 1,
	skillTypes: [],
	supports,
	ailments: {
		Bleed: 0,
		Poison: 0,
		Ignite: 0,
		Shock: 0,
		Chill: 0,
		Freeze: 0,
		Electrocute: 0,
		Pin: 0,
	},
	ailmentDurations: { Shock: 8, Ignite: 4, Chill: 8, Bleed: 5, Poison: 2 },
	chances: {
		Blind: 0,
		Daze: 0,
		Impale: 0,
		FireExposure: 0,
		ColdExposure: 0,
		LightningExposure: 0,
	},
	critChance: 0,
	speed: 0,
	hitChance: 100,
	hitRate: 0,
	comboStacksMax: 0,
});

const signals = (
	canArmourBreak: boolean,
	skills: ConfigSignalSkill[],
	notables: ConfigSignals["passives"]["notables"] = [],
): ConfigSignals =>
	({
		mainSkill: { name: "Default Attack", skillTypes: [] },
		passives: { keystones: [], notables },
		uniques: [],
		flags: { CanArmourBreak: canArmourBreak },
		maxima: {},
		skills,
	}) as unknown as ConfigSignals;

const armourBroken = (s: ConfigSignals) => {
	const { values, rows } = evaluateRealisticConfig(s, "pinnacle-boss", {
		input: {},
		customMods: [],
	});
	return {
		value: values.conditionEnemyArmourBroken,
		row: rows.find((r) => r.key === "conditionEnemyArmourBroken"),
	};
};

describe("armour-break sources PoB2 does not flag (R-09r)", () => {
	test.fails("[R-09r] Corrosion alone is a review row with or without CanArmourBreak, and sets no value", () => {
		const build = [skill("Thrashing Vines", ["Corrosion"])];
		for (const flag of [false, true]) {
			expect(armourBroken(signals(flag, build)), `flag ${flag}`).toEqual({
				value: undefined,
				row: {
					key: "conditionEnemyArmourBroken",
					class: 3,
					status: "review",
					source: "Armour Break only from incidental sources (Corrosion)",
				},
			});
		}
	});

	test.fails("[R-09r] a dedicated source PoB2 raises no flag for is a review row, never enabled", () => {
		for (const build of [
			[skill("Ferocious Roar")],
			[skill("Boneshatter", ["Armour Break III"])],
		]) {
			const { value, row } = armourBroken(signals(false, build));
			expect(value).toBeUndefined();
			expect(row?.status).toBe("review");
			expect(row?.source).toMatch(
				/^Armour Break from (Ferocious Roar|Armour Break III), which Path of Building does not count/,
			);
		}
	});

	test("[R-09r] no named source and no flag still gives no row; an unused-set Anvil's Weight keeps its own", () => {
		expect(armourBroken(signals(false, [skill("Fireball")])).row).toBe(
			undefined,
		);
		expect(
			armourBroken(
				signals(
					false,
					[skill("Fireball")],
					[{ name: "Anvil's Weight", weaponSet: 2 }],
				),
			).row?.source,
		).toBe("Anvil's Weight in weapon set 2, no skill used from that set");
	});
});
