import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type {
	ConfigSignalAilmentDurations,
	ConfigSignalSkill,
	ConfigSignals,
} from "../../src/config/signals.ts";

type Ail = keyof ConfigSignalAilmentDurations;

const EMPTY_BUILD = {
	input: {} as Record<string, string | number | boolean>,
	customMods: [] as string[],
};

function makeSkill(
	name: string,
	ailment: Ail,
	chance: number,
	duration: number,
): ConfigSignalSkill {
	return {
		name,
		group: 1,
		weaponSet: 1,
		skillTypes: ["Spell", "Damage"],
		supports: [],
		ailments: {
			Bleed: 0,
			Poison: 0,
			Ignite: 0,
			Shock: 0,
			Chill: 0,
			Freeze: 0,
			Electrocute: 0,
			Pin: 0,
			[ailment]: chance,
		},
		ailmentDurations: {
			Shock: 0,
			Ignite: 0,
			Chill: 0,
			Bleed: 0,
			Poison: 0,
			[ailment]: duration,
		},
		chances: {
			Blind: 0,
			Daze: 0,
			Impale: 0,
			FireExposure: 0,
			ColdExposure: 0,
			LightningExposure: 0,
		},
		critChance: 0,
		speed: 3,
		hitChance: 100,
		hitRate: 3,
		comboStacksMax: 0,
	};
}

function makeSignals(skills: ConfigSignalSkill[]): ConfigSignals {
	return {
		mainSkill: { name: skills[0]?.name ?? "Frostbolt", skillTypes: ["Spell"] },
		passives: { keystones: [], notables: [] },
		uniques: [],
		flags: {
			CanGainRage: false,
			CanWither: false,
			ApplyCriticalWeakness: false,
			CanHaveTailwind: false,
			CanArmourBreak: false,
			CanApplyFireExposure: false,
			CanApplyColdExposure: false,
			CanApplyLightningExposure: false,
			Onslaught: false,
			ArcaneSurge: false,
			UnholyMight: false,
			EldritchEmpowerment: false,
			Unravelling: false,
			HaveMaximumPowerCharges: false,
			HaveMaximumFrenzyCharges: false,
			HaveMaximumEnduranceCharges: false,
			LowLife: false,
			FullLife: false,
		},
		maxima: {
			PowerChargesMax: 3,
			FrenzyChargesMax: 3,
			EnduranceChargesMax: 3,
			MaximumRage: 30,
			ComboStacksMax: 0,
			WindDancerStacksLimit: 0,
			ScavengedPlatingStacksLimit: 0,
			EnergyShield: 0,
		},
		skills,
	};
}

describe("ailment uptime missing-duration handling (R-09d r1)", () => {
	test("[R-09] zero duration with positive chance yields 0 % uptime review row and never enables", async () => {
		const cases: Array<{ ailment: Ail; key: string; label: string }> = [
			{ ailment: "Shock", key: "conditionEnemyShocked", label: "Shock" },
			{ ailment: "Ignite", key: "conditionEnemyIgnited", label: "Ignite" },
			{ ailment: "Chill", key: "conditionEnemyChilled", label: "Chill" },
			{ ailment: "Bleed", key: "conditionEnemyBleeding", label: "Bleed" },
			{ ailment: "Poison", key: "conditionEnemyPoisoned", label: "Poison" },
		];
		for (const { ailment, key, label } of cases) {
			const res = await evaluateRealisticConfig(
				makeSignals([makeSkill("Frostbolt", ailment, 100, 0)]),
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect(key in res.values, `${key} must not be enabled`).toBe(false);
			const row = res.rows.find((r) => r.key === key);
			expect(row?.status).toBe("review");
			expect(row?.source).toBe(`${label} uptime 0 % from Frostbolt`);
		}
	});
});
