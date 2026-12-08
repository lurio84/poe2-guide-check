import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type {
	ConfigSignalFlags,
	ConfigSignalMaxima,
	ConfigSignalSkill,
	ConfigSignals,
} from "../../src/config/signals.ts";

// R-09d (spec/R-09.md): ailment conditions from uptime. Target tests written by Claude; the new
// signal fields do not exist yet, so skills are built untyped. `.fails` is removed only by the gate.
type Ail = "Shock" | "Ignite" | "Chill" | "Bleed" | "Poison";
const skill = (
	name: string,
	o: {
		hitChance?: number;
		hitRate?: number;
		chance?: Partial<Record<Ail, number>>;
		duration?: Partial<Record<Ail, number>>;
		skillTypes?: string[];
	},
) =>
	({
		name,
		group: 1,
		weaponSet: 1,
		skillTypes: o.skillTypes ?? ["Attack", "Damage"],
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
			...o.chance,
		},
		chances: { Blind: 0, Daze: 0, Impale: 0 },
		critChance: 0,
		speed: o.hitRate ?? 0,
		hitChance: o.hitChance ?? 100,
		hitRate: o.hitRate ?? 0,
		ailmentDurations: {
			Shock: 8,
			Ignite: 4,
			Chill: 8,
			Bleed: 5,
			Poison: 2,
			...o.duration,
		},
	}) as unknown as ConfigSignalSkill;

const EMPTY_BUILD = {
	input: {} as Record<string, string | number | boolean>,
	customMods: [] as string[],
};

// Copied from tests/unit/config-evaluate.test.ts (makeSignals) to keep this file standalone.
function makeSignals(
	overrides: {
		mainSkill?: { name: string; skillTypes: string[] };
		passives?: Partial<ConfigSignals["passives"]>;
		uniques?: ConfigSignals["uniques"];
		flags?: Partial<ConfigSignalFlags>;
		maxima?: Partial<ConfigSignalMaxima>;
		skills?: ConfigSignalSkill[];
	} = {},
): ConfigSignals {
	return {
		mainSkill: overrides.mainSkill ?? {
			name: "Default Attack",
			skillTypes: [],
		},
		passives: {
			keystones: [],
			notables: [],
			...overrides.passives,
		},
		uniques: overrides.uniques ?? [],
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
			...overrides.flags,
		},
		maxima: {
			PowerChargesMax: 3,
			FrenzyChargesMax: 3,
			EnduranceChargesMax: 3,
			MaximumRage: 30, // PoB base fallback even with no rage source (spec/R-09.md:13)
			ComboStacksMax: 0,
			WindDancerStacksLimit: 0,
			ScavengedPlatingStacksLimit: 0,
			EnergyShield: 0,
			...overrides.maxima,
		},
		skills: overrides.skills ?? [],
	};
}

const evalSkills = async (skills: ConfigSignalSkill[]) =>
	evaluateRealisticConfig(
		makeSignals({ skills }),
		"pinnacle-boss",
		EMPTY_BUILD,
	);
const rowOf = (res: { rows: Array<{ key: string }> }, key: string) =>
	res.rows.find((r) => r.key === key) as
		| { key: string; status: string; source: string }
		| undefined;

describe("ailment uptime rules (R-09d)", () => {
	test("[R-09] high uptime enables Shock with an uptime source", async () => {
		// 1 - (1 - 0.30)^(2 * 8) = 0.9967
		const res = await evalSkills([
			skill("Falling Thunder", { hitRate: 2, chance: { Shock: 30 } }),
		]);
		expect(res.values.conditionEnemyShocked).toBe(true);
		const r = rowOf(res, "conditionEnemyShocked");
		expect(r?.status).toBe("enabled");
		expect(r?.source).toMatch(/Shock uptime 100 % from Falling Thunder/);
	});

	test("[R-09] a stray low chance leaves Shock unset with a review row", async () => {
		// Fubgun pair: 0.25 % per hit, 2.5 hits/s, 9.92 s -> 1 - 0.9975^24.8 = 0.06
		const res = await evalSkills([
			skill("Ice Shot", {
				hitRate: 2.5,
				chance: { Shock: 0.25 },
				duration: { Shock: 9.92 },
			}),
		]);
		expect("conditionEnemyShocked" in res.values).toBe(false);
		expect(rowOf(res, "conditionEnemyShocked")?.status).toBe("review");
	});

	test("[R-09] the best skill decides; hitChance scales the chance", async () => {
		const res = await evalSkills([
			skill("Weak", { hitRate: 1, chance: { Ignite: 1 } }),
			skill("Strong", { hitRate: 3, hitChance: 50, chance: { Ignite: 40 } }),
		]);
		// Strong: 1 - (1 - 0.5*0.4)^(3*4) = 0.931
		expect(res.values.conditionEnemyIgnited).toBe(true);
		expect(rowOf(res, "conditionEnemyIgnited")?.source).toMatch(/from Strong/);
	});

	test("[R-09] just under 0.5 is review, not enabled (F2 ignite 46 %)", async () => {
		// 1 - (1 - 0.0375)^(4 * 4) = 0.457
		const res = await evalSkills([
			skill("Falling Thunder", { hitRate: 4, chance: { Ignite: 3.75 } }),
		]);
		expect("conditionEnemyIgnited" in res.values).toBe(false);
		expect(rowOf(res, "conditionEnemyIgnited")?.status).toBe("review");
	});

	test("[R-09] Chill from PoB's chill chance; ChillingArea still enables", async () => {
		const hit = await evalSkills([
			skill("Frostbolt", {
				hitRate: 1.2,
				chance: { Chill: 100 },
				skillTypes: ["Spell", "Damage"],
			}),
		]);
		expect(hit.values.conditionEnemyChilled).toBe(true);
		const area = await evalSkills([
			skill("Frost Wall", { skillTypes: ["ChillingArea"], hitRate: 0 }),
		]);
		expect(area.values.conditionEnemyChilled).toBe(true);
	});

	test("[R-09] Bleed and Poison use the same rule; zero chance gives no row", async () => {
		const res = await evalSkills([
			skill("Rake", { hitRate: 2, chance: { Bleed: 50, Poison: 0.5 } }),
		]);
		// Bleed: 1 - 0.5^(2*5) = 0.999; Poison: 1 - 0.995^(2*2) = 0.02
		expect(res.values.conditionEnemyBleeding).toBe(true);
		expect("conditionEnemyPoisoned" in res.values).toBe(false);
		expect(rowOf(res, "conditionEnemyPoisoned")?.status).toBe("review");
		expect(rowOf(res, "conditionEnemyShocked")).toBeUndefined();
	});
});
