import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig, RULES } from "../../src/config/evaluate.ts";
import type { PresetName } from "../../src/config/presets.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type {
	ConfigSignalAilments,
	ConfigSignalFlags,
	ConfigSignalMaxima,
	ConfigSignalSkill,
	ConfigSignals,
} from "../../src/config/signals.ts";

// R-09b1 pure rule evaluator tests (spec/R-09.md, spec/R-09-rules.md + Decisions 1-6).
// Every PoB var name is verified in runtime/pob2/src/Modules/ConfigOptions.lua and
// runtime/pob2/src/Data/QuestRewards.lua.

const ZERO_AILMENTS: ConfigSignalAilments = {
	Bleed: 0,
	Poison: 0,
	Ignite: 0,
	Shock: 0,
	Chill: 0,
	Freeze: 0,
	Electrocute: 0,
	Pin: 0,
};

const EMPTY_BUILD = {
	input: {} as Record<string, string | number | boolean>,
	customMods: [] as string[],
};

// Fixed campaign quest rewards (useConfig = true, Stat present; ConfigOptions.lua:72-85).
const FIXED_QUEST_VARS = [
	"questAct 1ClearfellBeira", // Data/QuestRewards.lua:2-10
	"questAct 1FreythornKing In The Mists", // Data/QuestRewards.lua:21-29
	"questAct 1Ogham ManorCandlemass", // Data/QuestRewards.lua:40-48
	"questAct 2Spires of DesharSisters of Garukhan Shrine", // Data/QuestRewards.lua:81-89
	"questAct 3Azak BogIgnagduk", // Data/QuestRewards.lua:100-108
	"questAct 3Jiquani's MachinariumBlackjaw", // Data/QuestRewards.lua:122-130
	"questAct 4Eye of HinekoraSilent Hall", // Data/QuestRewards.lua:151-159
	"questInterlude 2Khari CrossingMolten Shrine", // Data/QuestRewards.lua:250-258
	"questInterlude 3Kriar VillageLythara", // Data/QuestRewards.lua:276-284
] as const;

// Branching campaign quest choices (useConfig = true, Options present; ConfigOptions.lua:72,86-105).
const BRANCHING_QUEST_VARS = [
	"questAct 2Valley of the TitansMedallion", // Data/QuestRewards.lua:59-70
	"questAct 3Venom CryptsVenom Draught", // Data/QuestRewards.lua:109-121
	"questAct 4Eye of HinekoraTribal Medicine", // Data/QuestRewards.lua:160-171
	"questAct 4Halls Of The DeadTawhoa's Test", // Data/QuestRewards.lua:172-183
	"questAct 4Halls Of The DeadTasalio's Test", // Data/QuestRewards.lua:184-195
	"questAct 4Halls Of The DeadNgamahu's Test", // Data/QuestRewards.lua:196-207
	"questAct 4Abandoned PrisonGoddess of Justice", // Data/QuestRewards.lua:218-229
	"questInterlude 2QimahSeven Pillars", // Data/QuestRewards.lua:259-275
] as const;

function makeSkill(
	name: string,
	opts: {
		group?: number;
		weaponSet?: number;
		skillTypes?: string[];
		supports?: string[];
		ailments?: Partial<ConfigSignalAilments>;
		ailmentDurations?: Partial<ConfigSignalSkill["ailmentDurations"]>;
		chances?: Partial<ConfigSignalSkill["chances"]>;
		critChance?: number;
		speed?: number;
		hitChance?: number;
		hitRate?: number;
	} = {},
): ConfigSignalSkill {
	return {
		name,
		group: opts.group ?? 1,
		weaponSet: opts.weaponSet ?? 1,
		skillTypes: opts.skillTypes ?? [],
		supports: opts.supports ?? [],
		ailments: { ...ZERO_AILMENTS, ...opts.ailments },
		ailmentDurations: {
			Shock: 8,
			Ignite: 4,
			Chill: 8,
			Bleed: 5,
			Poison: 2,
			...opts.ailmentDurations,
		},
		chances: {
			Blind: 0,
			Daze: 0,
			Impale: 0,
			FireExposure: 0,
			ColdExposure: 0,
			LightningExposure: 0,
			...opts.chances,
		},
		critChance: opts.critChance ?? 0,
		speed: opts.speed ?? 0,
		hitChance: opts.hitChance ?? 100,
		hitRate: opts.hitRate ?? opts.speed ?? 0,
		comboStacksMax: 0,
	};
}

function makeNotable(name: string, weaponSet = 0) {
	return { name, weaponSet };
}

function makeUnique(name: string, slot = "Body Armour", weaponSet = 0) {
	return { name, slot, weaponSet };
}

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
			Life: 0,
			MaximumValour: 0,
			...overrides.maxima,
		},
		skills: overrides.skills ?? [],
	};
}

function byteCompare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

describe("realistic config rule evaluator (R-09b1)", () => {
	// R-09e decision 7 (2026-12-08): DisableEHPGainOnBlock joins the base values.
	test("[R-09e] neutral signals emit only PRESETS[preset] + fixed quests true, and no rows", () => {
		const expectedQuests = Object.fromEntries(
			FIXED_QUEST_VARS.map((k) => [k, true]),
		);
		for (const preset of ["pinnacle-boss", "mapping"] as const) {
			const res = evaluateRealisticConfig(makeSignals(), preset, EMPTY_BUILD);
			expect(res.values).toEqual({
				...PRESETS[preset],
				DisableEHPGainOnBlock: true,
				...expectedQuests,
			});
			// assumed: preset keys and fixed quests populate values without class-1/3 rows.
			expect(res.rows).toEqual([]);
		}
	});

	// Rage: runtime/pob2/src/Modules/ConfigOptions.lua:980 (multiplierRage)
	test("[R-09] multiplierRage gates strictly on flags.CanGainRage and sets maxima.MaximumRage", () => {
		const noFlag = evaluateRealisticConfig(
			makeSignals({
				flags: { CanGainRage: false },
				maxima: { MaximumRage: 30 },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("multiplierRage" in noFlag.values).toBe(false);
		expect(noFlag.rows.find((r) => r.key === "multiplierRage")).toBeUndefined();

		const withFlag = evaluateRealisticConfig(
			makeSignals({
				flags: { CanGainRage: true },
				maxima: { MaximumRage: 63 },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(withFlag.values.multiplierRage).toBe(63);
		const row = withFlag.rows.find((r) => r.key === "multiplierRage");
		expect(row).toEqual({
			key: "multiplierRage",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming the rage flag/source.
			source: expect.stringMatching(/rage|CanGainRage/i),
		});
	});

	// Combo: runtime/pob2/src/Modules/ConfigOptions.lua:985 (multiplierCombo)
	test("[R-09] multiplierCombo sets ComboStacksMax only when mainSkill has ComboStacking", () => {
		const enabled = evaluateRealisticConfig(
			makeSignals({
				mainSkill: {
					name: "Falling Thunder",
					skillTypes: ["ComboStacking", "ConsumesCharges"],
				},
				maxima: { ComboStacksMax: 10 },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.multiplierCombo).toBe(10);
		expect(enabled.rows.find((r) => r.key === "multiplierCombo")).toEqual({
			key: "multiplierCombo",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Falling Thunder"),
		});

		const withoutType = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Frostbolt", skillTypes: ["Spell"] },
				maxima: { ComboStacksMax: 10 },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("multiplierCombo" in withoutType.values).toBe(false);

		const zeroStacks = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Falling Thunder", skillTypes: ["ComboStacking"] },
				maxima: { ComboStacksMax: 0 },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("multiplierCombo" in zeroStacks.values).toBe(false);
	});

	// Wither: runtime/pob2/src/Modules/ConfigOptions.lua:1740 (multiplierWitheredStackCount)
	test("[R-09] multiplierWitheredStackCount sets 10 stacks when flags.CanWither is true and a Wither skill is used", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				flags: { CanWither: true },
				skills: [makeSkill("Wither")],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.multiplierWitheredStackCount).toBe(10);
		expect(
			res.rows.find((r) => r.key === "multiplierWitheredStackCount"),
		).toEqual({
			key: "multiplierWitheredStackCount",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Wither/CanWither.
			source: expect.stringMatching(/wither|CanWither/i),
		});
	});

	// Critical Weakness: runtime/pob2/src/Modules/ConfigOptions.lua:1908 (conditionEnemyCriticalWeakness)
	// enemyCriticalWeaknessStacks defaults via placeholder 20 at ConfigOptions.lua:1911 (Decision 3)
	test("[R-09e] conditionEnemyCriticalWeakness from an unlisted ApplyCriticalWeakness source is review (R-09e 6d)", () => {
		const res = evaluateRealisticConfig(
			makeSignals({ flags: { ApplyCriticalWeakness: true } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyCriticalWeakness" in res.values).toBe(false);
		expect("enemyCriticalWeaknessStacks" in res.values).toBe(false);
		expect(
			res.rows.find((r) => r.key === "conditionEnemyCriticalWeakness")?.status,
		).toBe("review");
	});

	// Tailwind: runtime/pob2/src/Modules/ConfigOptions.lua:952 (multiplierTailwind)
	test("[R-09e] multiplierTailwind is review, not set, when flags.CanHaveTailwind is true (R-09e 6c: lost when hit)", () => {
		const res = evaluateRealisticConfig(
			makeSignals({ flags: { CanHaveTailwind: true } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("multiplierTailwind" in res.values).toBe(false);
		expect(res.rows.find((r) => r.key === "multiplierTailwind")?.status).toBe(
			"review",
		);
	});

	// Enemy Shocked: runtime/pob2/src/Modules/ConfigOptions.lua:1852 (conditionEnemyShocked)
	test("[R-09] conditionEnemyShocked enables on any skill with Shock > 0", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Arc", {
						skillTypes: ["Spell", "Damage"],
						ailments: { Shock: 18 },
						hitRate: 1,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.conditionEnemyShocked).toBe(true);
		expect("conditionShockEffect" in res.values).toBe(false);
		expect(res.rows.find((r) => r.key === "conditionEnemyShocked")).toEqual({
			key: "conditionEnemyShocked",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Arc"),
		});
	});

	// Enemy Ignited: runtime/pob2/src/Modules/ConfigOptions.lua:1788 (conditionEnemyIgnited)
	test("[R-09] conditionEnemyIgnited enables on any skill with Ignite > 0", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Fireball", {
						skillTypes: ["Spell", "Damage"],
						ailments: { Ignite: 42 },
						hitRate: 1,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.conditionEnemyIgnited).toBe(true);
		expect(res.rows.find((r) => r.key === "conditionEnemyIgnited")).toEqual({
			key: "conditionEnemyIgnited",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Fireball"),
		});
	});

	// Enemy Chilled: runtime/pob2/src/Modules/ConfigOptions.lua:1808 (conditionEnemyChilled)
	// Non-hit chill types verified at runtime/pob2/src/Modules/CalcOffence.lua:5685 and Data/Global.lua:402-403
	test("[R-09] conditionEnemyChilled enables on ChillingArea or NonHitChill skillTypes", () => {
		for (const chillType of ["ChillingArea", "NonHitChill"]) {
			const res = evaluateRealisticConfig(
				makeSignals({
					skills: [makeSkill("Frost Bomb", { skillTypes: [chillType] })],
				}),
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect(res.values.conditionEnemyChilled).toBe(true);
			expect("conditionEnemyChilledEffect" in res.values).toBe(false);
			expect(res.rows.find((r) => r.key === "conditionEnemyChilled")).toEqual({
				key: "conditionEnemyChilled",
				class: 1,
				status: "enabled",
				source: expect.stringContaining("Frost Bomb"),
			});
		}
	});

	// Enemy Bleeding: runtime/pob2/src/Modules/ConfigOptions.lua:1713 (conditionEnemyBleeding)
	test("[R-09] conditionEnemyBleeding enables on any skill with Bleed > 0", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Bow Shot", {
						skillTypes: ["Attack", "Damage"],
						ailments: { Bleed: 15 },
						hitRate: 1,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.conditionEnemyBleeding).toBe(true);
		expect(res.rows.find((r) => r.key === "conditionEnemyBleeding")).toEqual({
			key: "conditionEnemyBleeding",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Bow Shot"),
		});
	});

	// Enemy Poisoned: runtime/pob2/src/Modules/ConfigOptions.lua:1728 (conditionEnemyPoisoned)
	test("[R-09] conditionEnemyPoisoned enables on any skill with Poison > 0", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Poisonburst Arrow", {
						skillTypes: ["Attack", "Damage"],
						ailments: { Poison: 50 },
						hitRate: 1,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.conditionEnemyPoisoned).toBe(true);
		expect(res.rows.find((r) => r.key === "conditionEnemyPoisoned")).toEqual({
			key: "conditionEnemyPoisoned",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Poisonburst Arrow"),
		});
	});

	// Frozen / Electrocuted / Pinned (Decision 5):
	// runtime/pob2/src/Modules/ConfigOptions.lua:1829 (conditionEnemyFrozen)
	// runtime/pob2/src/Modules/ConfigOptions.lua:1862 (conditionEnemyElectrocuted)
	// runtime/pob2/src/Modules/ConfigOptions.lua:1764 (conditionEnemyPinned)
	test("[R-09] Frozen, Electrocuted, and Pinned are class 1 enabled on mapping and class 3 review on pinnacle-boss", () => {
		const cases = [
			{
				key: "conditionEnemyFrozen",
				skill: makeSkill("Falling Thunder", {
					skillTypes: ["Attack", "Damage"],
					ailments: { Freeze: 35 },
				}),
			},
			{
				key: "conditionEnemyElectrocuted",
				skill: makeSkill("Electrocuting Arrow", {
					skillTypes: ["Attack", "Damage"],
					ailments: { Electrocute: 28 },
				}),
			},
			{
				key: "conditionEnemyPinned",
				skill: makeSkill("Bone Cage", {
					skillTypes: ["Spell", "Damage"],
					ailments: { Pin: 45 },
				}),
			},
		] as const;

		for (const c of cases) {
			const signals = makeSignals({ skills: [c.skill] });

			const map = evaluateRealisticConfig(signals, "mapping", EMPTY_BUILD);
			expect(map.values[c.key]).toBe(true);
			expect(map.rows.find((r) => r.key === c.key)).toEqual({
				key: c.key,
				class: 1,
				status: "enabled",
				source: expect.stringContaining(c.skill.name),
			});

			const boss = evaluateRealisticConfig(
				signals,
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect(c.key in boss.values).toBe(false);
			expect(boss.rows.find((r) => r.key === c.key)).toEqual({
				key: c.key,
				class: 3,
				status: "review",
				source: expect.stringContaining(c.skill.name),
			});
		}
	});

	// Quests (Decision 6): runtime/pob2/src/Modules/ConfigOptions.lua:56-108,
	// runtime/pob2/src/Data/QuestRewards.lua:1-305
	test("[R-09] quests force all 9 fixed rewards true, copy branching choices from build.input, and ignore non-quest inputs", () => {
		const input: Record<string, string | number | boolean> = {
			// Fixed quest explicitly false in build.input must still become true
			"questAct 1ClearfellBeira": false,
			// Branching quests copied verbatim from build.input
			"questAct 2Valley of the TitansMedallion":
				"30% increased Charm Effect Duration\n\t+1 Charm Slot",
			"questAct 3Venom CryptsVenom Draught":
				"25% increased Mana Regeneration Rate",
			"questInterlude 2QimahSeven Pillars": "+5% to all Elemental Resistances",
			// Non-quest build inputs must NOT leak into realistic values (non-circularity)
			usePowerCharges: true,
			conditionStationary: true,
			overridePowerCharges: 9,
		};

		const res = evaluateRealisticConfig(makeSignals(), "pinnacle-boss", {
			input,
			customMods: [],
		});

		for (const key of FIXED_QUEST_VARS) {
			expect(res.values[key]).toBe(true);
		}
		expect(res.values["questAct 2Valley of the TitansMedallion"]).toBe(
			"30% increased Charm Effect Duration\n\t+1 Charm Slot",
		);
		expect(res.values["questAct 3Venom CryptsVenom Draught"]).toBe(
			"25% increased Mana Regeneration Rate",
		);
		expect(res.values["questInterlude 2QimahSeven Pillars"]).toBe(
			"+5% to all Elemental Resistances",
		);
		// Unset branching quests stay absent (PoB default "None")
		for (const key of BRANCHING_QUEST_VARS) {
			if (!(key in input)) {
				expect(key in res.values).toBe(false);
			}
		}
		expect("usePowerCharges" in res.values).toBe(false);
		expect("conditionStationary" in res.values).toBe(false);
		expect("overridePowerCharges" in res.values).toBe(false);
		// assumed: quest rewards do not emit class-3 review rows (Decision 6: normal config units).
		expect(res.rows).toEqual([]);
	});

	// Custom Modifiers: runtime/pob2/src/Modules/ConfigOptions.lua:2296, spec/R-09.md:5
	test("[R-09] every customMods line produces one class-3 review row and stays absent from values", () => {
		const lines = ["+30% to Fire Resistance", "20% more Attack Damage"];
		const res = evaluateRealisticConfig(makeSignals(), "pinnacle-boss", {
			input: { customMods: lines.join("\n") },
			customMods: lines,
		});

		expect("customMods" in res.values).toBe(false);
		const modRows = res.rows.filter((r) => r.key === "customMods");
		expect(modRows).toHaveLength(2);
		for (const [i, line] of lines.entries()) {
			expect(modRows[i]).toEqual({
				key: "customMods",
				class: 3,
				status: "review",
				// assumed: source preserves the custom mod line text.
				source: expect.stringContaining(line),
			});
		}
	});

	// Fault isolation via exported RULES array
	test("[R-09] a throwing rule in RULES records status not evaluated, omits its key, and leaves other rules intact", () => {
		const throwingKey = "conditionTestThrowingRule";
		RULES.push({
			key: throwingKey,
			class: 1,
			evaluate: () => {
				throw new Error("boom");
			},
		});
		try {
			const res = evaluateRealisticConfig(
				makeSignals({
					flags: { CanWither: true },
					skills: [makeSkill("Wither")],
				}),
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect(throwingKey in res.values).toBe(false);
			const badRow = res.rows.find((r) => r.key === throwingKey);
			expect(badRow).toEqual({
				key: throwingKey,
				class: 1,
				status: "not evaluated",
				source: expect.any(String),
			});
			expect(badRow?.source.length).toBeGreaterThan(0);

			// Other rules still ran normally
			expect(res.values.multiplierWitheredStackCount).toBe(10);
			expect(
				res.rows.find((r) => r.key === "multiplierWitheredStackCount")?.status,
			).toBe("enabled");
		} finally {
			RULES.pop();
		}
	});

	// Deterministic key and row order
	test("[R-09] values keys are byte-sorted and output order is deterministic across input permutations", () => {
		const arc = makeSkill("Arc", {
			skillTypes: ["Spell", "Damage"],
			ailments: { Shock: 20 },
		});
		const fireball = makeSkill("Fireball", {
			skillTypes: ["Spell", "Damage"],
			ailments: { Ignite: 30 },
		});
		const frost = makeSkill("Falling Thunder", {
			skillTypes: ["Attack", "Damage"],
			ailments: { Freeze: 40 },
		});

		const preset: PresetName = "pinnacle-boss";
		const a = evaluateRealisticConfig(
			makeSignals({
				flags: { CanWither: true, CanHaveTailwind: true },
				skills: [arc, fireball, frost],
			}),
			preset,
			{
				input: {
					"questInterlude 2QimahSeven Pillars": "3% increased Movement Speed",
					"questAct 3Venom CryptsVenom Draught": "25% increased Stun Threshold",
				},
				customMods: ["+10 to Strength", "+10 to Dexterity"],
			},
		);
		const b = evaluateRealisticConfig(
			makeSignals({
				flags: { CanHaveTailwind: true, CanWither: true },
				skills: [frost, fireball, arc],
			}),
			preset,
			{
				input: {
					"questAct 3Venom CryptsVenom Draught": "25% increased Stun Threshold",
					"questInterlude 2QimahSeven Pillars": "3% increased Movement Speed",
				},
				customMods: ["+10 to Strength", "+10 to Dexterity"],
			},
		);

		const keysA = Object.keys(a.values);
		// assumed: byte-order sort matching src/diff/config.ts.
		expect(keysA).toEqual([...keysA].sort(byteCompare));
		expect(Object.keys(b.values)).toEqual(keysA);
		const rowKeys = a.rows.map((r) => r.key);
		expect(rowKeys).toContain("conditionEnemyShocked");
		expect(rowKeys).toContain("conditionEnemyIgnited");
		expect(rowKeys).toContain("conditionEnemyFrozen");
		expect(a).toEqual(b);
	});
	// --- R-09b2b: wider-signal class-1 rules ---

	// Power Charges: runtime/pob2/src/Modules/ConfigOptions.lua:815 (usePowerCharges, type = "check");
	// overridePowerCharges at L818 left unset (Decision 2). Table: spec/R-09-rules.md:48, appendix L185,188.
	test("[R-09] usePowerCharges enables from support, unique, passive, or HaveMaximumPowerCharges flag and omits override", () => {
		const absent = evaluateRealisticConfig(
			makeSignals(),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("usePowerCharges" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "usePowerCharges"),
		).toBeUndefined();

		const cases = [
			{
				signals: makeSignals({
					skills: [
						makeSkill("Shattering Palm", {
							skillTypes: ["ComboStacking"],
							supports: ["Ailith's Chimes"],
						}),
					],
				}),
				source: /Ailith's Chimes/,
			},
			{
				signals: makeSignals({
					skills: [
						makeSkill("Shattering Palm", {
							skillTypes: ["ComboStacking"],
							supports: ["Ailith's Chimes", "Charge Profusion II"],
						}),
					],
				}),
				// assumed: Charge Profusion II (sup_dex.lua:947, random extra charge) matches poe.ninja "Charge Profusion support".
				source: /Charge Profusion/,
			},
			{
				signals: makeSignals({
					uniques: [makeUnique("Voll's Protector", "Body Armour")],
				}),
				source: /Voll's Protector/,
			},
			{
				signals: makeSignals({
					passives: { notables: [makeNotable("Thaumaturgic Generator")] },
				}),
				source: /Thaumaturgic Generator/,
			},
			{
				signals: makeSignals({
					flags: { HaveMaximumPowerCharges: true },
				}),
				// assumed: short phrase naming Power Charges / HaveMaximumPowerCharges flag.
				source: /power charge|HaveMaximumPowerCharges/i,
			},
		];

		for (const c of cases) {
			const res = evaluateRealisticConfig(
				c.signals,
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect(res.values.usePowerCharges).toBe(true);
			expect("overridePowerCharges" in res.values).toBe(false);
			expect(res.rows.find((r) => r.key === "usePowerCharges")).toEqual({
				key: "usePowerCharges",
				class: 1,
				status: "enabled",
				source: expect.stringMatching(c.source),
			});
		}
	});

	// Frenzy Charges: runtime/pob2/src/Modules/ConfigOptions.lua:821 (useFrenzyCharges, type = "check");
	// overrideFrenzyCharges at L824 left unset (Decision 2). Table: spec/R-09-rules.md:49, appendix L186,188.
	test("[R-09] useFrenzyCharges enables from skill, support, unique, passive, or HaveMaximumFrenzyCharges flag", () => {
		const absent = evaluateRealisticConfig(
			makeSignals(),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("useFrenzyCharges" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "useFrenzyCharges"),
		).toBeUndefined();

		const cases = [
			{
				signals: makeSignals({
					skills: [
						makeSkill("Combat Frenzy"),
						makeSkill("Falling Thunder", { ailments: { Freeze: 35 } }),
					],
				}),
				source: /Combat Frenzy/,
			},
			{
				signals: makeSignals({
					skills: [
						makeSkill("Shattering Palm", {
							skillTypes: ["ComboStacking"],
							supports: ["Ailith's Chimes", "Charge Profusion II"],
						}),
					],
				}),
				// assumed: Charge Profusion II generates random charges of any type (sup_dex.lua:947).
				source: /Charge Profusion/,
			},
			{
				signals: makeSignals({
					uniques: [makeUnique("Valako's Roar", "Charm 1")],
				}),
				source: /Valako's Roar/,
			},
			{
				signals: makeSignals({
					passives: { notables: [makeNotable("Thaumaturgic Generator")] },
				}),
				source: /Thaumaturgic Generator/,
			},
			{
				signals: makeSignals({
					flags: { HaveMaximumFrenzyCharges: true },
				}),
				// assumed: short phrase naming Frenzy Charges / HaveMaximumFrenzyCharges flag.
				source: /frenzy charge|HaveMaximumFrenzyCharges/i,
			},
		];

		for (const c of cases) {
			const res = evaluateRealisticConfig(
				c.signals,
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect(res.values.useFrenzyCharges).toBe(true);
			expect("overrideFrenzyCharges" in res.values).toBe(false);
			expect(res.rows.find((r) => r.key === "useFrenzyCharges")).toEqual({
				key: "useFrenzyCharges",
				class: 1,
				status: "enabled",
				source: expect.stringMatching(c.source),
			});
		}
	});

	// Endurance Charges: runtime/pob2/src/Modules/ConfigOptions.lua:827 (useEnduranceCharges, type = "check");
	// overrideEnduranceCharges at L830 left unset (Decision 2). Table: spec/R-09-rules.md:50, appendix L187,188.
	test("[R-09] useEnduranceCharges enables from skill, support, notable, or HaveMaximumEnduranceCharges flag", () => {
		const absent = evaluateRealisticConfig(
			makeSignals(),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("useEnduranceCharges" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "useEnduranceCharges"),
		).toBeUndefined();

		const cases = [
			{
				signals: makeSignals({
					skills: [makeSkill("Magma Barrier")],
				}),
				source: /Magma Barrier/,
			},
			{
				signals: makeSignals({
					skills: [
						makeSkill("Bow Shot", { supports: ["Perfected Endurance"] }),
					],
				}),
				source: /Perfected Endurance/,
			},
			{
				signals: makeSignals({
					skills: [
						makeSkill("Shattering Palm", {
							skillTypes: ["ComboStacking"],
							supports: ["Ailith's Chimes", "Charge Profusion II"],
						}),
					],
				}),
				// assumed: Charge Profusion II generates random charges of any type (sup_dex.lua:947).
				source: /Charge Profusion/,
			},
			{
				signals: makeSignals({
					passives: { notables: [makeNotable("Cranial Impact")] },
				}),
				source: /Cranial Impact/,
			},
			{
				signals: makeSignals({
					flags: { HaveMaximumEnduranceCharges: true },
				}),
				// assumed: short phrase naming Endurance Charges / HaveMaximumEnduranceCharges flag.
				source: /endurance charge|HaveMaximumEnduranceCharges/i,
			},
		];

		for (const c of cases) {
			const res = evaluateRealisticConfig(
				c.signals,
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect(res.values.useEnduranceCharges).toBe(true);
			expect("overrideEnduranceCharges" in res.values).toBe(false);
			expect(res.rows.find((r) => r.key === "useEnduranceCharges")).toEqual({
				key: "useEnduranceCharges",
				class: 1,
				status: "enabled",
				source: expect.stringMatching(c.source),
			});
		}
	});

	// Resonance & Conduit keystones: TreeData/0_5/tree.lua:68542,83242; ConfigOptions.lua:815,821,827;
	// Table: spec/R-09-rules.md:48-50, appendix L185-187.
	test("[R-09] Resonance rotates charge generators (Frenzy->Power->Endurance->Frenzy) and Conduit blocks all charges", () => {
		// Frenzy generator -> Power only
		const frenzyToPower = evaluateRealisticConfig(
			makeSignals({
				passives: { keystones: ["Resonance"] },
				skills: [
					makeSkill("Combat Frenzy"),
					makeSkill("Falling Thunder", { ailments: { Freeze: 35 } }),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(frenzyToPower.values.usePowerCharges).toBe(true);
		expect("useFrenzyCharges" in frenzyToPower.values).toBe(false);
		expect("useEnduranceCharges" in frenzyToPower.values).toBe(false);
		expect(frenzyToPower.rows.find((r) => r.key === "usePowerCharges")).toEqual(
			{
				key: "usePowerCharges",
				class: 1,
				status: "enabled",
				// assumed: source names the redirected generator and Resonance.
				source: expect.stringMatching(
					/Combat Frenzy.*Resonance|Resonance.*Combat Frenzy/,
				),
			},
		);

		// Endurance generator -> Frenzy only
		const enduranceToFrenzy = evaluateRealisticConfig(
			makeSignals({
				passives: { keystones: ["Resonance"] },
				skills: [makeSkill("Magma Barrier")],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enduranceToFrenzy.values.useFrenzyCharges).toBe(true);
		expect("useEnduranceCharges" in enduranceToFrenzy.values).toBe(false);
		expect("usePowerCharges" in enduranceToFrenzy.values).toBe(false);
		expect(
			enduranceToFrenzy.rows.find((r) => r.key === "useFrenzyCharges")?.source,
		).toEqual(expect.stringContaining("Magma Barrier"));

		// Power generator -> Endurance only
		const powerToEndurance = evaluateRealisticConfig(
			makeSignals({
				passives: { keystones: ["Resonance"] },
				uniques: [makeUnique("Voll's Protector", "Body Armour")],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(powerToEndurance.values.useEnduranceCharges).toBe(true);
		expect("usePowerCharges" in powerToEndurance.values).toBe(false);
		expect("useFrenzyCharges" in powerToEndurance.values).toBe(false);
		expect(
			powerToEndurance.rows.find((r) => r.key === "useEnduranceCharges")
				?.source,
		).toEqual(expect.stringContaining("Voll's Protector"));

		// Conduit suppresses all charge gains regardless of generators
		const conduit = evaluateRealisticConfig(
			makeSignals({
				passives: { keystones: ["Conduit"] },
				uniques: [makeUnique("Voll's Protector", "Body Armour")],
				skills: [
					makeSkill("Combat Frenzy"),
					makeSkill("Falling Thunder", { ailments: { Freeze: 35 } }),
					makeSkill("Magma Barrier"),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("usePowerCharges" in conduit.values).toBe(false);
		expect("useFrenzyCharges" in conduit.values).toBe(false);
		expect("useEnduranceCharges" in conduit.values).toBe(false);
	});

	// Armour Broken: runtime/pob2/src/Modules/ConfigOptions.lua:1687 (conditionEnemyArmourBroken, type = "check");
	// multiplierArmourBreak at L1692 left unset (Class 3). Table: spec/R-09-rules.md:70.
	test("[R-09] conditionEnemyArmourBroken enables on flags.CanArmourBreak and leaves multiplierArmourBreak unset", () => {
		const absent = evaluateRealisticConfig(
			makeSignals({ flags: { CanArmourBreak: false } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyArmourBroken" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "conditionEnemyArmourBroken"),
		).toBeUndefined();

		const enabled = evaluateRealisticConfig(
			makeSignals({
				flags: { CanArmourBreak: true },
				skills: [makeSkill("Armour Breaker")],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.conditionEnemyArmourBroken).toBe(true);
		expect("multiplierArmourBreak" in enabled.values).toBe(false);
		expect(
			enabled.rows.find((r) => r.key === "conditionEnemyArmourBroken"),
		).toEqual({
			key: "conditionEnemyArmourBroken",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Armour Break / CanArmourBreak.
			source: expect.stringMatching(/armour break|CanArmourBreak/i),
		});
	});

	// Elemental Exposures: runtime/pob2/src/Modules/ConfigOptions.lua:1884,1887,1890
	// (conditionEnemyFireExposure / ColdExposure / LightningExposure, type = "check"). Table: spec/R-09-rules.md:71.
	test("[R-09] elemental exposures enable independently from CanApplyFire/Cold/LightningExposure flags", () => {
		const absent = evaluateRealisticConfig(
			makeSignals(),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		for (const key of [
			"conditionEnemyFireExposure",
			"conditionEnemyColdExposure",
			"conditionEnemyLightningExposure",
		]) {
			expect(key in absent.values).toBe(false);
		}

		const cases = [
			{
				flag: "CanApplyFireExposure",
				key: "conditionEnemyFireExposure",
				pattern: /fire exposure|CanApplyFireExposure/i,
			},
			{
				flag: "CanApplyColdExposure",
				key: "conditionEnemyColdExposure",
				pattern: /cold exposure|CanApplyColdExposure/i,
			},
			{
				flag: "CanApplyLightningExposure",
				key: "conditionEnemyLightningExposure",
				pattern: /lightning exposure|CanApplyLightningExposure/i,
			},
		] as const;

		for (const c of cases) {
			const res = evaluateRealisticConfig(
				makeSignals({
					flags: { [c.flag]: true },
					// A hitting skill that applies this exposure (R-09i uptime rule).
					skills: [
						makeSkill("Frost Bomb", {
							skillTypes: ["Damage"],
							hitRate: 2,
							chances: {
								[c.flag.replace("CanApply", "")]: 100,
							} as Partial<ConfigSignalSkill["chances"]>,
						}),
					],
				}),
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect(res.values[c.key]).toBe(true);
			for (const other of cases) {
				if (other.key !== c.key) {
					expect(other.key in res.values).toBe(false);
				}
			}
			expect(res.rows.find((r) => r.key === c.key)).toEqual({
				key: c.key,
				class: 1,
				status: "enabled",
				// assumed: short phrase naming the element's exposure / flag.
				source: expect.stringMatching(c.pattern),
			});
		}
	});

	// Onslaught: runtime/pob2/src/Modules/ConfigOptions.lua:922 (buffOnslaught, type = "check").
	// Table: spec/R-09-rules.md:54; unique "The Fall of the Axe" at Data/Uniques/flask.lua:105-110.
	test("[R-09] buffOnslaught enables from flags.Onslaught or unique The Fall of the Axe", () => {
		const absent = evaluateRealisticConfig(
			makeSignals(),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("buffOnslaught" in absent.values).toBe(false);
		expect(absent.rows.find((r) => r.key === "buffOnslaught")).toBeUndefined();

		const fromFlag = evaluateRealisticConfig(
			makeSignals({ flags: { Onslaught: true } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fromFlag.values.buffOnslaught).toBe(true);
		expect(fromFlag.rows.find((r) => r.key === "buffOnslaught")).toEqual({
			key: "buffOnslaught",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Onslaught flag.
			source: expect.stringMatching(/onslaught/i),
		});

		const fromUnique = evaluateRealisticConfig(
			makeSignals({
				uniques: [makeUnique("The Fall of the Axe", "Charm 1")],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fromUnique.values.buffOnslaught).toBe(true);
		expect(fromUnique.rows.find((r) => r.key === "buffOnslaught")).toEqual({
			key: "buffOnslaught",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("The Fall of the Axe"),
		});
	});

	// Arcane Surge: runtime/pob2/src/Modules/ConfigOptions.lua:925 (buffArcaneSurge, type = "check").
	// Table: spec/R-09-rules.md:56, appendix L189; support at Data/Skills/sup_int.lua:594.
	test("[R-09] buffArcaneSurge enables from flags.ArcaneSurge or Arcane Surge support", () => {
		const absent = evaluateRealisticConfig(
			makeSignals(),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("buffArcaneSurge" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "buffArcaneSurge"),
		).toBeUndefined();

		const fromFlag = evaluateRealisticConfig(
			makeSignals({ flags: { ArcaneSurge: true } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fromFlag.values.buffArcaneSurge).toBe(true);
		expect(fromFlag.rows.find((r) => r.key === "buffArcaneSurge")).toEqual({
			key: "buffArcaneSurge",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Arcane Surge / ArcaneSurge flag.
			source: expect.stringMatching(/arcane surge|ArcaneSurge/i),
		});

		const fromSupport = evaluateRealisticConfig(
			makeSignals({
				skills: [makeSkill("Spark", { supports: ["Arcane Surge"] })],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fromSupport.values.buffArcaneSurge).toBe(true);
		expect(fromSupport.rows.find((r) => r.key === "buffArcaneSurge")).toEqual({
			key: "buffArcaneSurge",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Arcane Surge"),
		});
	});

	// Unholy Might: runtime/pob2/src/Modules/ConfigOptions.lua:934 (buffUnholyMight, type = "check").
	// Table: spec/R-09-rules.md:57; support Kurgal's Leash at Data/Skills/sup_int.lua:6205.
	test("[R-09] buffUnholyMight enables from flags.UnholyMight or Kurgal's Leash support", () => {
		const absent = evaluateRealisticConfig(
			makeSignals(),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("buffUnholyMight" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "buffUnholyMight"),
		).toBeUndefined();

		const fromFlag = evaluateRealisticConfig(
			makeSignals({ flags: { UnholyMight: true } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fromFlag.values.buffUnholyMight).toBe(true);
		expect(fromFlag.rows.find((r) => r.key === "buffUnholyMight")).toEqual({
			key: "buffUnholyMight",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Unholy Might / UnholyMight flag.
			source: expect.stringMatching(/unholy might|UnholyMight/i),
		});

		const fromSupport = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Skeletal Brute", {
						skillTypes: ["Minion"],
						supports: ["Kurgal's Leash"],
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fromSupport.values.buffUnholyMight).toBe(true);
		expect(fromSupport.rows.find((r) => r.key === "buffUnholyMight")).toEqual({
			key: "buffUnholyMight",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Kurgal's Leash"),
		});
	});

	// Enemy Blinded: runtime/pob2/src/Modules/ConfigOptions.lua:1758 (conditionEnemyBlinded, type = "check").
	// Table: spec/R-09-rules.md:74, appendix L190.
	test("[R-09] conditionEnemyBlinded enables when any skill has chances.Blind > 0", () => {
		const absent = evaluateRealisticConfig(
			makeSignals({
				skills: [makeSkill("Bow Shot", { chances: { Blind: 0 } })],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyBlinded" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "conditionEnemyBlinded"),
		).toBeUndefined();

		const enabled = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Bow Shot", {
						supports: ["Blind II"],
						chances: { Blind: 100 },
						skillTypes: ["Attack"],
						hitRate: 2,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.conditionEnemyBlinded).toBe(true);
		expect(enabled.rows.find((r) => r.key === "conditionEnemyBlinded")).toEqual(
			{
				key: "conditionEnemyBlinded",
				class: 1,
				status: "enabled",
				source: expect.stringContaining("Bow Shot"),
			},
		);
	});

	// Enemy Dazed: runtime/pob2/src/Modules/ConfigOptions.lua:1702 (conditionEnemyDazed, type = "check").
	// Table: spec/R-09-rules.md:78, appendix L190.
	test("[R-09] conditionEnemyDazed enables when any skill has chances.Daze > 0", () => {
		const absent = evaluateRealisticConfig(
			makeSignals({
				skills: [makeSkill("Shattering Palm", { chances: { Daze: 0 } })],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyDazed" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "conditionEnemyDazed"),
		).toBeUndefined();

		const enabled = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Shattering Palm", {
						chances: { Daze: 25 },
						skillTypes: ["Attack"],
						hitRate: 2,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.conditionEnemyDazed).toBe(true);
		expect(enabled.rows.find((r) => r.key === "conditionEnemyDazed")).toEqual({
			key: "conditionEnemyDazed",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Shattering Palm"),
		});
	});

	// Impale: runtime/pob2/src/Modules/ConfigOptions.lua:1580 (conditionImpaledRecently, type = "check");
	// multiplierImpalesOnEnemy at L1583 left unset (PoB auto-maxes). Table: spec/R-09-rules.md:81, appendix L190.
	test("[R-09] conditionImpaledRecently enables from chances.Impale > 0 or Impale support and leaves multiplierImpalesOnEnemy unset", () => {
		const absent = evaluateRealisticConfig(
			makeSignals({
				skills: [makeSkill("Bonestorm", { chances: { Impale: 0 } })],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionImpaledRecently" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "conditionImpaledRecently"),
		).toBeUndefined();

		const fromChance = evaluateRealisticConfig(
			makeSignals({
				skills: [makeSkill("Bonestorm", { chances: { Impale: 100 } })],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fromChance.values.conditionImpaledRecently).toBe(true);
		expect("multiplierImpalesOnEnemy" in fromChance.values).toBe(false);
		expect(
			fromChance.rows.find((r) => r.key === "conditionImpaledRecently"),
		).toEqual({
			key: "conditionImpaledRecently",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Bonestorm"),
		});

		const fromSupport = evaluateRealisticConfig(
			makeSignals({
				skills: [makeSkill("Bow Shot", { supports: ["Impale"] })],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fromSupport.values.conditionImpaledRecently).toBe(true);
		expect(
			fromSupport.rows.find((r) => r.key === "conditionImpaledRecently"),
		).toEqual({
			key: "conditionImpaledRecently",
			class: 1,
			status: "enabled",
			source: expect.stringMatching(/Impale|Bow Shot/),
		});
	});

	// Enemy Maimed: runtime/pob2/src/Modules/ConfigOptions.lua:1752 (conditionEnemyMaimed, type = "check").
	// Table: spec/R-09-rules.md:75; Maim support at Data/Skills/sup_dex.lua:2979.
	test("[R-09] conditionEnemyMaimed enables when any skill has Maim support", () => {
		const absent = evaluateRealisticConfig(
			makeSignals({ skills: [makeSkill("Bow Shot", { supports: [] })] }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyMaimed" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "conditionEnemyMaimed"),
		).toBeUndefined();

		const enabled = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Bow Shot", {
						supports: ["Maim"],
						skillTypes: ["Attack"],
						hitRate: 2,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.conditionEnemyMaimed).toBe(true);
		expect(enabled.rows.find((r) => r.key === "conditionEnemyMaimed")).toEqual({
			key: "conditionEnemyMaimed",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Maim"),
		});
	});

	// Low Life: runtime/pob2/src/Modules/ConfigOptions.lua:139 (conditionLowLife, type = "check").
	// Table: spec/R-09-rules.md:85 (do not enable for Pain Attunement alone).
	test("[R-09] conditionLowLife enables strictly on flags.LowLife and not from Pain Attunement alone", () => {
		const painOnly = evaluateRealisticConfig(
			makeSignals({
				passives: { keystones: ["Pain Attunement"] },
				flags: { LowLife: false },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionLowLife" in painOnly.values).toBe(false);
		expect(
			painOnly.rows.find((r) => r.key === "conditionLowLife"),
		).toBeUndefined();

		const enabled = evaluateRealisticConfig(
			makeSignals({ flags: { LowLife: true } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.conditionLowLife).toBe(true);
		expect(enabled.rows.find((r) => r.key === "conditionLowLife")).toEqual({
			key: "conditionLowLife",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Low Life / LowLife flag.
			source: expect.stringMatching(/low life|LowLife/i),
		});
	});

	// Full Life: runtime/pob2/src/Modules/ConfigOptions.lua:136 (conditionFullLife, type = "check").
	// Table: spec/R-09-rules.md:86.
	test("[R-09] conditionFullLife enables on flags.FullLife", () => {
		const absent = evaluateRealisticConfig(
			makeSignals({ flags: { FullLife: false } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionFullLife" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "conditionFullLife"),
		).toBeUndefined();

		const enabled = evaluateRealisticConfig(
			makeSignals({ flags: { FullLife: true } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.conditionFullLife).toBe(true);
		expect(enabled.rows.find((r) => r.key === "conditionFullLife")).toEqual({
			key: "conditionFullLife",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Full Life / FullLife flag.
			source: expect.stringMatching(/full life|FullLife/i),
		});
	});

	// Open Weakness: runtime/pob2/src/Modules/ConfigOptions.lua:1920 (conditionEnemyHasOpenWeakness, type = "check").
	// Table: spec/R-09-rules.md:110 (Predatory Instinct, TreeData/0_5/tree.lua:122318), Decision 5 (L201).
	test("[R-09] conditionEnemyHasOpenWeakness enables from notable Predatory Instinct on Rare/Unique target", () => {
		const absent = evaluateRealisticConfig(
			makeSignals(),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyHasOpenWeakness" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "conditionEnemyHasOpenWeakness"),
		).toBeUndefined();

		const boss = evaluateRealisticConfig(
			makeSignals({
				passives: { notables: [makeNotable("Predatory Instinct")] },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(boss.values.conditionEnemyHasOpenWeakness).toBe(true);
		expect(
			boss.rows.find((r) => r.key === "conditionEnemyHasOpenWeakness"),
		).toEqual({
			key: "conditionEnemyHasOpenWeakness",
			class: 1,
			status: "enabled",
			source: expect.stringContaining("Predatory Instinct"),
		});

		// Table L110 gates on enemyIsBoss ~= "None" (Predatory Instinct only reveals on Rare/Unique enemies).
		// assumed: Decision 5 keeps table L110's Rare/Unique target gate on mapping (enemyIsBoss = "None").
		const map = evaluateRealisticConfig(
			makeSignals({
				passives: { notables: [makeNotable("Predatory Instinct")] },
			}),
			"mapping",
			EMPTY_BUILD,
		);
		expect("conditionEnemyHasOpenWeakness" in map.values).toBe(false);
	});

	// Wind Dancer: runtime/pob2/src/Modules/ConfigOptions.lua:749 (windDancerStacks, type = "countAllowZero").
	// Table: spec/R-09-rules.md:106, appendix L193, Decision 3 (L199).
	test("[R-09] windDancerStacks sets maxima.WindDancerStacksLimit when > 0", () => {
		const absent = evaluateRealisticConfig(
			makeSignals({ maxima: { WindDancerStacksLimit: 0 } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("windDancerStacks" in absent.values).toBe(false);
		expect(
			absent.rows.find((r) => r.key === "windDancerStacks"),
		).toBeUndefined();

		const enabled = evaluateRealisticConfig(
			makeSignals({ maxima: { WindDancerStacksLimit: 3 } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.windDancerStacks).toBe(3);
		expect(enabled.rows.find((r) => r.key === "windDancerStacks")).toEqual({
			key: "windDancerStacks",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Wind Dancer.
			source: expect.stringMatching(/Wind Dancer/i),
		});
	});

	// Crit Recently: runtime/pob2/src/Modules/ConfigOptions.lua:1150 (conditionCritRecently, type = "check";
	// implies SkillCritRecently & CritInPast8Sec). Table: spec/R-09-rules.md:96, appendix L189.
	test("[R-09] conditionCritRecently enables when any damaging skill has (critChance/100)*speed*4 >= 1, independent of utility mainSkill, unless Resolute Technique", () => {
		// Below threshold: (20/100) * 1 * 4 = 0.8 < 1
		const below = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Bow Shot", {
						skillTypes: ["Attack", "Damage"],
						critChance: 20,
						speed: 1,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionCritRecently" in below.values).toBe(false);
		expect(
			below.rows.find((r) => r.key === "conditionCritRecently"),
		).toBeUndefined();

		// Utility mainSkill + damaging skill at (50/100) * 1 * 4 = 2 >= 1
		const enabled = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Sniper's Mark", skillTypes: ["Mark"] },
				skills: [
					makeSkill("Sniper's Mark", {
						skillTypes: ["Mark"],
						critChance: 0,
						speed: 1.5,
					}),
					makeSkill("Falling Thunder", {
						skillTypes: ["Attack", "Damage"],
						critChance: 50,
						speed: 1,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.conditionCritRecently).toBe(true);
		expect(enabled.rows.find((r) => r.key === "conditionCritRecently")).toEqual(
			{
				key: "conditionCritRecently",
				class: 1,
				status: "enabled",
				source: expect.stringContaining("Falling Thunder"),
			},
		);

		// Resolute Technique suppresses Crit Recently (poe.ninja L189 / table L96 NOT NeverCrit)
		const resolute = evaluateRealisticConfig(
			makeSignals({
				passives: { keystones: ["Resolute Technique"] },
				skills: [
					makeSkill("Falling Thunder", {
						skillTypes: ["Attack", "Damage"],
						critChance: 50,
						speed: 2,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionCritRecently" in resolute.values).toBe(false);
	});

	// Have Energy Shield: runtime/pob2/src/Modules/ConfigOptions.lua:154 (conditionHaveEnergyShield, type = "check").
	// Table: spec/R-09-rules.md:111 (and NOT Eldritch Battery, TreeData/0_5/tree.lua:125396).
	test("[R-09] conditionHaveEnergyShield enables when maxima.EnergyShield > 0 unless Eldritch Battery is allocated", () => {
		const zero = evaluateRealisticConfig(
			makeSignals({ maxima: { EnergyShield: 0 } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionHaveEnergyShield" in zero.values).toBe(false);
		expect(
			zero.rows.find((r) => r.key === "conditionHaveEnergyShield"),
		).toBeUndefined();

		const enabled = evaluateRealisticConfig(
			makeSignals({ maxima: { EnergyShield: 1200 } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(enabled.values.conditionHaveEnergyShield).toBe(true);
		expect(
			enabled.rows.find((r) => r.key === "conditionHaveEnergyShield"),
		).toEqual({
			key: "conditionHaveEnergyShield",
			class: 1,
			status: "enabled",
			// assumed: short phrase naming Energy Shield.
			source: expect.stringMatching(/energy shield/i),
		});

		const eldritch = evaluateRealisticConfig(
			makeSignals({
				passives: { keystones: ["Eldritch Battery"] },
				maxima: { EnergyShield: 1200 },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionHaveEnergyShield" in eldritch.values).toBe(false);
	});

	// Weapon-set swap entries (Claude decision 2026-12-02, narrowed by R-09f/R-09g 2026-12-09): set 1/2
	// notables and uniques count when a skill is used from that set.
	test("[R-09] weaponSet 1 and 2 notables, uniques, and skills count as real gameplay sources", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				passives: { notables: [makeNotable("Predatory Instinct", 2)] },
				uniques: [makeUnique("The Fall of the Axe", "Weapon 1 Swap", 2)],
				skills: [
					makeSkill("Shattering Palm", {
						weaponSet: 2,
						skillTypes: ["Attack", "ComboStacking"],
						supports: ["Ailith's Chimes", "Maim"],
						hitRate: 2,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.conditionEnemyHasOpenWeakness).toBe(true);
		expect(res.values.buffOnslaught).toBe(true);
		expect(res.values.usePowerCharges).toBe(true);
		expect(res.values.conditionEnemyMaimed).toBe(true);
	});

	test("[R-09] review fixes: Profane Ritual mapping-only, Enduring Impact no source", () => {
		const pr = makeSignals({
			maxima: { PowerChargesMax: 3 },
			skills: [makeSkill("Profane Ritual")],
		});
		expect(
			"usePowerCharges" in
				evaluateRealisticConfig(pr, "pinnacle-boss", EMPTY_BUILD).values,
		).toBe(false);
		expect(
			evaluateRealisticConfig(pr, "mapping", EMPTY_BUILD).values
				.usePowerCharges,
		).toBe(true);
		const ei = makeSignals({
			skills: [makeSkill("Boneshatter", { supports: ["Enduring Impact II"] })],
		});
		expect(
			"useEnduranceCharges" in
				evaluateRealisticConfig(ei, "pinnacle-boss", EMPTY_BUILD).values,
		).toBe(false);
	});
	test("[R-09] review fixes: Guatelitzi's needs an Offering, Kurgal's a Minion", () => {
		const gNo = makeSignals({
			skills: [makeSkill("Spark", { supports: ["Guatelitzi's Ablation"] })],
		});
		expect(
			"usePowerCharges" in
				evaluateRealisticConfig(gNo, "pinnacle-boss", EMPTY_BUILD).values,
		).toBe(false);
		const gYes = makeSignals({
			skills: [
				makeSkill("Pain Offering", {
					skillTypes: ["Offering"],
					supports: ["Guatelitzi's Ablation"],
				}),
			],
		});
		expect(
			evaluateRealisticConfig(gYes, "pinnacle-boss", EMPTY_BUILD).values
				.usePowerCharges,
		).toBe(true);
		const kNo = makeSignals({
			skills: [makeSkill("Spark", { supports: ["Kurgal's Leash"] })],
		});
		expect(
			"buffUnholyMight" in
				evaluateRealisticConfig(kNo, "pinnacle-boss", EMPTY_BUILD).values,
		).toBe(false);
		const kYes = makeSignals({
			skills: [
				makeSkill("Skeletal Brute", {
					skillTypes: ["Minion"],
					supports: ["Kurgal's Leash"],
				}),
			],
		});
		expect(
			evaluateRealisticConfig(kYes, "pinnacle-boss", EMPTY_BUILD).values
				.buffUnholyMight,
		).toBe(true);
	});
	test("[R-09] review fixes: crit recently needs a hitting skill with crit >= 10", () => {
		const low = makeSignals({
			skills: [
				makeSkill("Bow Shot", {
					skillTypes: ["Attack"],
					critChance: 5,
					speed: 6,
				}),
			],
		});
		expect(
			"conditionCritRecently" in
				evaluateRealisticConfig(low, "pinnacle-boss", EMPTY_BUILD).values,
		).toBe(false);
		const util = makeSignals({
			skills: [
				makeSkill("Herald of Ice", {
					skillTypes: ["Buff"],
					critChance: 50,
					speed: 2,
				}),
			],
		});
		expect(
			"conditionCritRecently" in
				evaluateRealisticConfig(util, "pinnacle-boss", EMPTY_BUILD).values,
		).toBe(false);
		const ok = makeSignals({
			skills: [
				makeSkill("Spark", { skillTypes: ["Spell"], critChance: 12, speed: 3 }),
			],
		});
		expect(
			evaluateRealisticConfig(ok, "pinnacle-boss", EMPTY_BUILD).values
				.conditionCritRecently,
		).toBe(true);
	});
});

// R-09e slice A target tests (spec/R-09.md "R-09e slice A"; maintainer decisions 2026-12-08).
describe("R-09e slice A", () => {
	const chargeKeys = [
		"usePowerCharges",
		"useFrenzyCharges",
		"useEnduranceCharges",
	];

	test("[R-09e] Charge Profusion behind a kill-only skill gives no charges on pinnacle-boss, but does on mapping", () => {
		const skills = [
			makeSkill("Killing Palm", { supports: ["Charge Profusion II"] }),
		];
		const boss = evaluateRealisticConfig(
			makeSignals({ skills }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		for (const k of chargeKeys) expect(k in boss.values, k).toBe(false);
		const map = evaluateRealisticConfig(
			makeSignals({ skills }),
			"mapping",
			EMPTY_BUILD,
		);
		expect(map.values.usePowerCharges).toBe(true);
	});

	test("[R-09e] Charge Profusion on a native source still counts on pinnacle-boss (F2 Shattering Palm)", () => {
		const skills = [
			makeSkill("Shattering Palm", {
				skillTypes: ["ComboStacking"],
				supports: ["Ailith's Chimes", "Charge Profusion II"],
			}),
			makeSkill("Cull the Weak", { supports: ["Charge Profusion I"] }),
		];
		const res = evaluateRealisticConfig(
			makeSignals({ skills }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.usePowerCharges).toBe(true);
		const row = res.rows.find((r) => r.key === "useFrenzyCharges");
		expect(row?.status).toBe("enabled");
		expect(row?.source ?? "").toContain("Charge Profusion II");
		expect(row?.source ?? "").not.toMatch(/Charge Profusion I(?!I)/);
	});

	test("[R-09e] Critical Weakness enabled from Sandstorm Visage, Malice or Effigy of Cruelty (name, even without the flag)", () => {
		const cases = [
			makeSignals({
				flags: { ApplyCriticalWeakness: true },
				uniques: [makeUnique("Sandstorm Visage", "Helmet")],
			}),
			makeSignals({
				flags: { ApplyCriticalWeakness: true },
				skills: [makeSkill("Malice")],
			}),
			makeSignals({ uniques: [makeUnique("Effigy of Cruelty", "Weapon 2")] }),
		];
		for (const sig of cases) {
			const res = evaluateRealisticConfig(sig, "pinnacle-boss", EMPTY_BUILD);
			expect(res.values.conditionEnemyCriticalWeakness).toBe(true);
			expect("enemyCriticalWeaknessStacks" in res.values).toBe(false);
		}
	});

	test("[R-09e] DisableEHPGainOnBlock is true in the realistic profile of both presets", () => {
		for (const preset of ["pinnacle-boss", "mapping"] as const) {
			const res = evaluateRealisticConfig(makeSignals(), preset, EMPTY_BUILD);
			expect(res.values.DisableEHPGainOnBlock).toBe(true);
		}
	});

	test("[R-09e] poe.ninja rows: Used Warcry Recently, Flame Wall added damage, Lifetap", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Frostbolt", skillTypes: ["Spell", "Projectile"] },
				skills: [
					makeSkill("Frostbolt", { skillTypes: ["Spell", "Projectile"] }),
					makeSkill("Infernal Cry", { skillTypes: ["Warcry"] }),
					makeSkill("Flame Wall", { supports: ["Lifetap"] }),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.conditionUsedWarcryRecently).toBe(true);
		expect(res.values.flameWallAddedDamage).toBe(true);
		expect(res.values.buffLifetap).toBe(true);
		for (const k of [
			"conditionUsedWarcryRecently",
			"flameWallAddedDamage",
			"buffLifetap",
		]) {
			const row = res.rows.find((r) => r.key === k);
			expect(row?.status, k).toBe("enabled");
			expect(row?.source ?? "", k).not.toBe("");
		}
		// Flame Wall needs a Projectile main skill.
		const melee = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Boneshatter", skillTypes: ["Attack", "Melee"] },
				skills: [makeSkill("Flame Wall")],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("flameWallAddedDamage" in melee.values).toBe(false);
	});

	test("[R-09e] Blackheart Intimidate follows the uptime rule (25 % on hit, 4 s)", () => {
		const blackheart = [makeUnique("Blackheart", "Ring 1")];
		// 1 hit/s, 100 % hit chance: 1 - 0.75^4 = 68 % -> enabled.
		const fast = evaluateRealisticConfig(
			makeSignals({
				uniques: blackheart,
				skills: [
					makeSkill("Frostbolt", {
						skillTypes: ["Spell", "Projectile", "Damage"],
						hitRate: 1,
						speed: 1,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(fast.values.conditionEnemyIntimidated).toBe(true);
		// 0.1 hit/s: 1 - 0.75^0.4 = 11 % -> review, not set.
		const slow = evaluateRealisticConfig(
			makeSignals({
				uniques: blackheart,
				skills: [
					makeSkill("Frostbolt", {
						skillTypes: ["Spell", "Projectile", "Damage"],
						hitRate: 0.1,
						speed: 0.1,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyIntimidated" in slow.values).toBe(false);
		expect(
			slow.rows.find((r) => r.key === "conditionEnemyIntimidated")?.status,
		).toBe("review");
	});

	test("[R-09e] Armour Broken needs a dedicated source; incidental ones are review (decision 3)", () => {
		const dedicated = [
			makeSignals({
				flags: { CanArmourBreak: true },
				skills: [
					makeSkill("Herald of Ice", { supports: ["Armour Break III"] }),
				],
			}),
			makeSignals({
				flags: { CanArmourBreak: true },
				skills: [makeSkill("Armour Breaker")],
			}),
			makeSignals({
				flags: { CanArmourBreak: true },
				uniques: [makeUnique("Wylund's Stake", "Weapon 1")],
			}),
		];
		for (const sig of dedicated) {
			const res = evaluateRealisticConfig(sig, "pinnacle-boss", EMPTY_BUILD);
			expect(res.values.conditionEnemyArmourBroken).toBe(true);
		}
		for (const supports of [["Corrosion"], ["Styrn's Ferocity"], []]) {
			const res = evaluateRealisticConfig(
				makeSignals({
					flags: { CanArmourBreak: true },
					skills: [makeSkill("Boneshatter", { supports })],
				}),
				"pinnacle-boss",
				EMPTY_BUILD,
			);
			expect("conditionEnemyArmourBroken" in res.values, String(supports)).toBe(
				false,
			);
			expect(
				res.rows.find((r) => r.key === "conditionEnemyArmourBroken")?.status,
			).toBe("review");
		}
	});

	test("[R-09e] Withered: Wither skills/supports 10, Wither Away alone 1, other sources review (decision 6a)", () => {
		const touch = evaluateRealisticConfig(
			makeSignals({
				flags: { CanWither: true },
				skills: [makeSkill("Spear Throw", { supports: ["Withering Touch"] })],
				passives: { notables: [makeNotable("Wither Away")] },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(touch.values.multiplierWitheredStackCount).toBe(10);
		const away = evaluateRealisticConfig(
			makeSignals({
				flags: { CanWither: true },
				passives: { notables: [makeNotable("Wither Away")] },
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(away.values.multiplierWitheredStackCount).toBe(1);
		const other = evaluateRealisticConfig(
			makeSignals({ flags: { CanWither: true } }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("multiplierWitheredStackCount" in other.values).toBe(false);
		expect(
			other.rows.find((r) => r.key === "multiplierWitheredStackCount")?.status,
		).toBe("review");
	});
});

// R-09e slice A: every enabled row names its source; review rows name the item or skill.
describe("R-09e slice A sources", () => {
	const rowOf = (sig: ConfigSignals, key: string) =>
		evaluateRealisticConfig(sig, "pinnacle-boss", EMPTY_BUILD).rows.find(
			(r) => r.key === key,
		);

	test("[R-09e] Intimidate rows name Blackheart and the uptime; no hitting skill is review", () => {
		const blackheart = [makeUnique("Blackheart", "Ring 1")];
		const fast = rowOf(
			makeSignals({
				uniques: blackheart,
				skills: [
					makeSkill("Frostbolt", {
						skillTypes: ["Spell", "Projectile", "Damage"],
						hitRate: 1,
						speed: 1,
					}),
				],
			}),
			"conditionEnemyIntimidated",
		);
		expect(fast?.source).toBe(
			"Intimidate uptime 68 % from Blackheart (Frostbolt)",
		);
		const none = rowOf(
			makeSignals({
				uniques: blackheart,
				skills: [makeSkill("Herald of Ice")],
			}),
			"conditionEnemyIntimidated",
		);
		expect(none?.status).toBe("review");
		expect(none?.source).toMatch(/Blackheart/);
		expect(
			rowOf(
				makeSignals({ skills: [makeSkill("Frostbolt", { hitRate: 5 })] }),
				"conditionEnemyIntimidated",
			),
		).toBeUndefined();
	});

	test("[R-09e] enabled rows name the skill, support or item", () => {
		const sig = makeSignals({
			flags: { CanArmourBreak: true, CanWither: true },
			mainSkill: { name: "Frostbolt", skillTypes: ["Spell", "Projectile"] },
			uniques: [makeUnique("Sandstorm Visage", "Helmet")],
			skills: [
				makeSkill("Frostbolt", { skillTypes: ["Spell", "Projectile"] }),
				makeSkill("Seismic Cry", { skillTypes: ["Warcry"] }),
				makeSkill("Flame Wall", { supports: ["Lifetap"] }),
				makeSkill("Boneshatter", { supports: ["Armour Break II"] }),
				makeSkill("Spark", { supports: ["Withering Touch"] }),
			],
		});
		const expected: Record<string, RegExp> = {
			conditionEnemyCriticalWeakness: /Sandstorm Visage/,
			conditionUsedWarcryRecently: /Seismic Cry/,
			flameWallAddedDamage: /Flame Wall.*Frostbolt/,
			buffLifetap: /Lifetap/,
			conditionEnemyArmourBroken: /Armour Break II/,
			multiplierWitheredStackCount: /Withering Touch/,
		};
		for (const [key, re] of Object.entries(expected)) {
			const row = rowOf(sig, key);
			expect(row?.status, key).toBe("enabled");
			expect(row?.source, key).toMatch(re);
		}
	});

	test("[R-09e] review rows keep a source naming the incidental item or flag", () => {
		const sig = makeSignals({
			flags: {
				CanArmourBreak: true,
				CanHaveTailwind: true,
				ApplyCriticalWeakness: true,
			},
			skills: [makeSkill("Boneshatter", { supports: ["Corrosion"] })],
		});
		expect(rowOf(sig, "conditionEnemyArmourBroken")?.source).toMatch(
			/Corrosion/,
		);
		expect(rowOf(sig, "multiplierTailwind")?.source).toMatch(/Tailwind/);
		expect(rowOf(sig, "conditionEnemyCriticalWeakness")?.source).toMatch(
			/Critical Weakness/,
		);
	});

	// Review fix round 1 (2026-12-09): only the player's own hits count for Intimidate.
	test("[R-09e] Intimidate ignores marks, buffs and minions (Frostbolt 0.27 + Freezing Mark 2.0 -> review)", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				uniques: [makeUnique("Blackheart", "Ring 1")],
				skills: [
					makeSkill("Frostbolt", {
						skillTypes: ["Spell", "Projectile", "Damage"],
						hitRate: 0.27,
					}),
					makeSkill("Freezing Mark", {
						skillTypes: ["Mark", "Buff"],
						hitRate: 2,
					}),
					makeSkill("Mirror of Refraction", {
						skillTypes: ["Buff", "Persistent"],
						hitRate: 1.18,
					}),
					makeSkill("Mana Tempest", {
						skillTypes: ["Spell", "Buff"],
						hitRate: 1.7,
					}),
					makeSkill("Summon Wolf", {
						skillTypes: ["Minion", "CreatesMinion", "Triggered"],
						hitRate: 1.46,
					}),
					makeSkill("Blink", {
						skillTypes: ["Spell", "Travel"],
						hitRate: 1.02,
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyIntimidated" in res.values).toBe(false);
		const row = res.rows.find((r) => r.key === "conditionEnemyIntimidated");
		expect(row?.status).toBe("review");
		expect(row?.source).toBe(
			"Intimidate uptime 27 % from Blackheart (Frostbolt)",
		);
	});

	test("[R-09e] Disengage is a Frenzy source on both presets; Crushing Fear lets Profusion II count on mapping only", () => {
		for (const preset of ["pinnacle-boss", "mapping"] as const) {
			const res = evaluateRealisticConfig(
				makeSignals({
					skills: [
						makeSkill("Disengage", { supports: ["Charge Profusion I"] }),
					],
				}),
				preset,
				EMPTY_BUILD,
			);
			expect(res.values.useFrenzyCharges, preset).toBe(true);
			expect(
				res.rows.find((r) => r.key === "useFrenzyCharges")?.source,
			).toMatch(/Charge Profusion I, Disengage/);
			expect("usePowerCharges" in res.values, preset).toBe(false);
		}
		const fear = makeSignals({
			skills: [
				makeSkill("Crushing Fear", { supports: ["Charge Profusion II"] }),
			],
		});
		const boss = evaluateRealisticConfig(fear, "pinnacle-boss", EMPTY_BUILD);
		for (const k of [
			"usePowerCharges",
			"useFrenzyCharges",
			"useEnduranceCharges",
		])
			expect(k in boss.values, k).toBe(false);
		const map = evaluateRealisticConfig(fear, "mapping", EMPTY_BUILD);
		for (const k of [
			"usePowerCharges",
			"useFrenzyCharges",
			"useEnduranceCharges",
		])
			expect(map.values[k], k).toBe(true);
		// Same-type Profusion on a skill of unstated charge type adds nothing.
		const fearI = evaluateRealisticConfig(
			makeSignals({
				skills: [
					makeSkill("Crushing Fear", { supports: ["Charge Profusion I"] }),
				],
			}),
			"mapping",
			EMPTY_BUILD,
		);
		expect("usePowerCharges" in fearI.values).toBe(false);
	});

	test("[R-09e] Charge Profusion I only adds the kinds its skill generates; Resonance rotates it", () => {
		const palm = makeSkill("Shattering Palm", {
			skillTypes: ["ComboStacking"],
			supports: ["Ailith's Chimes", "Charge Profusion I"],
		});
		const res = evaluateRealisticConfig(
			makeSignals({ skills: [palm] }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.usePowerCharges).toBe(true);
		expect("useFrenzyCharges" in res.values).toBe(false);
		expect("useEnduranceCharges" in res.values).toBe(false);
		expect(res.rows.find((r) => r.key === "usePowerCharges")?.source).toBe(
			"Power Charges from Ailith's Chimes, Charge Profusion I",
		);
		const resonance = evaluateRealisticConfig(
			makeSignals({ passives: { keystones: ["Resonance"] }, skills: [palm] }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(resonance.values.useEnduranceCharges).toBe(true);
		expect("usePowerCharges" in resonance.values).toBe(false);
	});

	test("[R-09e] Lifetap matches the PoB names Lifetap and Atalui's Bloodletting only", () => {
		const lifetap = (supports: string[]) =>
			evaluateRealisticConfig(
				makeSignals({ skills: [makeSkill("Flame Wall", { supports })] }),
				"pinnacle-boss",
				EMPTY_BUILD,
			).values.buffLifetap;
		expect(lifetap(["Atalui's Bloodletting"])).toBe(true);
		expect(lifetap(["Lifetap"])).toBe(true);
		expect(lifetap(["Lifetap I"])).toBeUndefined();
	});
});

// R-09f (spec/R-09.md "R-09f"): a unique in a weapon set (1 or 2) is a source only when a
// skill is used from that same set; otherwise its rule gives a "review" row naming it.
describe("R-09f swap-set uniques", () => {
	const reviewSource = (
		res: ReturnType<typeof evaluateRealisticConfig>,
		key: string,
	) =>
		res.rows.find((r) => r.key === key && r.status === "review")?.source ?? "";

	test("[R-09f] a weapon-set unique counts only when a skill is used from that set", () => {
		const onSet1 = [makeSkill("Boneshatter", { weaponSet: 1 })];
		const onSet2 = [makeSkill("Boneshatter", { weaponSet: 2 })];

		// Wylund's Stake in the swap set (weaponSet 2), every skill on set 1: no Armour Broken.
		const wylundUnused = evaluateRealisticConfig(
			makeSignals({
				flags: { CanArmourBreak: true },
				uniques: [makeUnique("Wylund's Stake", "Weapon 1 Swap", 2)],
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyArmourBroken" in wylundUnused.values).toBe(false);
		expect(reviewSource(wylundUnused, "conditionEnemyArmourBroken")).toContain(
			"Wylund's Stake",
		);

		// Same unique with a skill used from set 2: enabled.
		const wylundUsed = evaluateRealisticConfig(
			makeSignals({
				flags: { CanArmourBreak: true },
				uniques: [makeUnique("Wylund's Stake", "Weapon 1 Swap", 2)],
				skills: onSet2,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(wylundUsed.values.conditionEnemyArmourBroken).toBe(true);

		// Effigy of Cruelty in the swap off-hand, every skill on set 1: no Critical Weakness.
		const effigyUnused = evaluateRealisticConfig(
			makeSignals({
				uniques: [makeUnique("Effigy of Cruelty", "Weapon 2 Swap", 2)],
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyCriticalWeakness" in effigyUnused.values).toBe(false);
		expect(
			reviewSource(effigyUnused, "conditionEnemyCriticalWeakness"),
		).toContain("Effigy of Cruelty");

		// Symmetric: a set-1 unique with every skill on set 2 is not a source either.
		const effigySet1Unused = evaluateRealisticConfig(
			makeSignals({
				uniques: [makeUnique("Effigy of Cruelty", "Weapon 2", 1)],
				skills: onSet2,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyCriticalWeakness" in effigySet1Unused.values).toBe(
			false,
		);

		// Used from its set: enabled.
		const effigyUsed = evaluateRealisticConfig(
			makeSignals({
				uniques: [makeUnique("Effigy of Cruelty", "Weapon 2", 1)],
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(effigyUsed.values.conditionEnemyCriticalWeakness).toBe(true);

		// weaponSet 0 uniques are unchanged (no skill on any particular set needed).
		const ring = evaluateRealisticConfig(
			makeSignals({
				uniques: [makeUnique("Effigy of Cruelty", "Weapon 2", 0)],
				skills: onSet2,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(ring.values.conditionEnemyCriticalWeakness).toBe(true);
	});

	test("[R-09f] swap-set gating applies to Onslaught, Blackheart, and charge uniques (including Resonance)", () => {
		const onSet1 = [
			makeSkill("Frostbolt", {
				weaponSet: 1,
				skillTypes: ["Spell", "Projectile", "Damage"],
				hitRate: 2,
			}),
		];

		// The Fall of the Axe in unused swap set -> review naming unique and weapon set.
		const axeUnused = evaluateRealisticConfig(
			makeSignals({
				uniques: [makeUnique("The Fall of the Axe", "Weapon 1 Swap", 2)],
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("buffOnslaught" in axeUnused.values).toBe(false);
		expect(reviewSource(axeUnused, "buffOnslaught")).toBe(
			"The Fall of the Axe in weapon set 2, no skill used from that set",
		);

		// Blackheart in unused swap set -> review naming unique and weapon set.
		const blackheartUnused = evaluateRealisticConfig(
			makeSignals({
				uniques: [makeUnique("Blackheart", "Ring 1", 2)],
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyIntimidated" in blackheartUnused.values).toBe(false);
		expect(reviewSource(blackheartUnused, "conditionEnemyIntimidated")).toBe(
			"Blackheart in weapon set 2, no skill used from that set",
		);

		// Charge uniques in unused swap set -> review on the charge rule they feed.
		const chargesUnused = evaluateRealisticConfig(
			makeSignals({
				uniques: [
					makeUnique("Voll's Protector", "Body Armour", 2),
					makeUnique("Valako's Roar", "Charm 1", 2),
				],
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("usePowerCharges" in chargesUnused.values).toBe(false);
		expect("useFrenzyCharges" in chargesUnused.values).toBe(false);
		expect(reviewSource(chargesUnused, "usePowerCharges")).toBe(
			"Voll's Protector in weapon set 2, no skill used from that set",
		);
		expect(reviewSource(chargesUnused, "useFrenzyCharges")).toBe(
			"Valako's Roar in weapon set 2, no skill used from that set",
		);

		// Resonance rotates the unused Power unique's review row onto Endurance Charges.
		const resonanceUnused = evaluateRealisticConfig(
			makeSignals({
				passives: { keystones: ["Resonance"] },
				uniques: [makeUnique("Voll's Protector", "Body Armour", 2)],
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("useEnduranceCharges" in resonanceUnused.values).toBe(false);
		expect(reviewSource(resonanceUnused, "useEnduranceCharges")).toBe(
			"Voll's Protector in weapon set 2, no skill used from that set",
		);
		expect(reviewSource(resonanceUnused, "usePowerCharges")).toBe("");
	});
});

// R-09g (spec/R-09.md "R-09g"): a notable allocated with weapon-set points (weaponSet 1 or 2)
// is a source only when a skill is used from that same set; otherwise its rule gives a
// "review" row naming it.
describe("R-09g weapon-set notables", () => {
	const reviewSource = (
		res: ReturnType<typeof evaluateRealisticConfig>,
		key: string,
	) =>
		res.rows.find((r) => r.key === key && r.status === "review")?.source ?? "";

	test("[R-09g] a weapon-set notable counts only when a skill is used from that set", () => {
		const onSet1 = [makeSkill("Boneshatter", { weaponSet: 1 })];
		const onSet2 = [makeSkill("Boneshatter", { weaponSet: 2 })];
		const run = (
			notable: ReturnType<typeof makeNotable>,
			skills: ConfigSignalSkill[],
		) =>
			evaluateRealisticConfig(
				makeSignals({ passives: { notables: [notable] }, skills }),
				"pinnacle-boss",
				EMPTY_BUILD,
			);

		// Predatory Instinct on set-2 points, every skill on set 1: no Open Weakness, review row.
		const piUnused = run(makeNotable("Predatory Instinct", 2), onSet1);
		expect("conditionEnemyHasOpenWeakness" in piUnused.values).toBe(false);
		expect(reviewSource(piUnused, "conditionEnemyHasOpenWeakness")).toContain(
			"Predatory Instinct",
		);
		// Used from set 2: enabled.
		expect(
			run(makeNotable("Predatory Instinct", 2), onSet2).values
				.conditionEnemyHasOpenWeakness,
		).toBe(true);

		// Cranial Impact on set-1 points, every skill on set 2: no Endurance charges, review row.
		const ciUnused = run(makeNotable("Cranial Impact", 1), onSet2);
		expect("useEnduranceCharges" in ciUnused.values).toBe(false);
		expect(reviewSource(ciUnused, "useEnduranceCharges")).toContain(
			"Cranial Impact",
		);
		expect(
			run(makeNotable("Cranial Impact", 1), onSet1).values.useEnduranceCharges,
		).toBe(true);

		// weaponSet 0 notables are unchanged.
		expect(
			run(makeNotable("Predatory Instinct", 0), onSet2).values
				.conditionEnemyHasOpenWeakness,
		).toBe(true);
	});

	test("[R-09g] weapon-set gating applies to Infusion of Power, Thaumaturgic Generator, Wither Away, Anvil's Weight, and Resonance", () => {
		const onSet1 = [makeSkill("Boneshatter", { weaponSet: 1 })];
		const onSet2 = [makeSkill("Boneshatter", { weaponSet: 2 })];

		// Infusion of Power on unused set 2 with a GeneratesInfusion skill on set 1 -> Power review.
		const infSkillSet1 = [
			makeSkill("Frost Bomb", {
				weaponSet: 1,
				skillTypes: ["GeneratesInfusion"],
			}),
		];
		const infUnused = evaluateRealisticConfig(
			makeSignals({
				passives: { notables: [makeNotable("Infusion of Power", 2)] },
				skills: infSkillSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("usePowerCharges" in infUnused.values).toBe(false);
		expect(reviewSource(infUnused, "usePowerCharges")).toBe(
			"Infusion of Power in weapon set 2, no skill used from that set",
		);
		// Without a GeneratesInfusion skill, Infusion of Power would not feed Power Charges.
		const infNoSkill = evaluateRealisticConfig(
			makeSignals({
				passives: { notables: [makeNotable("Infusion of Power", 2)] },
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(reviewSource(infNoSkill, "usePowerCharges")).toBe("");
		// Used from set 2 -> enabled.
		const infUsed = evaluateRealisticConfig(
			makeSignals({
				passives: { notables: [makeNotable("Infusion of Power", 2)] },
				skills: [
					makeSkill("Frost Bomb", {
						weaponSet: 2,
						skillTypes: ["GeneratesInfusion"],
					}),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(infUsed.values.usePowerCharges).toBe(true);

		// Thaumaturgic Generator on unused set 2 -> review on all three charge rules.
		const tgUnused = evaluateRealisticConfig(
			makeSignals({
				passives: { notables: [makeNotable("Thaumaturgic Generator", 2)] },
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		for (const key of [
			"usePowerCharges",
			"useFrenzyCharges",
			"useEnduranceCharges",
		]) {
			expect(key in tgUnused.values, key).toBe(false);
			expect(reviewSource(tgUnused, key), key).toBe(
				"Thaumaturgic Generator in weapon set 2, no skill used from that set",
			);
		}
		const tgUsed = evaluateRealisticConfig(
			makeSignals({
				passives: { notables: [makeNotable("Thaumaturgic Generator", 2)] },
				skills: onSet2,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(tgUsed.values.usePowerCharges).toBe(true);
		expect(tgUsed.values.useFrenzyCharges).toBe(true);
		expect(tgUsed.values.useEnduranceCharges).toBe(true);

		// Resonance rotates unused Cranial Impact review onto Frenzy Charges.
		const ciResonance = evaluateRealisticConfig(
			makeSignals({
				passives: {
					keystones: ["Resonance"],
					notables: [makeNotable("Cranial Impact", 2)],
				},
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("useFrenzyCharges" in ciResonance.values).toBe(false);
		expect(reviewSource(ciResonance, "useFrenzyCharges")).toBe(
			"Cranial Impact in weapon set 2, no skill used from that set",
		);
		expect(reviewSource(ciResonance, "useEnduranceCharges")).toBe("");

		// Wither Away on unused set 2 -> review naming notable and weapon set; used -> 1 stack.
		const witherUnused = evaluateRealisticConfig(
			makeSignals({
				flags: { CanWither: true },
				passives: { notables: [makeNotable("Wither Away", 2)] },
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("multiplierWitheredStackCount" in witherUnused.values).toBe(false);
		expect(reviewSource(witherUnused, "multiplierWitheredStackCount")).toBe(
			"Wither Away in weapon set 2, no skill used from that set",
		);
		const witherUsed = evaluateRealisticConfig(
			makeSignals({
				flags: { CanWither: true },
				passives: { notables: [makeNotable("Wither Away", 2)] },
				skills: onSet2,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(witherUsed.values.multiplierWitheredStackCount).toBe(1);

		// Anvil's Weight on unused set 2: alone -> review naming notable and set;
		// alongside another incidental review source (Corrosion) -> appended to that source.
		const anvilAlone = evaluateRealisticConfig(
			makeSignals({
				flags: { CanArmourBreak: true },
				passives: { notables: [makeNotable("Anvil's Weight", 2)] },
				skills: onSet1,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("conditionEnemyArmourBroken" in anvilAlone.values).toBe(false);
		expect(reviewSource(anvilAlone, "conditionEnemyArmourBroken")).toBe(
			"Anvil's Weight in weapon set 2, no skill used from that set",
		);
		const anvilWithCorrosion = evaluateRealisticConfig(
			makeSignals({
				flags: { CanArmourBreak: true },
				passives: { notables: [makeNotable("Anvil's Weight", 2)] },
				skills: [
					makeSkill("Boneshatter", { weaponSet: 1, supports: ["Corrosion"] }),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(reviewSource(anvilWithCorrosion, "conditionEnemyArmourBroken")).toBe(
			"Armour Break only from incidental sources (Corrosion); Anvil's Weight in weapon set 2, no skill used from that set",
		);
	});
});

// R-09h slice B (spec/R-09.md "R-09h"). Target tests written by Claude: `test.fails` until the
// fix lands. `maxima.Life` / `maxima.MaximumValour` are new signals, hence the casts.
describe("R-09h slice B", () => {
	const es = (EnergyShield: number, Life: number) =>
		evaluateRealisticConfig(
			makeSignals({
				maxima: { EnergyShield, Life } as Partial<ConfigSignalMaxima>,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);

	test("[R-09h] Have Energy Shield is review when ES is under 25 % of life + ES", () => {
		const low = es(200, 1000); // 16.7 %
		expect("conditionHaveEnergyShield" in low.values).toBe(false);
		expect(
			low.rows.find((r) => r.key === "conditionHaveEnergyShield")?.status,
		).toBe("review");

		expect(es(400, 1000).values.conditionHaveEnergyShield).toBe(true); // 28.6 %
		expect(es(250, 750).values.conditionHaveEnergyShield).toBe(true); // exactly 25 %
		expect(es(6000, 1).values.conditionHaveEnergyShield).toBe(true); // Chaos Inoculation

		const none = es(0, 1000);
		expect(
			none.rows.find((r) => r.key === "conditionHaveEnergyShield"),
		).toBeUndefined();
	});

	test("[R-09h] a Banner skill plants the banner with maximum Valour on both presets", () => {
		for (const preset of ["pinnacle-boss", "mapping"] as const) {
			const res = evaluateRealisticConfig(
				makeSignals({
					maxima: { MaximumValour: 50 } as Partial<ConfigSignalMaxima>,
					skills: [makeSkill("Dread Banner", { skillTypes: ["Banner"] })],
				}),
				preset,
				EMPTY_BUILD,
			);
			expect(res.values.bannerPlanted, preset).toBe(true);
			expect(res.values.bannerValour, preset).toBe(50);
			const row = res.rows.find((r) => r.key === "bannerPlanted");
			expect(row?.status, preset).toBe("enabled");
			expect(row?.source ?? "", preset).toContain("Dread Banner");
		}

		const noBanner = evaluateRealisticConfig(
			makeSignals({
				maxima: { MaximumValour: 50 } as Partial<ConfigSignalMaxima>,
				skills: [makeSkill("Boneshatter")],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect("bannerPlanted" in noBanner.values).toBe(false);
		expect("bannerValour" in noBanner.values).toBe(false);
	});

	test("[R-09h] Defiance/War Banner and zero MaximumValour edge cases", () => {
		const multi = evaluateRealisticConfig(
			makeSignals({
				maxima: { MaximumValour: 70 },
				skills: [makeSkill("War Banner"), makeSkill("Defiance Banner")],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(multi.values.bannerPlanted).toBe(true);
		expect(multi.values.bannerValour).toBe(70);
		const plantedRow = multi.rows.find((r) => r.key === "bannerPlanted");
		const valourRow = multi.rows.find((r) => r.key === "bannerValour");
		expect(plantedRow?.source).toContain("Defiance Banner");
		expect(plantedRow?.source).toContain("War Banner");
		expect(valourRow?.source).toContain("Defiance Banner");
		expect(valourRow?.source).toContain("War Banner");

		const zeroValour = evaluateRealisticConfig(
			makeSignals({
				maxima: { MaximumValour: 0 },
				skills: [makeSkill("Defiance Banner")],
			}),
			"mapping",
			EMPTY_BUILD,
		);
		expect(zeroValour.values.bannerPlanted).toBe(true);
		expect("bannerValour" in zeroValour.values).toBe(false);
		expect(
			zeroValour.rows.find((r) => r.key === "bannerValour"),
		).toBeUndefined();
	});
});

// R-09i slice C (spec/R-09.md "R-09i"). Target test written by Claude: `test.fails` until the
// fix lands. Uptime = 1 - (1 - hitChance * chance) ^ (hitRate * duration); enabled at >= 0.5.
describe("R-09i slice C", () => {
	type Chances = Partial<ConfigSignalSkill["chances"]>;
	const hit = (
		chances: Record<string, number>,
		hitRate = 1,
		supports: string[] = [],
	) =>
		makeSkill("Boneshatter", {
			skillTypes: ["Attack"],
			hitRate,
			supports,
			chances: chances as Chances,
		});
	const run = (
		skills: ConfigSignalSkill[],
		flags: Partial<ConfigSignalFlags> = {},
	) =>
		evaluateRealisticConfig(
			makeSignals({ skills, flags }),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
	const status = (res: ReturnType<typeof run>, key: string) =>
		res.rows.find((r) => r.key === key)?.status;

	test("[R-09i] Blind, Daze, Maim and Exposure follow the 50 % hit uptime rule", () => {
		// Blind 4 s: 20 % at 1 hit/s -> 1 - 0.8^4 = 59 %; 10 % -> 34 %.
		expect(run([hit({ Blind: 20 })]).values.conditionEnemyBlinded).toBe(true);
		const blindLow = run([hit({ Blind: 10 })]);
		expect("conditionEnemyBlinded" in blindLow.values).toBe(false);
		expect(status(blindLow, "conditionEnemyBlinded")).toBe("review");
		// A skill that never hits (Herald, hitRate 0) is not a source: review.
		const herald = run([
			makeSkill("Herald of Ice", {
				skillTypes: ["Herald"],
				chances: { Blind: 100 },
			}),
		]);
		expect("conditionEnemyBlinded" in herald.values).toBe(false);
		expect(status(herald, "conditionEnemyBlinded")).toBe("review");

		// Daze 8 s: 10 % at 1 hit/s -> 57 %; 5 % -> 34 %.
		expect(run([hit({ Daze: 10 })]).values.conditionEnemyDazed).toBe(true);
		expect("conditionEnemyDazed" in run([hit({ Daze: 5 })]).values).toBe(false);

		// Maim support = 100 % on its skill; on a skill that never hits it is review.
		expect(run([hit({}, 0.5, ["Maim"])]).values.conditionEnemyMaimed).toBe(
			true,
		);
		const maimHerald = run([
			makeSkill("Herald of Ice", {
				skillTypes: ["Herald"],
				supports: ["Maim"],
			}),
		]);
		expect("conditionEnemyMaimed" in maimHerald.values).toBe(false);
		expect(status(maimHerald, "conditionEnemyMaimed")).toBe("review");

		// Exposure 4 s, needs CanApply<El>Exposure: 25 % -> 68 %; 10 % -> 34 %; no skill chance -> review.
		const fire = { CanApplyFireExposure: true };
		expect(
			run([hit({ FireExposure: 25 })], fire).values.conditionEnemyFireExposure,
		).toBe(true);
		expect(
			"conditionEnemyFireExposure" in
				run([hit({ FireExposure: 10 })], fire).values,
		).toBe(false);
		const flagOnly = run([hit({})], fire);
		expect("conditionEnemyFireExposure" in flagOnly.values).toBe(false);
		expect(status(flagOnly, "conditionEnemyFireExposure")).toBe("review");
		// The chance alone, without the flag, enables nothing.
		expect(
			"conditionEnemyFireExposure" in run([hit({ FireExposure: 100 })]).values,
		).toBe(false);
	});

	test("[R-09i] review rows report best uptime, ignore non-hitting skills, and omit rows with no source", () => {
		// Low uptime reports rounded percentage and best hitting skill name.
		const blindLow = run([
			hit({ Blind: 10 }, 1),
			makeSkill("Herald of Ice", {
				skillTypes: ["Herald"],
				hitRate: 5,
				chances: { Blind: 100 },
			}),
		]);
		expect(
			blindLow.rows.find((r) => r.key === "conditionEnemyBlinded"),
		).toEqual({
			key: "conditionEnemyBlinded",
			class: 3,
			status: "review",
			source: "Blind uptime 34 % from Boneshatter",
		});

		// Non-hitting source only -> review row with 0 % uptime.
		const nonHitOnly = run([
			makeSkill("Herald of Ice", {
				skillTypes: ["Herald"],
				hitRate: 5,
				supports: ["Maim"],
			}),
		]);
		expect(
			nonHitOnly.rows.find((r) => r.key === "conditionEnemyMaimed"),
		).toEqual({
			key: "conditionEnemyMaimed",
			class: 3,
			status: "review",
			source: "Maim uptime 0 % (Herald of Ice, non-hitting)",
		});

		// Cold/Lightning exposure flag with no skill chance -> review row with 0 % uptime.
		const coldFlagOnly = run([], { CanApplyColdExposure: true });
		expect(
			coldFlagOnly.rows.find((r) => r.key === "conditionEnemyColdExposure"),
		).toEqual({
			key: "conditionEnemyColdExposure",
			class: 3,
			status: "review",
			source:
				"Cold Exposure uptime 0 % (CanApplyColdExposure, no skill chance)",
		});

		// Best of multiple hitting skills decides; Cold and Lightning exposure both work.
		const bestOfTwo = run(
			[
				makeSkill("Slow Slam", {
					skillTypes: ["Attack"],
					hitRate: 0.2,
					chances: { LightningExposure: 10 },
				}),
				makeSkill("Fast Strike", {
					skillTypes: ["Attack"],
					hitRate: 2,
					chances: { LightningExposure: 25 },
				}),
			],
			{ CanApplyLightningExposure: true },
		);
		expect(bestOfTwo.values.conditionEnemyLightningExposure).toBe(true);
		expect(
			bestOfTwo.rows.find((r) => r.key === "conditionEnemyLightningExposure")
				?.source,
		).toBe("Lightning Exposure uptime 90 % from Fast Strike");

		// No source -> no row for Blind, Daze, Maim, or Exposure.
		const none = run([hit({})]);
		for (const key of [
			"conditionEnemyBlinded",
			"conditionEnemyDazed",
			"conditionEnemyMaimed",
			"conditionEnemyFireExposure",
			"conditionEnemyColdExposure",
			"conditionEnemyLightningExposure",
		]) {
			expect(
				none.rows.find((r) => r.key === key),
				key,
			).toBeUndefined();
		}
	});
});

// R-09j (spec/R-09.md "R-09j"). Target tests written by Claude: `test.fails` until the fix lands.
// The aligned main skill (R-17l switch) is passed as `build.alignedMain { group, gem }`; each
// `skills[]` entry carries `comboStacksMax` (bridge, per skill). Both fields are new, so the tests
// add them through widened local types instead of the current `EvaluateBuildInput` / `ConfigSignalSkill`.
describe("R-09j aligned main skill: combo maximum and unresolved alignment", () => {
	type Aligned = { group: number; gem: string };
	const aligned = (group: number, gem: string) => ({
		...EMPTY_BUILD,
		alignedMain: { group, gem } as Aligned,
	});
	function comboSkill(
		name: string,
		group: number,
		comboStacksMax: number,
		skillTypes = ["Attack", "Melee", "ComboStacking"],
	): ConfigSignalSkill & { comboStacksMax: number } {
		return Object.assign(makeSkill(name, { group, skillTypes }), {
			comboStacksMax,
		});
	}
	const FT_TYPES = ["Attack", "Melee", "ComboStacking"];

	test("[R-09j] a resolved aligned skill brings its own combo maximum", () => {
		// assumed: maxima 20 are synthetic; at pin 601768b every source gives 10 (spec R-09j).
		const up = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
				maxima: { ComboStacksMax: 10 },
				skills: [
					comboSkill("Falling Thunder", 1, 10),
					comboSkill("Gale Force", 2, 20),
				],
			}),
			"pinnacle-boss",
			aligned(2, "Gale Force"),
		);
		expect(up.values.multiplierCombo).toBe(20);
		expect(up.rows.find((r) => r.key === "multiplierCombo")?.source).toContain(
			"Gale Force",
		);

		const down = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
				maxima: { ComboStacksMax: 20 },
				skills: [
					comboSkill("Falling Thunder", 1, 20),
					comboSkill("Gale Force", 2, 10),
				],
			}),
			"pinnacle-boss",
			aligned(2, "Gale Force"),
		);
		expect(down.values.multiplierCombo).toBe(10);
	});

	test("[R-09j] an aligned skill with no own maximum takes the largest over skills (bridge fallback)", () => {
		// Probe 2026-12-09: F2 guide saved on Falling Thunder aligned to Mantra of Destruction (own 0)
		// gives 10, the same as the guide saved on Mantra (lua/config-signals.lua:369-377 fallback).
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
				maxima: { ComboStacksMax: 10 },
				skills: [
					comboSkill("Falling Thunder", 7, 10),
					comboSkill("Mantra of Destruction", 11, 0, [
						"ComboStacking",
						"Buff",
						"Duration",
					]),
				],
			}),
			"pinnacle-boss",
			aligned(11, "Mantra of Destruction"),
		);
		expect(res.values.multiplierCombo).toBe(10);
		expect(res.rows.find((r) => r.key === "multiplierCombo")?.source).toContain(
			"Mantra of Destruction",
		);
	});

	test("[R-09j] a missing aligned group gives review rows, not the saved skill's types", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: {
					name: "Frostbolt",
					skillTypes: ["Spell", "Projectile", "ComboStacking"],
				},
				flags: { CanGainRage: true },
				maxima: { ComboStacksMax: 10, MaximumRage: 30 },
				skills: [
					comboSkill("Frostbolt", 1, 10, [
						"Spell",
						"Projectile",
						"ComboStacking",
					]),
					makeSkill("Flame Wall", { group: 3, skillTypes: ["Spell"] }),
				],
			}),
			"pinnacle-boss",
			aligned(5, "Spark"),
		);
		for (const key of ["multiplierCombo", "flameWallAddedDamage"]) {
			expect(key in res.values, key).toBe(false);
			const row = res.rows.find((r) => r.key === key);
			expect(row, key).toMatchObject({ class: 3, status: "review" });
			expect(row?.source, key).toContain("Spark");
			expect(row?.source, key).toMatch(/group\D*5\b/i);
		}
		// Rules that do not read mainSkill are unchanged.
		expect(res.values.multiplierRage).toBe(30);
	});

	test("[R-09j] a multi-skill aligned group with no gem match gives review rows", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
				maxima: { ComboStacksMax: 10 },
				skills: [
					comboSkill("Falling Thunder", 7, 10),
					comboSkill("Shattering Palm", 6, 10),
					comboSkill("Living Lightning", 6, 10),
				],
			}),
			"pinnacle-boss",
			aligned(6, "Tempest Flurry"),
		);
		expect("multiplierCombo" in res.values).toBe(false);
		const row = res.rows.find((r) => r.key === "multiplierCombo");
		expect(row).toMatchObject({ class: 3, status: "review" });
		expect(row?.source).toContain("Tempest Flurry");
		expect(row?.source).toMatch(/group\D*6\b/i);
		// Nothing would be enabled for Flame Wall with the saved skill, so no row for it.
		expect(
			res.rows.find((r) => r.key === "flameWallAddedDamage"),
		).toBeUndefined();
	});

	test("[R-09j] a one-skill aligned group without a name match is unresolved too", () => {
		// mainSkill.gem and skills[].name read the same field (spec R-09j), so a mismatch is another skill.
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
				maxima: { ComboStacksMax: 10 },
				skills: [
					comboSkill("Falling Thunder", 7, 10),
					comboSkill("Ice Strike", 4, 0, ["Attack", "Melee"]),
				],
			}),
			"pinnacle-boss",
			aligned(4, "Tempest Flurry"),
		);
		expect("multiplierCombo" in res.values).toBe(false);
		const row = res.rows.find((r) => r.key === "multiplierCombo");
		expect(row).toMatchObject({ class: 3, status: "review" });
		expect(row?.source).toContain("Tempest Flurry");
		expect(row?.source).toMatch(/group\D*4\b/i);
	});

	test("[R-09j] unresolved alignment gives review rows even when the saved skill enables nothing", () => {
		// Guide saved on Flame Wall (not a Projectile), aligned skill missing: the Flame Wall row
		// must not vanish silently.
		const flameWall = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Flame Wall", skillTypes: ["Spell", "Duration"] },
				skills: [
					makeSkill("Flame Wall", {
						group: 9,
						skillTypes: ["Spell", "Duration"],
					}),
				],
			}),
			"pinnacle-boss",
			aligned(11, "Frostbolt"),
		);
		expect("flameWallAddedDamage" in flameWall.values).toBe(false);
		const fwRow = flameWall.rows.find((r) => r.key === "flameWallAddedDamage");
		expect(fwRow).toMatchObject({ class: 3, status: "review" });
		expect(fwRow?.source).toContain("Frostbolt");
		expect(fwRow?.source).toMatch(/group\D*11\b/i);

		// Saved main not ComboStacking, another skill is (bridge fallback maximum 10).
		const combo = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Frostbolt", skillTypes: ["Spell", "Projectile"] },
				maxima: { ComboStacksMax: 10 },
				skills: [
					comboSkill("Frostbolt", 1, 0, ["Spell", "Projectile"]),
					comboSkill("Gale Force", 2, 10),
				],
			}),
			"pinnacle-boss",
			aligned(5, "Spark"),
		);
		expect("multiplierCombo" in combo.values).toBe(false);
		const cRow = combo.rows.find((r) => r.key === "multiplierCombo");
		expect(cRow).toMatchObject({ class: 3, status: "review" });
		expect(cRow?.source).toContain("Spark");
	});

	// Amended 2026-12-09 (reviewer gap): the unresolved skill may be the only ComboStacking one or
	// the only one with a maximum; either half seen on the remaining skills is enough for the row.
	test("[R-09j] unresolved alignment gives a combo review row when only a combo maximum remains", () => {
		// Probe F2: Living Lightning (support-granted, not ComboStacking) reads maximum 10, since
		// Culmination/Vruun's require Attack+Melee, not ComboStacking (sup_dex.lua:1602; sup_str.lua:8137).
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Frostbolt", skillTypes: ["Spell", "Projectile"] },
				maxima: { ComboStacksMax: 10 },
				skills: [
					comboSkill("Frostbolt", 1, 0, ["Spell", "Projectile"]),
					comboSkill("Living Lightning", 6, 10, ["Minion", "Triggered"]),
				],
			}),
			"pinnacle-boss",
			aligned(6, "Falling Thunder"),
		);
		expect("multiplierCombo" in res.values).toBe(false);
		const row = res.rows.find((r) => r.key === "multiplierCombo");
		expect(row).toMatchObject({ class: 3, status: "review" });
		expect(row?.source).toContain("Falling Thunder");
		expect(row?.source).toMatch(/group\D*6\b/i);

		// No combo evidence left on any skill: still no row (not an always-on review).
		const none = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Frostbolt", skillTypes: ["Spell", "Projectile"] },
				skills: [comboSkill("Frostbolt", 1, 0, ["Spell", "Projectile"])],
			}),
			"pinnacle-boss",
			aligned(6, "Falling Thunder"),
		);
		expect(none.rows.find((r) => r.key === "multiplierCombo")).toBeUndefined();
	});

	test("[R-09j] unresolved alignment gives a combo review row when only a ComboStacking skill without maximum remains", () => {
		// The unresolved skill carried the Culmination maximum; Mantra of Destruction has none (spec R-09j).
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Frostbolt", skillTypes: ["Spell", "Projectile"] },
				skills: [
					comboSkill("Frostbolt", 1, 0, ["Spell", "Projectile"]),
					comboSkill("Mantra of Destruction", 11, 0, [
						"ComboStacking",
						"Buff",
						"Duration",
					]),
				],
			}),
			"pinnacle-boss",
			aligned(7, "Falling Thunder"),
		);
		expect("multiplierCombo" in res.values).toBe(false);
		const row = res.rows.find((r) => r.key === "multiplierCombo");
		expect(row).toMatchObject({ class: 3, status: "review" });
		expect(row?.source).toContain("Falling Thunder");
		expect(row?.source).toMatch(/group\D*7\b/i);
	});

	test("[R-09j] duplicate (group, gem) entries resolve to the one with the larger combo maximum", () => {
		// skills[] carries no per-entry "selected" mark, so the larger comboStacksMax wins, either order.
		for (const order of [
			[5, 15],
			[15, 5],
		]) {
			const res = evaluateRealisticConfig(
				makeSignals({
					mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
					maxima: { ComboStacksMax: 10 },
					skills: [
						comboSkill("Falling Thunder", 1, 20),
						comboSkill("Gale Force", 2, order[0] ?? 0),
						comboSkill("Gale Force", 2, order[1] ?? 0),
					],
				}),
				"pinnacle-boss",
				aligned(2, "Gale Force"),
			);
			expect(res.values.multiplierCombo).toBe(15);
		}
	});

	test("[R-17m] duplicate (group, gem) entries resolve to the aligned skill index when given", () => {
		// The aligned skill is the first Gale Force (index 2), whose maximum is the smaller one.
		const skills = [
			{ ...comboSkill("Falling Thunder", 1, 20), skill: 1 },
			{ ...comboSkill("Gale Force", 2, 15), skill: 1 },
			{ ...comboSkill("Gale Force", 2, 5), skill: 2 },
		];
		const signals = makeSignals({
			mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
			maxima: { ComboStacksMax: 10 },
			skills,
		});
		const at = (skill?: number) =>
			evaluateRealisticConfig(signals, "pinnacle-boss", {
				...EMPTY_BUILD,
				alignedMain: {
					group: 2,
					gem: "Gale Force",
					...(skill !== undefined ? { skill } : {}),
				},
			}).values.multiplierCombo;
		expect(at(2)).toBe(5);
		expect(at(1)).toBe(15);
		// No index (or an index with another name): the larger maximum, as before.
		expect(at()).toBe(15);
		expect(at(9)).toBe(15);
	});

	test("[R-09j] a non-string aligned gem is unresolved, not a crash", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
				maxima: { ComboStacksMax: 10 },
				skills: [comboSkill("Falling Thunder", 1, 10)],
			}),
			"pinnacle-boss",
			{
				...EMPTY_BUILD,
				alignedMain: { group: 1, gem: 42 as unknown as string },
			},
		);
		expect("multiplierCombo" in res.values).toBe(false);
		expect(res.rows.find((r) => r.key === "multiplierCombo")).toMatchObject({
			class: 3,
			status: "review",
		});
	});

	test("[R-09j] without alignedMain the saved main skill and maxima.ComboStacksMax are used", () => {
		const res = evaluateRealisticConfig(
			makeSignals({
				mainSkill: { name: "Falling Thunder", skillTypes: FT_TYPES },
				maxima: { ComboStacksMax: 10 },
				skills: [
					comboSkill("Falling Thunder", 7, 20),
					comboSkill("Gale Force", 2, 30),
				],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(res.values.multiplierCombo).toBe(10);
		expect(res.rows.find((r) => r.key === "multiplierCombo")?.source).toContain(
			"Falling Thunder",
		);
	});
});

describe("R-09h / R-09i display fixes", () => {
	test("[R-09h] ES review row shows one decimal when rounding would cross 25 %", () => {
		const at247 = evaluateRealisticConfig(
			makeSignals({
				maxima: { EnergyShield: 247, Life: 753 } as Partial<ConfigSignalMaxima>,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		const row = at247.rows.find((r) => r.key === "conditionHaveEnergyShield");
		expect(row?.status).toBe("review");
		expect(row?.source).toContain("24.7 %");
		expect(row?.source).toContain("(under 25 %)");
		expect(row?.source).not.toContain("25 % of");

		const at30 = evaluateRealisticConfig(
			makeSignals({
				maxima: { EnergyShield: 300, Life: 700 } as Partial<ConfigSignalMaxima>,
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		expect(at30.values.conditionHaveEnergyShield).toBe(true);
		expect(
			at30.rows.find((r) => r.key === "conditionHaveEnergyShield")?.status,
		).toBe("enabled");
	});

	test("[R-09i] exposure row renders as not measured when skill lacks exposure chance fields", () => {
		const skill = makeSkill("Fireball", {
			skillTypes: ["Spell", "Damage"],
			hitRate: 2,
		});
		delete (skill.chances as Record<string, unknown>).FireExposure;
		const res = evaluateRealisticConfig(
			makeSignals({
				flags: { CanApplyFireExposure: true },
				skills: [skill],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		const row = res.rows.find((r) => r.key === "conditionEnemyFireExposure");
		expect(row?.status).toBe("review");
		expect(row?.source).toContain("not measured");
		expect(row?.source).not.toContain("NaN");
	});

	test("[R-09i] exposure row keeps not-measured wording when a measured skill has chance > 0 and another skill lacks the field", () => {
		const lowUptimeSkill = makeSkill("Fireball", {
			skillTypes: ["Spell", "Damage", "Hit"],
			hitRate: 1,
			chances: { FireExposure: 10 },
		});
		const unmeasuredSkill = makeSkill("Flame Wall", {
			skillTypes: ["Spell", "Damage"],
			hitRate: 1,
		});
		delete (unmeasuredSkill.chances as Record<string, unknown>).FireExposure;
		const lowRes = evaluateRealisticConfig(
			makeSignals({
				flags: { CanApplyFireExposure: true },
				skills: [lowUptimeSkill, unmeasuredSkill],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		const lowRow = lowRes.rows.find(
			(r) => r.key === "conditionEnemyFireExposure",
		);
		expect(lowRow?.status).toBe("review");
		expect(lowRow?.source).toContain("Fire Exposure uptime");
		expect(lowRow?.source).toContain("not measured");

		const nonHitSkill = makeSkill("Herald of Ash", {
			skillTypes: ["Spell"],
			chances: { FireExposure: 100 },
		});
		const nonHitRes = evaluateRealisticConfig(
			makeSignals({
				flags: { CanApplyFireExposure: true },
				skills: [nonHitSkill, unmeasuredSkill],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		const nonHitRow = nonHitRes.rows.find(
			(r) => r.key === "conditionEnemyFireExposure",
		);
		expect(nonHitRow?.status).toBe("review");
		expect(nonHitRow?.source).toContain("non-hitting");
		expect(nonHitRow?.source).toContain("not measured");
	});

	test("[R-09i] missing or null chances object on a skill is treated as not measured without throwing", () => {
		const undefinedChances = makeSkill("Fireball", {
			skillTypes: ["Spell", "Damage"],
			hitRate: 2,
		});
		(undefinedChances as unknown as Record<string, unknown>).chances =
			undefined;
		const nullChances = makeSkill("Ice Nova", {
			skillTypes: ["Spell", "Damage"],
			hitRate: 2,
		});
		(nullChances as unknown as Record<string, unknown>).chances = null;

		const res = evaluateRealisticConfig(
			makeSignals({
				flags: { CanApplyFireExposure: true },
				skills: [undefinedChances, nullChances],
			}),
			"pinnacle-boss",
			EMPTY_BUILD,
		);
		const exposureRow = res.rows.find(
			(r) => r.key === "conditionEnemyFireExposure",
		);
		expect(exposureRow?.status).toBe("review");
		expect(exposureRow?.source).toContain("not measured");

		const blindRow = res.rows.find((r) => r.key === "conditionEnemyBlinded");
		expect(blindRow?.status).toBe("review");
		expect(blindRow?.source).toContain("not measured");

		const dazeRow = res.rows.find((r) => r.key === "conditionEnemyDazed");
		expect(dazeRow?.status).toBe("review");
		expect(dazeRow?.source).toContain("not measured");
	});
});
