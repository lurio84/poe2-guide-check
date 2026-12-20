import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";

// R-09q (spec/R-09.md, 2026-12-20): quest rewards are passive tree nodes since PoB2 v0.27.0, so the
// realistic config no longer carries any `quest*` config key (the old FIXED_QUEST_VARS /
// BRANCHING_QUEST_VARS path is removed). Target tests: test.fails until the rule is implemented.
// The existing quest tests in config-evaluate.test.ts contradict this and are the implementer's to remove.

const NEUTRAL: ConfigSignals = {
	mainSkill: { name: "Default Attack", skillTypes: [] },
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
		Life: 0,
		MaximumValour: 0,
	},
	skills: [],
};

describe("realistic config has no quest keys (R-09q)", () => {
	test.fails("[R-09q] R-09q the realistic values carry no quest* key, whatever the build input holds", () => {
		const input: Record<string, string | number | boolean> = {
			"questAct 1ClearfellBeira": false,
			"questAct 3Venom CryptsVenom Draught":
				"25% increased Mana Regeneration Rate",
			"questInterlude 2QimahSeven Pillars": "+5% to all Elemental Resistances",
		};
		for (const preset of ["pinnacle-boss", "mapping"] as const) {
			const res = evaluateRealisticConfig(NEUTRAL, preset, {
				input,
				customMods: [],
			});
			expect(
				Object.keys(res.values).filter((k) => k.startsWith("quest")),
				preset,
			).toEqual([]);
			expect(res.values).toEqual({
				...PRESETS[preset],
				DisableEHPGainOnBlock: true,
			});
			expect(res.rows).toEqual([]);
		}
	});
});
