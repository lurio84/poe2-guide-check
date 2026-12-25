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
	/**
	 * R-09j: the guide's main skill as aligned by R-17l; set only when a switch happened. `skill` is
	 * its 1-based index among the group's skills (R-17m), matched against `skills[].skill`.
	 */
	alignedMain?: { group: number; gem: string; skill?: number };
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

type UnusedSwapSource = {
	name: string;
	weaponSet: number;
};

// R-09f / R-09g / R-33d: a unique or notable in weapon set 1, 2 or 3 is an active source only if
// some skill uses that set; weaponSet 0 entries are always active.
function isWeaponSetUsed(signals: ConfigSignals, weaponSet: number): boolean {
	if (weaponSet !== 1 && weaponSet !== 2 && weaponSet !== 3) return true;
	return signals.skills.some((s) => s.weaponSet === weaponSet);
}

function lookupWeaponSetSources(
	signals: ConfigSignals,
	entries: readonly { name: string; weaponSet: number }[],
	names: readonly string[],
): { active: string[]; unusedSwap: UnusedSwapSource[] } {
	const active: string[] = [];
	const unusedSwap: UnusedSwapSource[] = [];
	for (const name of [...names].sort(byteCompare)) {
		const matches = entries.filter((e) => e.name === name);
		if (matches.length === 0) continue;
		if (matches.some((e) => isWeaponSetUsed(signals, e.weaponSet))) {
			active.push(name);
			continue;
		}
		const sets = [...new Set(matches.map((e) => e.weaponSet))].sort(
			(a, b) => a - b,
		);
		for (const weaponSet of sets) {
			unusedSwap.push({ name, weaponSet });
		}
	}
	return { active, unusedSwap };
}

function lookupUniques(
	signals: ConfigSignals,
	names: readonly string[],
): { active: string[]; unusedSwap: UnusedSwapSource[] } {
	return lookupWeaponSetSources(signals, signals.uniques, names);
}

function lookupNotables(
	signals: ConfigSignals,
	names: readonly string[],
): { active: string[]; unusedSwap: UnusedSwapSource[] } {
	return lookupWeaponSetSources(signals, signals.passives.notables, names);
}

function unusedSwapText(unusedSwap: UnusedSwapSource[]): string {
	const unique: UnusedSwapSource[] = [];
	const seen = new Set<string>();
	const sorted = [...unusedSwap].sort(
		(a, b) => byteCompare(a.name, b.name) || a.weaponSet - b.weaponSet,
	);
	for (const u of sorted) {
		const key = `${u.name}\0${u.weaponSet}`;
		if (seen.has(key)) continue;
		seen.add(key);
		unique.push(u);
	}
	return unique
		.map(
			(u) =>
				`${u.name} in weapon set ${u.weaponSet}, no skill used from that set`,
		)
		.join("; ");
}

function unusedSwapReview(unusedSwap: UnusedSwapSource[]): RuleOutcome {
	return {
		class: 3,
		status: "review",
		source: unusedSwapText(unusedSwap),
	};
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

// R-09e decision 3 dedicated armour-break sources (lines at 60e8e7c4: act_str.lua:794,5348,8475,15948;
// sup_str.lua:229,259,8482; mace.lua:157). "Armour Break", the first tier, breaks none itself (R-09s). Incidental ones named in
// review rows: Corrosion needs poison (sup_dex.lua:1569), Styrn's Ferocity only vs Crushed (other.lua:18305),
// Eroding Sands on another skill than Sandblast needs Sand Stance or a Heavy Stun (R-09t).
const ARMOUR_BREAK_SKILLS = [
	"Armour Breaker",
	"Armour Piercing Rounds",
	"Ferocious Roar",
	"Resonating Shield",
];
const ARMOUR_BREAK_SUPPORTS = [
	"Armour Break II",
	"Armour Break III",
	"Uul-Netol's Embrace",
];
// R-09s: "Targets Marked by Supported Skills take {0}% increased Armour Break" (sup_str.lua:5444,5479).
const ARMOUR_BREAK_BOOSTERS = ["Mark for Death I", "Mark for Death II"];
const onlyBoosters = (names: readonly string[]): string => {
	const [make, dont, themselves] =
		names.length === 1
			? ["makes", "does not", "itself"]
			: ["make", "do not", "themselves"];
	return `${names.join(" and ")} ${make} Armour Break stronger but ${dont} break Armour ${themselves}, and no skill or item that does was found.`;
};
const ARMOUR_BREAK_UNIQUES = ["Wylund's Stake"];
const ARMOUR_BREAK_INCIDENTAL = [
	"Corrosion",
	"Eroding Sands",
	"Styrn's Ferocity",
];
// R-09v: each breaks Armour after another event: Molten Blast an Ignite (act_str.lua:13800), Shattering Parry a
// Parry (sup_dex.lua:7943), Brittle Armour a Freeze (sup_int.lua:1094), Rending Apex a Final Strike
// (sup_str.lua:6601), Undermine a Maim (:8245), Breaking Pin a Pinned enemy (:9260). Only on a skill the weapon in hand can use.
const ARMOUR_BREAK_AFTER_EVENT = [
	"Molten Blast",
	"Shattering Parry",
	"Brittle Armour",
	"Rending Apex",
	"Undermine",
	"Breaking Pin",
];
const incidentalArmourBreak = (names: readonly string[]): string =>
	`Armour Break only from incidental sources (${names.join(", ")})`;

// R-09t: "Hits from Sand Disks created by Supported Skills Break {0} Armour" (sup_str.lua:9472), and Sandblast is
// the skill that always makes one. A hit rate of 0 is a skill the weapon in hand cannot use.
const erodingSandblast = (signals: ConfigSignals): string[] =>
	matchingSupportNames(
		signals.skills,
		(support, skill) =>
			support === "Eroding Sands" &&
			skill.name.trim() === "Sandblast" &&
			skill.hitRate > 0,
	);

// R-09r: named sources PoB2 raises no CanArmourBreak for (Corrosion, Ferocious Roar, Armour Break
// II / III at 60e8e7c4). Review only: decision 3 enables the condition on PoB2's flag.
function unflaggedArmourBreak(
	dedicated: readonly string[],
	incidental: readonly string[],
): RuleOutcome | null {
	if (dedicated.length === 0 && incidental.length === 0) return null;
	return {
		class: 3,
		status: "review",
		source:
			dedicated.length > 0
				? `Armour Break from ${dedicated.join(", ")}, which Path of Building does not count: check it yourself`
				: incidentalArmourBreak(incidental),
	};
}

// R-09e decision 6d sources (at 60e8e7c4: Sandstorm Visage helmet.lua:293, Malice act_int.lua:15397,
// Effigy of Cruelty focus.lua:38).
const CRITICAL_WEAKNESS_UNIQUES = ["Effigy of Cruelty", "Sandstorm Visage"];
const CRITICAL_WEAKNESS_SKILLS = ["Malice"];

type ChargeKind = "Power" | "Frenzy" | "Endurance";

const POWER_SKILLS_ALWAYS = ["Lingering Illusion", "Wing Blast"];
// Kill-based generators count on mapping only (R-09 decision 2).
const POWER_SKILLS_MAPPING = [
	"Killing Palm",
	"Power Siphon",
	"Devour",
	"Profane Ritual",
];
const FRENZY_SKILLS_MAPPING = ["Cull the Weak", "Mist Raven"];
// Disengage: Frenzy Charge on hitting a Parried enemy, not kill-based (act_dex.lua:1311,1386).
const FRENZY_SKILLS_ALWAYS = ["Disengage"];
// GeneratesCharges skills whose charge type PoB2 data does not state: they only let Charge
// Profusion count. Crushing Fear culls and acts on kill (other.lua:4165-4166), so mapping only.
const UNTYPED_CHARGE_SKILLS_MAPPING = ["Crushing Fear"];

// Charge sources carried by one skills[] entry (the skill itself or its supports) under the preset.
function skillChargeSources(
	skill: ConfigSignalSkill,
	signals: ConfigSignals,
	preset: PresetName,
): Record<ChargeKind, string[]> {
	return {
		Power: skillPowerSources(skill, signals, preset),
		Frenzy: skillFrenzySources(skill, signals, preset),
		Endurance: skillEnduranceSources(skill),
	};
}

function skillPowerSources(
	skill: ConfigSignalSkill,
	signals: ConfigSignals,
	preset: PresetName,
): string[] {
	const mapping = preset === "mapping";
	const name = skill.name;
	const power: string[] = [];
	if (
		POWER_SKILLS_ALWAYS.includes(name) ||
		(mapping && POWER_SKILLS_MAPPING.includes(name))
	) {
		power.push(name);
	}
	if (
		name === "Siphoning Strike" &&
		signals.skills.some((s) => !isRaiseShield(s) && s.ailments.Shock > 0)
	) {
		power.push(name);
	}
	if (
		skill.skillTypes.includes("ComboStacking") &&
		skill.supports.includes("Ailith's Chimes")
	) {
		power.push("Ailith's Chimes");
	}
	if (
		skill.skillTypes.includes("Offering") &&
		skill.supports.includes("Guatelitzi's Ablation")
	) {
		power.push("Guatelitzi's Ablation");
	}
	if (
		lookupNotables(signals, ["Infusion of Power"]).active.length > 0 &&
		skill.skillTypes.includes("GeneratesInfusion")
	) {
		power.push("Infusion of Power");
	}
	return power;
}

function skillFrenzySources(
	skill: ConfigSignalSkill,
	signals: ConfigSignals,
	preset: PresetName,
): string[] {
	const name = skill.name;
	const frenzy: string[] = [];
	if (
		name === "Combat Frenzy" &&
		signals.skills.some(
			(s) =>
				!isRaiseShield(s) &&
				(s.ailments.Freeze > 0 ||
					s.ailments.Electrocute > 0 ||
					s.ailments.Pin > 0),
		)
	) {
		frenzy.push(name);
	}
	if (
		name === "Sniper's Mark" &&
		signals.skills.some((s) => s.critChance > 0)
	) {
		frenzy.push(name);
	}
	if (
		FRENZY_SKILLS_ALWAYS.includes(name) ||
		(preset === "mapping" && FRENZY_SKILLS_MAPPING.includes(name))
	) {
		frenzy.push(name);
	}
	return frenzy;
}

// R-09u: PoB2 raises no CanArmourBreak for Armour Break II / III, so the charges do not wait for it; the bridge
// says which supports break Armour with the skill's own hits.
function skillEnduranceSources(skill: ConfigSignalSkill): string[] {
	const endurance: string[] = [];
	if (skill.name === "Magma Barrier") endurance.push(skill.name);
	if (skill.supports.includes("Perfected Endurance"))
		endurance.push("Perfected Endurance");
	if (isPlayerHitSkill(skill) && skill.hitRate > 0)
		endurance.push(...(skill.breakChargeSupports ?? []));
	return endurance;
}

function isChargeProfusion(support: string): boolean {
	return (
		support === "Charge Profusion" || support.startsWith("Charge Profusion ")
	);
}

// Charge Profusion I adds a charge of the type the skill generates (sup_dex.lua:917,936);
// II also adds one of a random type (sup_dex.lua:947,966-967).
function isSameTypeProfusion(support: string): boolean {
	return support === "Charge Profusion" || support === "Charge Profusion I";
}

// R-09e decision 2: Charge Profusion only adds charges a skill already generates
// (requireSkillTypes GeneratesCharges, sup_dex.lua:921,951), so it counts only on an entry that is
// itself a native source under the preset. Same-type Profusion joins the kinds that entry generates
// (so Resonance rotates it with them); II adds any kind.
function addSkillChargeSources(
	out: Record<ChargeKind, string[]> & { Any: string[] },
	skill: ConfigSignalSkill,
	signals: ConfigSignals,
	preset: PresetName,
): void {
	const own = skillChargeSources(skill, signals, preset);
	const native =
		own.Power.length + own.Frenzy.length + own.Endurance.length > 0 ||
		(preset === "mapping" &&
			UNTYPED_CHARGE_SKILLS_MAPPING.includes(skill.name));
	const profusion = native ? skill.supports.filter(isChargeProfusion) : [];
	const sameType = profusion.filter(isSameTypeProfusion);
	for (const kind of ["Power", "Frenzy", "Endurance"] as const) {
		out[kind].push(...own[kind]);
		if (own[kind].length > 0) out[kind].push(...sameType);
	}
	out.Any.push(...profusion.filter((sup) => !isSameTypeProfusion(sup)));
}

const POWER_CHARGE_UNIQUES = [
	"Voll's Protector",
	"Redflare Conduit",
	"Breath of the Mountains",
];
const FRENZY_CHARGE_UNIQUES = ["Valako's Roar"];

function collectNativeChargeSources(
	signals: ConfigSignals,
	preset: PresetName,
): Record<ChargeKind, string[]> & {
	Any: string[];
	unusedSwap: Record<ChargeKind | "Any", UnusedSwapSource[]>;
} {
	const out: Record<ChargeKind, string[]> & {
		Any: string[];
		unusedSwap: Record<ChargeKind | "Any", UnusedSwapSource[]>;
	} = {
		Any: [],
		Power: [],
		Frenzy: [],
		Endurance: [],
		unusedSwap: { Any: [], Power: [], Frenzy: [], Endurance: [] },
	};
	for (const skill of signals.skills) {
		addSkillChargeSources(out, skill, signals, preset);
	}
	const infusionOfPower = lookupNotables(signals, ["Infusion of Power"]);
	if (
		infusionOfPower.unusedSwap.length > 0 &&
		signals.skills.some((s) => s.skillTypes.includes("GeneratesInfusion"))
	) {
		out.unusedSwap.Power.push(...infusionOfPower.unusedSwap);
	}
	// Unparsed anoint (tree.lua:123873-123890): kept as before (R-09e decision 2).
	const thaumaturgic = lookupNotables(signals, ["Thaumaturgic Generator"]);
	out.Any.push(...thaumaturgic.active);
	out.unusedSwap.Any.push(...thaumaturgic.unusedSwap);
	const powerUniques = lookupUniques(signals, POWER_CHARGE_UNIQUES);
	out.Power.push(...powerUniques.active);
	out.unusedSwap.Power.push(...powerUniques.unusedSwap);
	const frenzyUniques = lookupUniques(signals, FRENZY_CHARGE_UNIQUES);
	out.Frenzy.push(...frenzyUniques.active);
	out.unusedSwap.Frenzy.push(...frenzyUniques.unusedSwap);
	const cranialImpact = lookupNotables(signals, ["Cranial Impact"]);
	out.Endurance.push(...cranialImpact.active);
	out.unusedSwap.Endurance.push(...cranialImpact.unusedSwap);
	return out;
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
			const fedKind = resonance ? RESONANCE_SOURCE[kind] : kind;
			const fed = native[fedKind];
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
			const unusedSwap = [
				...native.unusedSwap[fedKind],
				...native.unusedSwap.Any,
			];
			if (unusedSwap.length > 0) {
				return unusedSwapReview(unusedSwap);
			}
			return null;
		},
	};
}

// R-09i slice C: base durations (poe2db Keywords; PoB2 does not scale enemy Blind/Daze/Maim
// durations and never reads ExposureDuration).
const BLIND_DURATION = 4;
const DAZE_DURATION = 8;
const MAIM_DURATION = 4;
const EXPOSURE_DURATION = 4;

type SkillUptime = { name: string; uptime: number };

// R-09w: PoB2's default attacks, the gems of `SkillGemPlayerDefault*` (Data/Gems.lua).
export const DEFAULT_ATTACKS: readonly string[] = [
	"Bow Shot",
	"Crossbow Shot",
	"Dagger Stab",
	"Grenade",
	"Mace Strike",
	"Quarterstaff Strike",
	"Spear Stab",
	"Spear Throw",
	"Sword Slash",
];

/**
 * R-09w: the highest uptime, and the skill to name for it among those that print the same: no default attack
 * if another does, then the main skill, then the highest unrounded uptime, then the first by name.
 */
function bestUptime(
	measured: readonly SkillUptime[],
	mainName: string,
): SkillUptime | null {
	if (measured.length === 0) return null;
	const top = Math.max(...measured.map((m) => m.uptime));
	const printed = (u: number) => `${Math.round(u * 100)} ${u >= 0.5}`;
	const rank = (name: string) =>
		(DEFAULT_ATTACKS.includes(name) ? 2 : 0) +
		(name === mainName.trim() ? 0 : 1);
	const [named] = measured
		.filter((m) => printed(m.uptime) === printed(top))
		.sort(
			(a, b) =>
				rank(a.name) - rank(b.name) ||
				b.uptime - a.uptime ||
				byteCompare(a.name, b.name),
		);
	return named ? { name: named.name, uptime: top } : null;
}

function evaluateChanceUptime(
	skills: ConfigSignalSkill[],
	mainName: string,
	getChance: (skill: ConfigSignalSkill) => number | undefined,
	duration: number,
	label: string,
): RuleOutcome | null {
	const measured: SkillUptime[] = [];
	let hasSource = false;
	let hasUnmeasured = false;
	for (const skill of skills) {
		const chance = getChance(skill);
		if (typeof chance !== "number" || !Number.isFinite(chance)) {
			hasUnmeasured = true;
			continue;
		}
		if (chance <= 0) continue;
		hasSource = true;
		const name = skill.name.trim();
		if (name.length === 0 || !isPlayerHitSkill(skill)) continue;
		const uptime = hitUptime(skill.hitChance, chance, skill.hitRate, duration);
		measured.push({ name, uptime });
	}
	if (!hasSource) {
		if (hasUnmeasured) {
			return {
				class: 3,
				status: "review",
				source: `${label} not measured (missing skill chance)`,
			};
		}
		return null;
	}
	const best = bestUptime(measured, mainName);
	const unmeasuredNote = hasUnmeasured
		? "; some skills not measured (missing skill chance)"
		: "";
	if (!best) {
		const nonHitNames = matchingSkillNames(skills, (s) => {
			const c = getChance(s);
			return typeof c === "number" && Number.isFinite(c) && c > 0;
		});
		const baseSource =
			nonHitNames.length > 0
				? `${label} uptime 0 % (${nonHitNames.join(", ")}, non-hitting)`
				: `${label} uptime 0 % (non-hitting)`;
		return {
			class: 3,
			status: "review",
			source: `${baseSource}${unmeasuredNote}`,
		};
	}
	const source = `${label} uptime ${Math.round(best.uptime * 100)} % from ${best.name}${unmeasuredNote}`;
	if (best.uptime >= 0.5) {
		return { class: 1, status: "enabled", value: true, source };
	}
	return { class: 3, status: "review", source };
}

function exposureRule(
	key: string,
	flag:
		| "CanApplyFireExposure"
		| "CanApplyColdExposure"
		| "CanApplyLightningExposure",
	chanceKey: "FireExposure" | "ColdExposure" | "LightningExposure",
	element: string,
): Rule {
	return {
		key,
		class: 1,
		evaluate(signals) {
			if (!signals.flags[flag]) return null;
			const outcome = evaluateChanceUptime(
				signals.skills,
				signals.mainSkill.name,
				(skill) => skill.chances?.[chanceKey],
				EXPOSURE_DURATION,
				`${element} Exposure`,
			);
			if (outcome) return outcome;
			return {
				class: 3,
				status: "review",
				source: `${element} Exposure uptime 0 % (${flag}, no skill chance)`,
			};
		},
	};
}

type UptimeAilment = keyof ConfigSignalAilmentDurations;

const percentText = (uptime: number) => `${Math.round(uptime * 100)} %`;

// Uptime (0-1) of an on-hit effect lasting `duration` s: 1 - (1 - p) ^ (hits in duration).
function hitUptime(
	hitChance: number,
	chance: number,
	hitRate: number,
	duration: number,
): number {
	if (
		!Number.isFinite(chance) ||
		!Number.isFinite(hitChance) ||
		!Number.isFinite(hitRate) ||
		!Number.isFinite(duration) ||
		chance <= 0 ||
		hitChance <= 0 ||
		hitRate <= 0 ||
		duration <= 0
	) {
		return 0;
	}
	const p = Math.max(0, Math.min(1, (hitChance / 100) * (chance / 100)));
	return 1 - (1 - p) ** (hitRate * duration);
}

// Blackheart: "25% chance to Intimidate Enemies for 4 seconds on Hit" (ring.lua:75; not parsed by
// PoB2, ModCache.lua:3196). Uptime from the best hitting skill, enabled at >= 0.5 (R-09e decision 8).
const LIFETAP_SUPPORTS = ["Atalui's Bloodletting", "Lifetap"];

// Banner skills matching ConfigOptions.lua:259 (ifSkill list for bannerPlanted / bannerValour).
const BANNER_SKILLS = ["Defiance Banner", "Dread Banner", "War Banner"];

// The player's own hits: an Attack, or a skill typed Damage ("Skill hits", Data/Global.lua:336,
// 342), that is not a buff, mark, aura, herald, minion or totem skill
// (Global.lua:340,341,360,374,387,412,434), whose hitRate is a use rate, not a hit rate.
const NOT_PLAYER_HIT_TYPES = [
	"Aura",
	"Buff",
	"CreatesMinion",
	"Herald",
	"Mark",
	"Minion",
	"SummonsTotem",
];

function isRaiseShield(skill: ConfigSignalSkill): boolean {
	// PoB2 ShieldBlockPlayer, Data/Skills/other.lua:13689, hits only after a block; maintainer
	// ruling 2026-12-14.
	return skill.name.trim() === "Raise Shield";
}

function isPlayerHitSkill(skill: ConfigSignalSkill): boolean {
	if (isRaiseShield(skill)) return false;
	const types = skill.skillTypes;
	return (
		(types.includes("Attack") || types.includes("Damage")) &&
		!NOT_PLAYER_HIT_TYPES.some((t) => types.includes(t))
	);
}

// R-09m: ailment rules skip non-hit types (whose hitRate is a use rate) and Raise Shield, without
// requiring Attack/Damage (Projectile-only Spark, baseFlags.hit skills).
function isAilmentSourceSkill(skill: ConfigSignalSkill): boolean {
	if (isRaiseShield(skill)) return false;
	return !NOT_PLAYER_HIT_TYPES.some((t) => skill.skillTypes.includes(t));
}

const BLACKHEART_INTIMIDATE_CHANCE = 25;
const BLACKHEART_INTIMIDATE_DURATION = 4;

function evaluateBlackheartIntimidate(
	signals: ConfigSignals,
): RuleOutcome | null {
	const blackheart = lookupUniques(signals, ["Blackheart"]);
	if (blackheart.active.length === 0) {
		return blackheart.unusedSwap.length > 0
			? unusedSwapReview(blackheart.unusedSwap)
			: null;
	}
	const measured: SkillUptime[] = [];
	for (const skill of signals.skills) {
		const name = skill.name.trim();
		if (name.length === 0 || !isPlayerHitSkill(skill)) continue;
		const uptime = hitUptime(
			skill.hitChance,
			BLACKHEART_INTIMIDATE_CHANCE,
			skill.hitRate,
			BLACKHEART_INTIMIDATE_DURATION,
		);
		if (uptime <= 0) continue;
		measured.push({ name, uptime });
	}
	const best = bestUptime(measured, signals.mainSkill.name);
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

function bestAilmentUptime(
	skills: readonly ConfigSignalSkill[],
	mainName: string,
	ailment: UptimeAilment,
	chanceOf = (skill: ConfigSignalSkill) => skill.ailments[ailment],
): SkillUptime | null {
	const measured: SkillUptime[] = [];
	for (const skill of skills) {
		if (!isAilmentSourceSkill(skill)) continue;
		const chance = chanceOf(skill);
		if (chance <= 0) continue;
		const name = skill.name.trim();
		if (name.length === 0) continue;
		const uptime = hitUptime(
			skill.hitChance,
			chance,
			skill.hitRate,
			skill.ailmentDurations[ailment],
		);
		measured.push({ name, uptime });
	}
	return bestUptime(measured, mainName);
}

function ailmentOutcome(
	best: SkillUptime | null,
	label: string,
): RuleOutcome | null {
	if (!best) return null;
	const source = `${label} uptime ${percentText(best.uptime)} from ${best.name}`;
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

function evaluateAilmentUptime(
	skills: ConfigSignalSkill[],
	mainName: string,
	ailment: UptimeAilment,
	label: string,
): RuleOutcome | null {
	return ailmentOutcome(bestAilmentUptime(skills, mainName, ailment), label);
}

/** R-09x: follows "Poison uptime 100 % from X" when the box stays off; "uptime to 0 %" or "chance to 76 %" comes after. */
export const POISON_LEFT_OFF =
	", but left off: ticking it lowers this build's own poison ";

const tickedPoison = (skill: ConfigSignalSkill): number =>
	skill.poisonChanceWhenPoisoned ?? skill.ailments.Poison;

/**
 * R-09x: with the box ticked PoB2 (v0.28.1, #3059) gives nothing for "against Enemies that are not Poisoned". So it
 * stays off when that lowers the main skill's own chance to Poison; without that, when no skill would keep the enemy
 * Poisoned with it on.
 */
function evaluatePoisoned(signals: ConfigSignals): RuleOutcome | null {
	const main = signals.mainSkill.name;
	const best = (
		skills: readonly ConfigSignalSkill[],
		chanceOf?: (skill: ConfigSignalSkill) => number,
	) => bestAilmentUptime(skills, main, "Poison", chanceOf);
	const outcome = ailmentOutcome(best(signals.skills), "Poison");
	if (outcome?.status !== "enabled") return outcome;
	const loses = signals.skills.filter(
		(s) => s.name.trim() === main.trim() && tickedPoison(s) < s.ailments.Poison,
	);
	const kept = best(signals.skills, tickedPoison);
	if (loses.length === 0 && kept && kept.uptime >= 0.5)
		return ailmentOutcome(kept, "Poison");
	// A main skill whose rate is no hit rate (R-09m) has no uptime of its own: the row then gives the build's.
	const own = best(loses);
	const shown = own ? loses : signals.skills;
	const before = own ?? best(signals.skills);
	const uptime = percentText(best(shown, tickedPoison)?.uptime ?? 0);
	const left =
		uptime === percentText(before?.uptime ?? 0)
			? `chance to ${Math.round(Math.max(...shown.map(tickedPoison)))} %`
			: `uptime to ${uptime}`;
	return {
		class: 3,
		status: "review",
		source: `${ailmentOutcome(before, "Poison")?.source}${POISON_LEFT_OFF}${left}`,
	};
}

function ailmentRule(key: string, ailment: UptimeAilment, label: string): Rule {
	return {
		key,
		class: 1,
		evaluate(signals) {
			return evaluateAilmentUptime(
				signals.skills,
				signals.mainSkill.name,
				ailment,
				label,
			);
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
				(skill) => isAilmentSourceSkill(skill) && skill.ailments[ailment] > 0,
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

// R-09w: the supports with PoB2's `skill_maximum_number_of_combo_stacks` (sup_dex.lua:1674,1706; sup_str.lua:8873),
// the only source of a Combo maximum.
export const COMBO_MAXIMUM_SUPPORTS: readonly string[] = [
	"Culmination I",
	"Culmination II",
	"Vruun's Inevitability",
];

/** The supports behind the Combo maximum in use: the main skill's when it has one, else any skill's that has it. */
function comboMaximumSupports(signals: ConfigSignals): string[] {
	const holders = signals.skills.filter(
		(s) =>
			s.comboStacksMax > 0 &&
			s.comboStacksMax === signals.maxima.ComboStacksMax,
	);
	const main = holders.filter(
		(s) => s.name.trim() === signals.mainSkill.name.trim(),
	);
	return matchingSupportNames(main.length > 0 ? main : holders, (s) =>
		COMBO_MAXIMUM_SUPPORTS.includes(s),
	);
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
			// PoB2 has no other source of a maximum, so the main skill is only named if a new one appears.
			const name =
				comboMaximumSupports(signals).join(", ") ||
				signals.mainSkill.name.trim();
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
			const witherAway = lookupNotables(signals, ["Wither Away"]);
			if (!signals.flags.CanWither) {
				return witherAway.unusedSwap.length > 0
					? unusedSwapReview(witherAway.unusedSwap)
					: null;
			}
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
			if (witherAway.active.length > 0) {
				return {
					status: "enabled",
					value: 1,
					source: "Withered (1 stack) from Wither Away",
				};
			}
			if (witherAway.unusedSwap.length > 0) {
				return unusedSwapReview(witherAway.unusedSwap);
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
			const uniques = lookupUniques(signals, CRITICAL_WEAKNESS_UNIQUES);
			const sources = [
				...uniques.active,
				...CRITICAL_WEAKNESS_SKILLS.filter((n) => hasSkill(signals, n)),
			].sort(byteCompare);
			if (sources.length > 0) {
				return {
					status: "enabled",
					value: true,
					source: `Critical Weakness from ${sources.join(", ")}`,
				};
			}
			if (uniques.unusedSwap.length > 0) {
				return unusedSwapReview(uniques.unusedSwap);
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
			return evaluateAilmentUptime(
				signals.skills,
				signals.mainSkill.name,
				"Chill",
				"Chill",
			);
		},
	},
	ailmentRule("conditionEnemyBleeding", "Bleed", "Bleed"),
	{ key: "conditionEnemyPoisoned", class: 1, evaluate: evaluatePoisoned },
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
			const anvilsWeight = lookupNotables(signals, ["Anvil's Weight"]);
			const named = (
				skills: string[],
				supports: string[],
				from: ConfigSignalSkill[] = signals.skills,
			) =>
				[
					...new Set([
						...matchingSkillNames(from, (s) => skills.includes(s.name.trim())),
						...matchingSupportNames(from, (s) => supports.includes(s)),
					]),
				].sort(byteCompare);
			const namedIncidental = () =>
				[
					...new Set([
						...named(ARMOUR_BREAK_INCIDENTAL, ARMOUR_BREAK_INCIDENTAL),
						...named(
							ARMOUR_BREAK_AFTER_EVENT,
							ARMOUR_BREAK_AFTER_EVENT,
							signals.skills.filter((s) => s.hitRate > 0),
						),
					]),
				].sort(byteCompare);
			// R-09t: PoB2 raises no flag for it, so it does not wait for one.
			const sandblast = erodingSandblast(signals);
			if (!signals.flags.CanArmourBreak && sandblast.length === 0) {
				return (
					unflaggedArmourBreak(
						named(ARMOUR_BREAK_SKILLS, ARMOUR_BREAK_SUPPORTS),
						namedIncidental(),
					) ??
					(anvilsWeight.unusedSwap.length > 0
						? unusedSwapReview(anvilsWeight.unusedSwap)
						: null)
				);
			}
			const uniques = lookupUniques(signals, ARMOUR_BREAK_UNIQUES);
			const dedicated = [
				...named(ARMOUR_BREAK_SKILLS, ARMOUR_BREAK_SUPPORTS),
				...sandblast,
				...uniques.active,
			].sort(byteCompare);
			if (dedicated.length > 0) {
				return {
					status: "enabled",
					value: true,
					source: `Armour Break from ${dedicated.join(", ")}`,
				};
			}
			const incidental = [...namedIncidental(), ...anvilsWeight.active].sort(
				byteCompare,
			);
			const unusedSwap = [...uniques.unusedSwap, ...anvilsWeight.unusedSwap];
			if (incidental.length > 0) {
				const base = incidentalArmourBreak(incidental);
				return {
					class: 3,
					status: "review",
					source:
						unusedSwap.length > 0
							? `${base}; ${unusedSwapText(unusedSwap)}`
							: base,
				};
			}
			if (unusedSwap.length > 0) {
				return unusedSwapReview(unusedSwap);
			}
			const boosters = named([], ARMOUR_BREAK_BOOSTERS);
			return {
				class: 3,
				status: "review",
				source:
					boosters.length > 0
						? onlyBoosters(boosters)
						: "Armour Break from an unlisted source (CanArmourBreak)",
			};
		},
	},
	exposureRule(
		"conditionEnemyFireExposure",
		"CanApplyFireExposure",
		"FireExposure",
		"Fire",
	),
	exposureRule(
		"conditionEnemyColdExposure",
		"CanApplyColdExposure",
		"ColdExposure",
		"Cold",
	),
	exposureRule(
		"conditionEnemyLightningExposure",
		"CanApplyLightningExposure",
		"LightningExposure",
		"Lightning",
	),
	{
		key: "buffOnslaught",
		class: 1,
		evaluate(signals) {
			const uniques = lookupUniques(signals, ["The Fall of the Axe"]);
			if (uniques.active.length > 0) {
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
			if (uniques.unusedSwap.length > 0) {
				return unusedSwapReview(uniques.unusedSwap);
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
			return evaluateChanceUptime(
				signals.skills,
				signals.mainSkill.name,
				(skill) => skill.chances?.Blind,
				BLIND_DURATION,
				"Blind",
			);
		},
	},
	{
		key: "conditionEnemyDazed",
		class: 1,
		evaluate(signals) {
			return evaluateChanceUptime(
				signals.skills,
				signals.mainSkill.name,
				(skill) => skill.chances?.Daze,
				DAZE_DURATION,
				"Daze",
			);
		},
	},
	{
		key: "conditionImpaledRecently",
		class: 1,
		evaluate(signals) {
			const names = matchingSkillNames(
				signals.skills,
				(skill) =>
					(skill.chances?.Impale ?? 0) > 0 || skill.supports.includes("Impale"),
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
			return evaluateChanceUptime(
				signals.skills,
				signals.mainSkill.name,
				(skill) => (skill.supports.includes("Maim") ? 100 : 0),
				MAIM_DURATION,
				"Maim",
			);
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
			if (PRESETS[preset].enemyIsBoss === "None") {
				return null;
			}
			const notables = lookupNotables(signals, ["Predatory Instinct"]);
			if (notables.active.length > 0) {
				return {
					status: "enabled",
					value: true,
					source: "Open Weakness from Predatory Instinct",
				};
			}
			if (notables.unusedSwap.length > 0) {
				return unusedSwapReview(notables.unusedSwap);
			}
			return null;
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
			const es = signals.maxima.EnergyShield;
			if (es <= 0 || hasKeystone(signals, "Eldritch Battery")) {
				return null;
			}
			const life = Math.max(0, signals.maxima.Life ?? 0);
			const share = es / (life + es);
			if (share < 0.25) {
				const pct = share * 100;
				const rounded = Math.round(pct);
				const pctText =
					rounded < 25
						? String(rounded)
						: (Math.round(pct * 10) / 10 < 25
								? Math.round(pct * 10) / 10
								: Math.floor(pct * 10) / 10
							).toFixed(1);
				return {
					status: "review",
					source: `Energy Shield is ${pctText} % of Life + Energy Shield (under 25 %)`,
				};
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
		// ConfigOptions.lua:918 (ifCond "Lifetap"); supports of the Lifetap gem family: Lifetap
		// (sup_str.lua:5023) and Atalui's Bloodletting (sup_str.lua:463,470).
		key: "buffLifetap",
		class: 1,
		evaluate(signals) {
			const names = matchingSupportNames(signals.skills, (s) =>
				LIFETAP_SUPPORTS.includes(s),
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
	// --- R-09h slice B: Banners (ConfigOptions.lua:259-265; CalcSetup.lua:981) ---
	{
		key: "bannerPlanted",
		class: 1,
		evaluate(signals) {
			const banners = matchingSkillNames(signals.skills, (s) =>
				BANNER_SKILLS.includes(s.name),
			);
			if (banners.length === 0) return null;
			return {
				status: "enabled",
				value: true,
				source: `Planted Banner (${banners.join(", ")})`,
			};
		},
	},
	{
		key: "bannerValour",
		class: 1,
		evaluate(signals) {
			const banners = matchingSkillNames(signals.skills, (s) =>
				BANNER_SKILLS.includes(s.name),
			);
			const maxValour = signals.maxima.MaximumValour ?? 0;
			if (banners.length === 0 || maxValour <= 0) return null;
			return {
				status: "enabled",
				value: maxValour,
				source: `Maximum Valour from ${banners.join(", ")}`,
			};
		},
	},
];
