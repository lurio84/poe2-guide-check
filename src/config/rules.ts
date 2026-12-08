import type { PresetConfig, PresetName } from "./presets.ts";
import { PRESETS } from "./presets.ts";
import type {
	ConfigSignalAilmentDurations,
	ConfigSignalAilments,
	ConfigSignalSkill,
	ConfigSignals,
} from "./signals.ts";

export type EvaluateBuildInput = {
	input: PresetConfig;
	customMods: string[];
};

export type RuleOutcome =
	| {
			status: "enabled";
			value: string | number | boolean;
			source: string;
			class?: 1 | 3;
	  }
	| {
			status: "review";
			source: string;
			class?: 1 | 3;
	  };

export type Rule = {
	key: string;
	class: 1 | 3;
	evaluate: (
		signals: ConfigSignals,
		preset: PresetName,
		build: EvaluateBuildInput,
	) => RuleOutcome | null | undefined;
};

// Fixed campaign quest rewards (Data/QuestRewards.lua: Stat present, default true).
export const FIXED_QUEST_VARS = [
	"questAct 1ClearfellBeira",
	"questAct 1FreythornKing In The Mists",
	"questAct 1Ogham ManorCandlemass",
	"questAct 2Spires of DesharSisters of Garukhan Shrine",
	"questAct 3Azak BogIgnagduk",
	"questAct 3Jiquani's MachinariumBlackjaw",
	"questAct 4Eye of HinekoraSilent Hall",
	"questInterlude 2Khari CrossingMolten Shrine",
	"questInterlude 3Kriar VillageLythara",
] as const;

// Branching campaign quest choices (Data/QuestRewards.lua: Options present, default "None").
export const BRANCHING_QUEST_VARS = [
	"questAct 2Valley of the TitansMedallion",
	"questAct 3Venom CryptsVenom Draught",
	"questAct 4Eye of HinekoraTribal Medicine",
	"questAct 4Halls Of The DeadTawhoa's Test",
	"questAct 4Halls Of The DeadTasalio's Test",
	"questAct 4Halls Of The DeadNgamahu's Test",
	"questAct 4Abandoned PrisonGoddess of Justice",
	"questInterlude 2QimahSeven Pillars",
] as const;

export function byteCompare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

function matchingSkillNames(
	skills: ConfigSignalSkill[],
	predicate: (skill: ConfigSignalSkill) => boolean,
): string[] {
	const names = new Set<string>();
	for (const skill of skills) {
		if (predicate(skill)) {
			const name = skill.name.trim();
			if (name.length > 0) {
				names.add(name);
			}
		}
	}
	return [...names].sort(byteCompare);
}

function hasKeystone(signals: ConfigSignals, name: string): boolean {
	return signals.passives.keystones.includes(name);
}

function hasNotable(signals: ConfigSignals, name: string): boolean {
	return signals.passives.notables.some((n) => n.name === name);
}

function hasUnique(signals: ConfigSignals, name: string): boolean {
	return signals.uniques.some((u) => u.name === name);
}

function hasSkill(signals: ConfigSignals, name: string): boolean {
	return signals.skills.some((s) => s.name === name);
}

function matchingSupportNames(
	skills: ConfigSignalSkill[],
	predicate: (support: string, skill: ConfigSignalSkill) => boolean,
): string[] {
	const names = new Set<string>();
	for (const skill of skills) {
		for (const support of skill.supports) {
			if (predicate(support, skill)) {
				names.add(support);
			}
		}
	}
	return [...names].sort(byteCompare);
}

// R-09e decision 3 dedicated armour-break sources (act_str.lua:797,5317,8422,15831; sup_str.lua:200,
// 230,261,5118,7890; mace.lua:141). Incidental ones named in review rows: Corrosion needs poison
// (sup_dex.lua:1499), Styrn's Ferocity only vs Crushed (other.lua:17817).
const ARMOUR_BREAK_SKILLS = [
	"Armour Breaker",
	"Armour Piercing Rounds",
	"Ferocious Roar",
	"Resonating Shield",
];
const ARMOUR_BREAK_SUPPORTS = [
	"Armour Break I",
	"Armour Break II",
	"Armour Break III",
	"Mark for Death",
	"Uul-Netol's Embrace",
];
const ARMOUR_BREAK_UNIQUES = ["Wylund's Stake"];
const ARMOUR_BREAK_INCIDENTAL = ["Corrosion", "Styrn's Ferocity"];

// R-09e decision 6d sources (Sandstorm Visage helmet.lua:254-256, Malice act_int.lua:14845,
// Effigy of Cruelty focus.lua:46-47).
const CRITICAL_WEAKNESS_UNIQUES = ["Effigy of Cruelty", "Sandstorm Visage"];
const CRITICAL_WEAKNESS_SKILLS = ["Malice"];

type ChargeKind = "Power" | "Frenzy" | "Endurance";

function collectAnyChargeSources(signals: ConfigSignals): string[] {
	const sources = matchingSupportNames(
		signals.skills,
		(s) => s === "Charge Profusion" || s.startsWith("Charge Profusion "),
	);
	if (hasNotable(signals, "Thaumaturgic Generator")) {
		sources.push("Thaumaturgic Generator");
	}
	return sources;
}

function collectPowerChargeSources(
	signals: ConfigSignals,
	preset: PresetName,
): string[] {
	const sources: string[] = [];
	const alwaysSkills = ["Lingering Illusion", "Wing Blast"];
	const mappingSkills = [
		"Killing Palm",
		"Power Siphon",
		"Devour",
		"Profane Ritual",
	];
	const skills =
		preset === "mapping" ? [...alwaysSkills, ...mappingSkills] : alwaysSkills;
	for (const name of skills) {
		if (hasSkill(signals, name)) sources.push(name);
	}
	if (
		hasSkill(signals, "Siphoning Strike") &&
		signals.skills.some((s) => s.ailments.Shock > 0)
	) {
		sources.push("Siphoning Strike");
	}
	if (
		signals.skills.some(
			(s) =>
				s.skillTypes.includes("ComboStacking") &&
				s.supports.includes("Ailith's Chimes"),
		)
	) {
		sources.push("Ailith's Chimes");
	}
	if (
		signals.skills.some(
			(s) =>
				s.skillTypes.includes("Offering") &&
				s.supports.includes("Guatelitzi's Ablation"),
		)
	) {
		sources.push("Guatelitzi's Ablation");
	}
	if (
		hasNotable(signals, "Infusion of Power") &&
		signals.skills.some((s) => s.skillTypes.includes("GeneratesInfusion"))
	) {
		sources.push("Infusion of Power");
	}
	for (const name of [
		"Voll's Protector",
		"Redflare Conduit",
		"Breath of the Mountains",
	]) {
		if (hasUnique(signals, name)) sources.push(name);
	}
	return sources;
}

function collectFrenzyChargeSources(
	signals: ConfigSignals,
	preset: PresetName,
): string[] {
	const sources: string[] = [];
	const canTriggerCombatFrenzy = signals.skills.some(
		(s) =>
			s.ailments.Freeze > 0 || s.ailments.Electrocute > 0 || s.ailments.Pin > 0,
	);
	if (hasSkill(signals, "Combat Frenzy") && canTriggerCombatFrenzy) {
		sources.push("Combat Frenzy");
	}
	if (
		hasSkill(signals, "Sniper's Mark") &&
		signals.skills.some((s) => s.critChance > 0)
	) {
		sources.push("Sniper's Mark");
	}
	if (preset === "mapping") {
		for (const name of ["Cull the Weak", "Mist Raven"]) {
			if (hasSkill(signals, name)) sources.push(name);
		}
	}
	if (hasUnique(signals, "Valako's Roar")) {
		sources.push("Valako's Roar");
	}
	return sources;
}

function collectEnduranceChargeSources(signals: ConfigSignals): string[] {
	const sources: string[] = [];
	if (hasSkill(signals, "Magma Barrier")) {
		sources.push("Magma Barrier");
	}
	const enduranceSupports = new Set(["Perfected Endurance"]);
	const armourBreakSupports = new Set(["Armour Break II", "Armour Break III"]);
	for (const sup of matchingSupportNames(
		signals.skills,
		(s) =>
			enduranceSupports.has(s) ||
			(signals.flags.CanArmourBreak && armourBreakSupports.has(s)),
	)) {
		sources.push(sup);
	}
	if (hasNotable(signals, "Cranial Impact")) {
		sources.push("Cranial Impact");
	}
	return sources;
}

function collectNativeChargeSources(
	signals: ConfigSignals,
	preset: PresetName,
): Record<ChargeKind, string[]> & { Any: string[] } {
	return {
		Any: collectAnyChargeSources(signals),
		Power: collectPowerChargeSources(signals, preset),
		Frenzy: collectFrenzyChargeSources(signals, preset),
		Endurance: collectEnduranceChargeSources(signals),
	};
}

const RESONANCE_SOURCE: Record<ChargeKind, ChargeKind> = {
	Power: "Frenzy",
	Frenzy: "Endurance",
	Endurance: "Power",
};

function chargeRule(
	key: string,
	kind: ChargeKind,
	maxFlag:
		| "HaveMaximumPowerCharges"
		| "HaveMaximumFrenzyCharges"
		| "HaveMaximumEnduranceCharges",
): Rule {
	return {
		key,
		class: 1,
		evaluate(signals, preset) {
			if (hasKeystone(signals, "Conduit")) return null;
			const resonance = hasKeystone(signals, "Resonance");
			const native = collectNativeChargeSources(signals, preset);
			const fed = resonance ? native[RESONANCE_SOURCE[kind]] : native[kind];
			const sources = [...new Set([...fed, ...native.Any])].sort(byteCompare);
			if (sources.length > 0) {
				const suffix = resonance && fed.length > 0 ? " (Resonance)" : "";
				return {
					status: "enabled",
					value: true,
					source: `${kind} Charges from ${sources.join(", ")}${suffix}`,
				};
			}
			if (signals.flags[maxFlag]) {
				return {
					status: "enabled",
					value: true,
					source: `${kind} Charges (${maxFlag})`,
				};
			}
			return null;
		},
	};
}

function exposureRule(
	key: string,
	flag:
		| "CanApplyFireExposure"
		| "CanApplyColdExposure"
		| "CanApplyLightningExposure",
	element: string,
): Rule {
	return {
		key,
		class: 1,
		evaluate(signals) {
			if (!signals.flags[flag]) return null;
			return {
				status: "enabled",
				value: true,
				source: `${element} Exposure (${flag})`,
			};
		},
	};
}

type UptimeAilment = keyof ConfigSignalAilmentDurations;

function skillAilmentUptime(
	skill: ConfigSignalSkill,
	ailment: UptimeAilment,
): number {
	return hitUptime(
		skill.hitChance,
		skill.ailments[ailment],
		skill.hitRate,
		skill.ailmentDurations[ailment],
	);
}

// Uptime (0-1) of an on-hit effect lasting `duration` s: 1 - (1 - p) ^ (hits in duration).
function hitUptime(
	hitChance: number,
	chance: number,
	hitRate: number,
	duration: number,
): number {
	if (chance <= 0 || hitChance <= 0 || hitRate <= 0 || duration <= 0) {
		return 0;
	}
	const p = Math.max(0, Math.min(1, (hitChance / 100) * (chance / 100)));
	return 1 - (1 - p) ** (hitRate * duration);
}

// Blackheart: "25% chance to Intimidate Enemies for 4 seconds on Hit" (ring.lua:75; not parsed by
// PoB2, ModCache.lua:3196). Uptime from the best hitting skill, enabled at >= 0.5 (R-09e decision 8).
const BLACKHEART_INTIMIDATE_CHANCE = 25;
const BLACKHEART_INTIMIDATE_DURATION = 4;

function evaluateBlackheartIntimidate(
	signals: ConfigSignals,
): RuleOutcome | null {
	if (!hasUnique(signals, "Blackheart")) return null;
	let best: { name: string; uptime: number } | null = null;
	for (const skill of signals.skills) {
		const name = skill.name.trim();
		if (name.length === 0) continue;
		const uptime = hitUptime(
			skill.hitChance,
			BLACKHEART_INTIMIDATE_CHANCE,
			skill.hitRate,
			BLACKHEART_INTIMIDATE_DURATION,
		);
		if (uptime <= 0) continue;
		if (
			!best ||
			uptime > best.uptime ||
			(uptime === best.uptime && byteCompare(name, best.name) < 0)
		) {
			best = { name, uptime };
		}
	}
	if (!best) {
		return {
			class: 3,
			status: "review",
			source: "Intimidate from Blackheart, no hitting skill",
		};
	}
	const source = `Intimidate uptime ${Math.round(best.uptime * 100)} % from Blackheart (${best.name})`;
	if (best.uptime >= 0.5) {
		return { class: 1, status: "enabled", value: true, source };
	}
	return { class: 3, status: "review", source };
}

function evaluateAilmentUptime(
	skills: ConfigSignalSkill[],
	ailment: UptimeAilment,
	label: string,
): RuleOutcome | null {
	let best: { name: string; uptime: number } | null = null;
	for (const skill of skills) {
		if (skill.ailments[ailment] <= 0) continue;
		const name = skill.name.trim();
		if (name.length === 0) continue;
		const uptime = skillAilmentUptime(skill, ailment);
		if (
			!best ||
			uptime > best.uptime ||
			(uptime === best.uptime && byteCompare(name, best.name) < 0)
		) {
			best = { name, uptime };
		}
	}
	if (!best) return null;
	const source = `${label} uptime ${Math.round(best.uptime * 100)} % from ${best.name}`;
	if (best.uptime >= 0.5) {
		return {
			class: 1,
			status: "enabled",
			value: true,
			source,
		};
	}
	return {
		class: 3,
		status: "review",
		source,
	};
}

function ailmentRule(key: string, ailment: UptimeAilment, label: string): Rule {
	return {
		key,
		class: 1,
		evaluate(signals) {
			return evaluateAilmentUptime(signals.skills, ailment, label);
		},
	};
}

function presetGatedAilmentRule(
	key: string,
	ailment: keyof ConfigSignalAilments,
	label: string,
): Rule {
	return {
		key,
		class: 1,
		evaluate(signals, preset) {
			const names = matchingSkillNames(
				signals.skills,
				(skill) => skill.ailments[ailment] > 0,
			);
			if (names.length === 0) return null;
			if (preset === "mapping") {
				return {
					class: 1,
					status: "enabled",
					value: true,
					source: `${label} buildup from ${names.join(", ")}`,
				};
			}
			return {
				class: 3,
				status: "review",
				source: `${label} buildup from ${names.join(", ")}`,
			};
		},
	};
}

export const RULES: Rule[] = [
	{
		key: "multiplierRage",
		class: 1,
		evaluate(signals) {
			if (!signals.flags.CanGainRage) return null;
			return {
				status: "enabled",
				value: signals.maxima.MaximumRage,
				source: "Rage generation (CanGainRage)",
			};
		},
	},
	{
		key: "multiplierCombo",
		class: 1,
		evaluate(signals) {
			if (
				!signals.mainSkill.skillTypes.includes("ComboStacking") ||
				signals.maxima.ComboStacksMax <= 0
			) {
				return null;
			}
			const name = signals.mainSkill.name.trim();
			return {
				status: "enabled",
				value: signals.maxima.ComboStacksMax,
				source: name.length > 0 ? `Combo stacking (${name})` : "Combo stacking",
			};
		},
	},
	{
		// R-09e decision 6a: a Wither skill or support gives PoB's cap of 10 (CalcPerform.lua:717);
		// Wither Away alone gives 1 (tree.lua:101744, Withers only unwithered enemies); else review.
		key: "multiplierWitheredStackCount",
		class: 1,
		evaluate(signals) {
			if (!signals.flags.CanWither) return null;
			const sources = [
				...new Set([
					...matchingSkillNames(signals.skills, (s) =>
						s.name.includes("Wither"),
					),
					...matchingSupportNames(signals.skills, (s) => s.includes("Wither")),
				]),
			].sort(byteCompare);
			if (sources.length > 0) {
				return {
					status: "enabled",
					value: 10,
					source: `Withered (10 stacks) from ${sources.join(", ")}`,
				};
			}
			if (hasNotable(signals, "Wither Away")) {
				return {
					status: "enabled",
					value: 1,
					source: "Withered (1 stack) from Wither Away",
				};
			}
			return {
				class: 3,
				status: "review",
				source: "Withered from an unlisted source (CanWither)",
			};
		},
	},
	{
		// R-09e decision 6d: only Sandstorm Visage, Malice or Effigy of Cruelty (keyed on the name:
		// PoB2 does not parse its line, ModCache.lua:7041-7044); any other source is review.
		key: "conditionEnemyCriticalWeakness",
		class: 1,
		evaluate(signals) {
			const sources = [
				...CRITICAL_WEAKNESS_UNIQUES.filter((n) => hasUnique(signals, n)),
				...CRITICAL_WEAKNESS_SKILLS.filter((n) => hasSkill(signals, n)),
			].sort(byteCompare);
			if (sources.length > 0) {
				return {
					status: "enabled",
					value: true,
					source: `Critical Weakness from ${sources.join(", ")}`,
				};
			}
			if (!signals.flags.ApplyCriticalWeakness) return null;
			return {
				class: 3,
				status: "review",
				source:
					"Critical Weakness from an unlisted source (ApplyCriticalWeakness)",
			};
		},
	},
	{
		// R-09e decision 6c: Tailwind is lost when hit, so it is left to the user.
		key: "multiplierTailwind",
		class: 1,
		evaluate(signals) {
			if (!signals.flags.CanHaveTailwind) return null;
			return {
				class: 3,
				status: "review",
				source: "Tailwind (CanHaveTailwind), lost when hit",
			};
		},
	},
	ailmentRule("conditionEnemyShocked", "Shock", "Shock"),
	ailmentRule("conditionEnemyIgnited", "Ignite", "Ignite"),
	{
		key: "conditionEnemyChilled",
		class: 1,
		evaluate(signals) {
			const names = matchingSkillNames(
				signals.skills,
				(skill) =>
					skill.skillTypes.includes("ChillingArea") ||
					skill.skillTypes.includes("NonHitChill"),
			);
			if (names.length > 0) {
				return {
					status: "enabled",
					value: true,
					source: `Chill inflicted by ${names.join(", ")}`,
				};
			}
			return evaluateAilmentUptime(signals.skills, "Chill", "Chill");
		},
	},
	ailmentRule("conditionEnemyBleeding", "Bleed", "Bleed"),
	ailmentRule("conditionEnemyPoisoned", "Poison", "Poison"),
	presetGatedAilmentRule("conditionEnemyFrozen", "Freeze", "Freeze"),
	presetGatedAilmentRule(
		"conditionEnemyElectrocuted",
		"Electrocute",
		"Electrocute",
	),
	presetGatedAilmentRule("conditionEnemyPinned", "Pin", "Pin"),
	// --- R-09b2b: wider-signal class-1 rules ---
	chargeRule("usePowerCharges", "Power", "HaveMaximumPowerCharges"),
	chargeRule("useFrenzyCharges", "Frenzy", "HaveMaximumFrenzyCharges"),
	chargeRule("useEnduranceCharges", "Endurance", "HaveMaximumEnduranceCharges"),
	{
		// R-09e decision 3: dedicated armour-break sources only; incidental ones are review.
		key: "conditionEnemyArmourBroken",
		class: 1,
		evaluate(signals) {
			if (!signals.flags.CanArmourBreak) return null;
			const named = (skills: string[], supports: string[]) =>
				[
					...new Set([
						...matchingSkillNames(signals.skills, (s) =>
							skills.includes(s.name.trim()),
						),
						...matchingSupportNames(signals.skills, (s) =>
							supports.includes(s),
						),
					]),
				].sort(byteCompare);
			const dedicated = [
				...named(ARMOUR_BREAK_SKILLS, ARMOUR_BREAK_SUPPORTS),
				...ARMOUR_BREAK_UNIQUES.filter((n) => hasUnique(signals, n)),
			].sort(byteCompare);
			if (dedicated.length > 0) {
				return {
					status: "enabled",
					value: true,
					source: `Armour Break from ${dedicated.join(", ")}`,
				};
			}
			const incidental = [
				...named(ARMOUR_BREAK_INCIDENTAL, ARMOUR_BREAK_INCIDENTAL),
				...(hasNotable(signals, "Anvil's Weight") ? ["Anvil's Weight"] : []),
			].sort(byteCompare);
			return {
				class: 3,
				status: "review",
				source:
					incidental.length > 0
						? `Armour Break only from incidental sources (${incidental.join(", ")})`
						: "Armour Break from an unlisted source (CanArmourBreak)",
			};
		},
	},
	exposureRule("conditionEnemyFireExposure", "CanApplyFireExposure", "Fire"),
	exposureRule("conditionEnemyColdExposure", "CanApplyColdExposure", "Cold"),
	exposureRule(
		"conditionEnemyLightningExposure",
		"CanApplyLightningExposure",
		"Lightning",
	),
	{
		key: "buffOnslaught",
		class: 1,
		evaluate(signals) {
			if (hasUnique(signals, "The Fall of the Axe")) {
				return {
					status: "enabled",
					value: true,
					source: "Onslaught from The Fall of the Axe",
				};
			}
			if (signals.flags.Onslaught) {
				return {
					status: "enabled",
					value: true,
					source: "Onslaught",
				};
			}
			return null;
		},
	},
	{
		key: "buffArcaneSurge",
		class: 1,
		evaluate(signals) {
			if (signals.skills.some((s) => s.supports.includes("Arcane Surge"))) {
				return {
					status: "enabled",
					value: true,
					source: "Arcane Surge support",
				};
			}
			if (signals.flags.ArcaneSurge) {
				return {
					status: "enabled",
					value: true,
					source: "Arcane Surge (ArcaneSurge)",
				};
			}
			return null;
		},
	},
	{
		key: "buffUnholyMight",
		class: 1,
		evaluate(signals) {
			if (
				signals.skills.some(
					(s) =>
						s.skillTypes.includes("Minion") &&
						s.supports.includes("Kurgal's Leash"),
				)
			) {
				return {
					status: "enabled",
					value: true,
					source: "Unholy Might from Kurgal's Leash",
				};
			}
			if (signals.flags.UnholyMight) {
				return {
					status: "enabled",
					value: true,
					source: "Unholy Might (UnholyMight)",
				};
			}
			return null;
		},
	},
	{
		key: "conditionEnemyBlinded",
		class: 1,
		evaluate(signals) {
			const names = matchingSkillNames(
				signals.skills,
				(skill) => skill.chances.Blind > 0,
			);
			if (names.length === 0) return null;
			return {
				status: "enabled",
				value: true,
				source: `Blind inflicted by ${names.join(", ")}`,
			};
		},
	},
	{
		key: "conditionEnemyDazed",
		class: 1,
		evaluate(signals) {
			const names = matchingSkillNames(
				signals.skills,
				(skill) => skill.chances.Daze > 0,
			);
			if (names.length === 0) return null;
			return {
				status: "enabled",
				value: true,
				source: `Daze inflicted by ${names.join(", ")}`,
			};
		},
	},
	{
		key: "conditionImpaledRecently",
		class: 1,
		evaluate(signals) {
			const names = matchingSkillNames(
				signals.skills,
				(skill) =>
					skill.chances.Impale > 0 || skill.supports.includes("Impale"),
			);
			if (names.length === 0) return null;
			return {
				status: "enabled",
				value: true,
				source: `Impale from ${names.join(", ")}`,
			};
		},
	},
	{
		key: "conditionEnemyMaimed",
		class: 1,
		evaluate(signals) {
			const names = matchingSkillNames(signals.skills, (skill) =>
				skill.supports.includes("Maim"),
			);
			if (names.length === 0) return null;
			return {
				status: "enabled",
				value: true,
				source: `Maim support (${names.join(", ")})`,
			};
		},
	},
	{
		key: "conditionLowLife",
		class: 1,
		evaluate(signals) {
			if (!signals.flags.LowLife) return null;
			return {
				status: "enabled",
				value: true,
				source: "Low Life (LowLife)",
			};
		},
	},
	{
		key: "conditionFullLife",
		class: 1,
		evaluate(signals) {
			if (!signals.flags.FullLife) return null;
			return {
				status: "enabled",
				value: true,
				source: "Full Life (FullLife)",
			};
		},
	},
	{
		key: "conditionEnemyHasOpenWeakness",
		class: 1,
		evaluate(signals, preset) {
			if (
				PRESETS[preset].enemyIsBoss === "None" ||
				!hasNotable(signals, "Predatory Instinct")
			) {
				return null;
			}
			return {
				status: "enabled",
				value: true,
				source: "Open Weakness from Predatory Instinct",
			};
		},
	},
	{
		key: "windDancerStacks",
		class: 1,
		evaluate(signals) {
			if (signals.maxima.WindDancerStacksLimit <= 0) return null;
			return {
				status: "enabled",
				value: signals.maxima.WindDancerStacksLimit,
				source: "Wind Dancer",
			};
		},
	},
	{
		key: "conditionCritRecently",
		class: 1,
		evaluate(signals) {
			if (hasKeystone(signals, "Resolute Technique")) return null;
			const names = matchingSkillNames(
				signals.skills,
				(skill) =>
					(skill.skillTypes.includes("Attack") ||
						skill.skillTypes.includes("Spell")) &&
					skill.critChance >= 10 &&
					skill.speed > 0 &&
					(skill.critChance / 100) * skill.speed * 4 >= 1,
			);
			if (names.length === 0) return null;
			return {
				status: "enabled",
				value: true,
				source: `Critical strikes from ${names.join(", ")}`,
			};
		},
	},
	{
		key: "conditionHaveEnergyShield",
		class: 1,
		evaluate(signals) {
			if (
				signals.maxima.EnergyShield <= 0 ||
				hasKeystone(signals, "Eldritch Battery")
			) {
				return null;
			}
			return {
				status: "enabled",
				value: true,
				source: "Energy Shield",
			};
		},
	},
	// --- R-09e decision 8: poe.ninja rows ---
	{
		// ConfigOptions.lua:1498 (ifFlag "warcry"); skillType Warcry, Data/Global.lua:398.
		key: "conditionUsedWarcryRecently",
		class: 1,
		evaluate(signals) {
			const names = matchingSkillNames(signals.skills, (s) =>
				s.skillTypes.includes("Warcry"),
			);
			if (names.length === 0) return null;
			return {
				status: "enabled",
				value: true,
				source: `Used a Warcry Recently (${names.join(", ")})`,
			};
		},
	},
	{
		// ConfigOptions.lua:391; the buff adds fire damage to Projectile hits (act_int.lua:8372,8375).
		key: "flameWallAddedDamage",
		class: 1,
		evaluate(signals) {
			if (
				!hasSkill(signals, "Flame Wall") ||
				!signals.mainSkill.skillTypes.includes("Projectile")
			) {
				return null;
			}
			const main = signals.mainSkill.name.trim();
			return {
				status: "enabled",
				value: true,
				source:
					main.length > 0
						? `Flame Wall with a Projectile main skill (${main})`
						: "Flame Wall with a Projectile main skill",
			};
		},
	},
	{
		// ConfigOptions.lua:918 (ifCond "Lifetap"); support Lifetap, sup_str.lua:5023.
		key: "buffLifetap",
		class: 1,
		evaluate(signals) {
			const names = matchingSupportNames(signals.skills, (s) =>
				s.startsWith("Lifetap"),
			);
			if (names.length === 0) return null;
			return {
				status: "enabled",
				value: true,
				source: `Lifetap from ${names.join(", ")} support`,
			};
		},
	},
	{
		// ConfigOptions.lua:1896; enemy Condition:Intimidated (CalcSetup.lua:75-78).
		key: "conditionEnemyIntimidated",
		class: 1,
		evaluate(signals) {
			return evaluateBlackheartIntimidate(signals);
		},
	},
];
