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
describe("[R-09x] the box stays off when it would take poison from the main skill", () => {
	const KEY = "conditionEnemyPoisoned";
	const MAIN = "Thrashing Vines";
	const poisons = (
		name: string,
		chance: number,
		whenPoisoned: number,
		hitRate = 5,
		duration = 2,
	) =>
		skill(name, {
			hitRate,
			chance: { Poison: chance },
			whenPoisoned,
			duration: { Poison: duration },
		});
	const evalMain = (skills: ConfigSignalSkill[], main = MAIN) =>
		evaluateRealisticConfig(
			makeSignals({ skills, mainSkill: { name: main, skillTypes: [] } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
	const LEFT_OFF =
		"Poison uptime 100 % from Thrashing Vines, but left off: ticking it lowers this build's own poison";

	test("[R-09x] poison only on enemies that are not Poisoned: left off, and the row says why", () => {
		const res = evalMain([poisons(MAIN, 50, 0)]);
		expect(KEY in res.values).toBe(false);
		expect(rowOf(res, KEY)).toEqual({
			key: KEY,
			class: 3,
			status: "review",
			source: `${LEFT_OFF} uptime to 0 %`,
		});
	});

	// F4's guide with a ring of 3, 5, 10, 20 and 60 % chance to Poison (24 % increased): the chances, hits per second and
	// duration are PoB's. With the ring's poison alone Living Bolt keeps the enemy Poisoned; Thrashing Vines loses some.
	test.each([
		[3, 53, 3, "uptime to 29 %"],
		[5, 56, 6, "uptime to 51 %"],
		[10, 62, 12, "uptime to 77 %"],
		[20, 75, 25, "uptime to 96 %"],
		[60, 100, 76, "chance to 76 %"],
	])(
		"[R-09x] First Sting and a ring of %d percent: left off, though another skill would keep it up",
		(_ring, chance, ticked, left) => {
			const res = evalMain([
				poisons("Living Bolt (Spell)", chance, ticked, 7.14, 4.76),
				poisons(MAIN, chance, ticked, 2.4, 4.76),
			]);
			expect(KEY in res.values).toBe(false);
			expect(rowOf(res, KEY)?.source).toBe(`${LEFT_OFF} ${left}`);
		},
	);

	test("[R-09x] the main skill keeps its whole chance: on", () => {
		const res = evalMain([poisons(MAIN, 100, 100)]);
		expect(res.values[KEY]).toBe(true);
		expect(rowOf(res, KEY)?.source).toBe(
			"Poison uptime 100 % from Thrashing Vines",
		);
	});

	test("[R-09x] the main skill does not poison: on while another skill keeps the enemy Poisoned with the box ticked", () => {
		const kept = evalMain(
			[poisons(MAIN, 50, 0), poisons("Decompose", 100, 100, 1)],
			"Spark",
		);
		expect(kept.values[KEY]).toBe(true);
		expect(rowOf(kept, KEY)?.source).toBe("Poison uptime 100 % from Decompose");
		// 1 - (1 - 0.20)^(5 * 2) = 0.893; 1 - (1 - 0.05)^(5 * 2) = 0.401
		const part = evalMain([poisons("Rake", 70, 20)], "Spark");
		expect(part.values[KEY]).toBe(true);
		expect(rowOf(part, KEY)?.source).toBe("Poison uptime 89 % from Rake");
		const lost = evalMain([poisons("Rake", 55, 5)], "Spark");
		expect(KEY in lost.values).toBe(false);
		expect(rowOf(lost, KEY)?.source).toBe(
			"Poison uptime 100 % from Rake, but left off: ticking it lowers this build's own poison uptime to 40 %",
		);
	});

	test("[R-09x] a low uptime stays a plain review row; without the second reading nothing changes", () => {
		const low = evalMain([poisons(MAIN, 0.5, 0)]);
		expect(rowOf(low, KEY)?.source).toBe(
			"Poison uptime 5 % from Thrashing Vines",
		);
		const old = evalMain([skill(MAIN, { hitRate: 5, chance: { Poison: 50 } })]);
		expect(old.values[KEY]).toBe(true);
	});
});
