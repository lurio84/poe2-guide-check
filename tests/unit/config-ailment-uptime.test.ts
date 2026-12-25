import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type {
	ConfigSignalFlags,
	ConfigSignalMaxima,
	ConfigSignalSkill,
	ConfigSignals,
} from "../../src/config/signals.ts";

// R-09d (spec/R-09.md): ailment conditions from uptime. Target tests written by Claude; the new
// signal fields do not exist yet, so skills are built untyped.
type Ail = "Shock" | "Ignite" | "Chill" | "Bleed" | "Poison";
const skill = (
	name: string,
	o: {
		hitChance?: number;
		hitRate?: number;
		chance?: Partial<Record<Ail, number>>;
		duration?: Partial<Record<Ail, number>>;
		skillTypes?: string[];
		/** R-09x: its Poison chance with the enemy already Poisoned. */
		whenPoisoned?: number;
	},
) =>
	({
		...(o.whenPoisoned === undefined
			? {}
			: { poisonChanceWhenPoisoned: o.whenPoisoned }),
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

// R-09x (spec/R-09.md): the box "Is the enemy Poisoned?" switches off "against Enemies that are not Poisoned".
describe("[R-09x] a box that would switch off the build's own poison stays off", () => {
	const KEY = "conditionEnemyPoisoned";
	const poisons = (
		name: string,
		chance: number,
		whenPoisoned: number,
		hitRate = 5,
	) => skill(name, { hitRate, chance: { Poison: chance }, whenPoisoned });

	test("[R-09x] poison only on enemies that are not Poisoned: left off, and the row says why", async () => {
		const res = await evalSkills([poisons("Thrashing Vines", 50, 0)]);
		expect(KEY in res.values).toBe(false);
		expect(rowOf(res, KEY)).toEqual({
			key: KEY,
			class: 3,
			status: "review",
			source:
				"Poison uptime 100 % from Thrashing Vines, but left off: ticking it lowers this build's own poison uptime to 0 %",
		});
	});

	test("[R-09x] a poison that stays, in part or whole, keeps the box on", async () => {
		// 1 - (1 - 0.20)^(5 * 2) = 0.893
		const part = await evalSkills([poisons("Rake", 70, 20)]);
		expect(part.values[KEY]).toBe(true);
		expect(rowOf(part, KEY)?.source).toBe("Poison uptime 89 % from Rake");
		const whole = await evalSkills([poisons("Poisonburst Arrow", 100, 100)]);
		expect(whole.values[KEY]).toBe(true);
		expect(rowOf(whole, KEY)?.source).toBe(
			"Poison uptime 100 % from Poisonburst Arrow",
		);
	});

	test("[R-09x] what is left under 50 % does not keep the enemy Poisoned: left off", async () => {
		// 1 - (1 - 0.05)^(5 * 2) = 0.401
		const res = await evalSkills([poisons("Rake", 55, 5)]);
		expect(KEY in res.values).toBe(false);
		expect(rowOf(res, KEY)?.source).toBe(
			"Poison uptime 100 % from Rake, but left off: ticking it lowers this build's own poison uptime to 40 %",
		);
	});

	test("[R-09x] another skill keeps the enemy Poisoned by itself: on, and the row names that skill", async () => {
		const res = await evalSkills([
			poisons("Thrashing Vines", 50, 0),
			poisons("Decompose", 100, 100, 1),
		]);
		expect(res.values[KEY]).toBe(true);
		expect(rowOf(res, KEY)?.source).toBe("Poison uptime 100 % from Decompose");
	});

	test("[R-09x] a low uptime stays a plain review row; without the second reading nothing changes", async () => {
		const low = await evalSkills([poisons("Rake", 0.5, 0)]);
		expect(rowOf(low, KEY)?.source).toBe("Poison uptime 5 % from Rake");
		const old = await evalSkills([
			skill("Rake", { hitRate: 5, chance: { Poison: 50 } }),
		]);
		expect(old.values[KEY]).toBe(true);
	});
});
