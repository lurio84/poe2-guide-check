import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type {
	ConfigSignalFlags,
	ConfigSignalMaxima,
	ConfigSignalSkill,
	ConfigSignals,
} from "../../src/config/signals.ts";

// R-09m (spec/R-09.md): ailment uptime and preset-gated ailment rules count only the player's own
// hits. Raise Shield (PoB2 ShieldBlockPlayer, Data/Skills/other.lua:13689) is typed Attack/Hit
// but only hits after a block; PoB still gives it a hitRate (2.56/s on a real 1.0 Titan pair,
// probe 2026-12-14), which enabled "Ignite uptime 100 % from Raise Shield". Helpers copied from
// tests/unit/config-ailment-uptime.test.ts to keep this file standalone.
type Ail = "Shock" | "Ignite" | "Chill" | "Bleed" | "Poison" | "Freeze";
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

const RAISE_SHIELD_TYPES = [
	"ActiveBlock",
	"Area",
	"Attack",
	"Channel",
	"Damage",
	"Hit",
	"ShieldSkill",
	"UsableWhileMoving",
];
const raiseShield = (chance: Partial<Record<Ail, number>>) =>
	skill("Raise Shield", {
		hitRate: 2.5636,
		chance,
		skillTypes: RAISE_SHIELD_TYPES,
	});
const sources = (res: { rows: Array<{ key: string }> }) =>
	(res.rows as Array<{ key: string; source?: string }>).map(
		(r) => r.source ?? "",
	);

describe("ailment sources are the player's own hits (R-09m)", () => {
	test("[R-09m] Raise Shield alone is no Ignite, Shock or Freeze source", async () => {
		const res = await evalSkills([
			raiseShield({ Ignite: 40.35, Shock: 0.2, Freeze: 0.007 }),
		]);
		expect(res.values.conditionEnemyIgnited).not.toBe(true);
		expect(res.values.conditionEnemyShocked).not.toBe(true);
		for (const s of sources(res)) expect(s).not.toMatch(/Raise Shield/);
	});

	test("[R-09m] with a real hit skill beside it, the hit skill is the source", async () => {
		// 1 - (1 - 0.30)^(1 * 4) = 0.7599 for Shield Wall; Raise Shield would read higher.
		const res = await evalSkills([
			raiseShield({ Ignite: 40.35 }),
			skill("Shield Wall", { hitRate: 1, chance: { Ignite: 30 } }),
		]);
		const r = rowOf(res, "conditionEnemyIgnited");
		expect(r?.source).toMatch(/from Shield Wall/);
		for (const s of sources(res)) expect(s).not.toMatch(/Raise Shield/);
	});

	test("[R-09m] a herald or buff skill with an ailment chance is not a hit source", async () => {
		const res = await evalSkills([
			skill("Herald of Thunder", {
				hitRate: 3,
				chance: { Shock: 50 },
				skillTypes: ["Buff", "Herald", "Damage", "Lightning"],
			}),
		]);
		expect(res.values.conditionEnemyShocked).not.toBe(true);
		for (const s of sources(res)) expect(s).not.toMatch(/Herald of Thunder/);
	});

	test("[R-09m] a Projectile-only skill without Attack or Damage is a Shock source", async () => {
		const res = await evalSkills([
			skill("Spark", {
				hitRate: 2,
				chance: { Shock: 50 },
				skillTypes: ["Projectile", "Lightning"],
			}),
		]);
		expect(res.values.conditionEnemyShocked).toBe(true);
		expect(rowOf(res, "conditionEnemyShocked")?.source).toMatch(/from Spark/);
	});

	test("[R-09m] Raise Shield with Freeze does not enable Combat Frenzy", async () => {
		const res = await evalSkills([
			skill("Combat Frenzy", { skillTypes: ["Buff"] }),
			raiseShield({ Freeze: 35 }),
		]);
		expect(res.values.useFrenzyCharges).not.toBe(true);
		expect(rowOf(res, "useFrenzyCharges")).toBeUndefined();
	});

	test("[R-09m] Raise Shield with Shock does not feed Siphoning Strike", async () => {
		const res = await evalSkills([
			skill("Siphoning Strike", { skillTypes: ["Attack", "Damage"] }),
			raiseShield({ Shock: 50 }),
		]);
		expect(res.values.usePowerCharges).not.toBe(true);
		expect(rowOf(res, "usePowerCharges")).toBeUndefined();
	});
});
