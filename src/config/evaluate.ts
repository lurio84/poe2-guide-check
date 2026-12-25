import type { PresetConfig, PresetName } from "./presets.ts";
import { PRESETS } from "./presets.ts";
import type { EvaluateBuildInput, Rule, RuleOutcome } from "./rules.ts";
import { byteCompare, RULES } from "./rules.ts";
import type { ConfigSignalSkill, ConfigSignals } from "./signals.ts";

export type { EvaluateBuildInput, Rule, RuleOutcome };
export { RULES };

export type RuleRow = {
	key: string;
	class: 1 | 3;
	status: "enabled" | "review" | "not evaluated";
	source: string;
};

function errorMessage(err: unknown): string {
	if (err instanceof Error && err.message.length > 0) {
		return err.message;
	}
	const text = String(err);
	return text.length > 0 ? text : "Rule evaluation failed";
}

function evaluateRule(
	rule: Rule,
	signals: ConfigSignals,
	preset: PresetName,
	build: EvaluateBuildInput,
	values: PresetConfig,
	rows: RuleRow[],
): void {
	let outcome: RuleOutcome | null | undefined;
	try {
		outcome = rule.evaluate(signals, preset, build);
	} catch (err) {
		rows.push({
			key: rule.key,
			class: rule.class,
			status: "not evaluated",
			source: errorMessage(err),
		});
		return;
	}

	if (!outcome) return;

	const rowClass = outcome.class ?? rule.class;
	if (rowClass === 1 && outcome.status === "enabled") {
		values[rule.key] = outcome.value;
		rows.push({
			key: rule.key,
			class: 1,
			status: "enabled",
			source: outcome.source,
		});
		return;
	}

	rows.push({
		key: rule.key,
		class: 3,
		status: "review",
		source: outcome.source,
	});
}

// Values both the realistic profile and the PoB-default floor start from, on top of the preset.
// DisableEHPGainOnBlock (ConfigOptions.lua:200, read at CalcDefence.lua:3261,3296): R-09e decision 7.
const BASE_VALUES: PresetConfig = { DisableEHPGainOnBlock: true };

function baseValues(preset: PresetName): PresetConfig {
	return { ...PRESETS[preset], ...BASE_VALUES };
}

function sortConfigKeys(input: PresetConfig): PresetConfig {
	const sorted: PresetConfig = {};
	for (const key of Object.keys(input).sort(byteCompare)) {
		const val = input[key];
		if (val !== undefined) {
			sorted[key] = val;
		}
	}
	return sorted;
}

// R-09q: no quest keys here. Since PoB2 v0.27.0 (#2951/#2970) quest rewards are 1_0 tree nodes,
// allocated by the profile mutation (`configBatch` questNodes), not config values.
export function pobDefaultConfig(preset: PresetName): PresetConfig {
	return sortConfigKeys(baseValues(preset));
}

// R-09j: the two rules that read `mainSkill`; an unresolved aligned main skill gives them no value.
const ALIGNED_MAIN_KEYS: ReadonlySet<string> = new Set([
	"multiplierCombo",
	"flameWallAddedDamage",
]);

type AlignedMain = NonNullable<EvaluateBuildInput["alignedMain"]>;

function largestComboStacksMax(signals: ConfigSignals): number {
	let max = 0;
	for (const skill of signals.skills) {
		if (skill.comboStacksMax > max) max = skill.comboStacksMax;
	}
	return max;
}

// R-09j: the skills[] entry with the aligned group and trimmed gem name. A non-string gem is
// unresolved. R-17m: when the aligned skill index is known, the entry with that index (and name) is
// the one; otherwise, among duplicate (group, name) entries, the one with the larger comboStacksMax
// wins, first in skills[] order on a tie.
function findAlignedSkill(
	signals: ConfigSignals,
	aligned: AlignedMain,
): ConfigSignalSkill | undefined {
	const rawGem: unknown = aligned.gem;
	if (typeof rawGem !== "string") return undefined;
	const gem = rawGem.trim();
	if (aligned.skill !== undefined) {
		const exact = signals.skills.find(
			(s) =>
				s.group === aligned.group &&
				s.skill === aligned.skill &&
				s.name.trim() === gem,
		);
		if (exact !== undefined) return exact;
	}
	let best: ConfigSignalSkill | undefined;
	for (const s of signals.skills) {
		if (s.group !== aligned.group || s.name.trim() !== gem) continue;
		if (best === undefined || s.comboStacksMax > best.comboStacksMax) best = s;
	}
	return best;
}

// R-09j resolved: the aligned skill's name and types, and its own combo maximum, else the largest
// over skills[] (the bridge's main-skill fallback, lua/config-signals.lua:364-377).
function resolveAlignedMain(
	signals: ConfigSignals,
	aligned: AlignedMain,
): ConfigSignals | undefined {
	const skill = findAlignedSkill(signals, aligned);
	if (skill === undefined) return undefined;
	const own = skill.comboStacksMax;
	return {
		...signals,
		mainSkill: { name: skill.name, skillTypes: skill.skillTypes },
		maxima: {
			...signals.maxima,
			ComboStacksMax: own > 0 ? own : largestComboStacksMax(signals),
		},
	};
}

// R-09j unresolved: a review row naming the aligned gem and group when the rule could fire for it;
// the saved main skill is never read.
function unresolvedAlignedOutcome(
	key: string,
	signals: ConfigSignals,
	aligned: AlignedMain,
): RuleOutcome | null {
	const where = `aligned main skill ${String(aligned.gem).trim()} (group ${aligned.group}) not found among the guide's skills`;
	if (key === "multiplierCombo") {
		// Either half of the evidence on the remaining skills is enough (spec R-09j, amended).
		const canCombo =
			signals.skills.some((s) => s.skillTypes.includes("ComboStacking")) ||
			largestComboStacksMax(signals) > 0;
		return canCombo
			? { status: "review", source: `Combo stacking: ${where}` }
			: null;
	}
	return signals.skills.some((s) => s.name === "Flame Wall")
		? { status: "review", source: `Flame Wall: ${where}` }
		: null;
}

function rulesForBuild(
	signals: ConfigSignals,
	build: EvaluateBuildInput,
): { ruleSignals: ConfigSignals; rules: readonly Rule[] } {
	const aligned = build.alignedMain;
	if (aligned === undefined) return { ruleSignals: signals, rules: RULES };
	const resolved = resolveAlignedMain(signals, aligned);
	if (resolved !== undefined) return { ruleSignals: resolved, rules: RULES };
	const rules = RULES.map((rule) =>
		ALIGNED_MAIN_KEYS.has(rule.key)
			? {
					...rule,
					evaluate: (s: ConfigSignals) =>
						unresolvedAlignedOutcome(rule.key, s, aligned),
				}
			: rule,
	);
	return { ruleSignals: signals, rules };
}

export function evaluateRealisticConfig(
	signals: ConfigSignals,
	preset: PresetName,
	build: EvaluateBuildInput,
): { values: PresetConfig; rows: RuleRow[] } {
	const rawValues = baseValues(preset);
	const rows: RuleRow[] = [];

	const { ruleSignals, rules } = rulesForBuild(signals, build);
	for (const rule of rules) {
		evaluateRule(rule, ruleSignals, preset, build, rawValues, rows);
	}

	for (const line of build.customMods) {
		rows.push({
			key: "customMods",
			class: 3,
			status: "review",
			source: `Custom modifier: ${line}`,
		});
	}

	return { values: sortConfigKeys(rawValues), rows };
}

/** R-09w: every gem, item and passive name of a build that a rule's source text can give. */
function namesOf(signals: ConfigSignals): Set<string> {
	return new Set([
		...signals.skills.flatMap((s) => [s.name.trim(), ...s.supports]),
		...signals.uniques.map((u) => u.name),
		...signals.passives.keystones,
		...signals.passives.notables.map((n) => n.name),
	]);
}

/** R-09w: the names in the rows' source texts that both builds hold, sorted. */
export function sourcesInBoth(
	guide: ConfigSignals,
	user: ConfigSignals,
	rows: readonly RuleRow[],
): string[] {
	const theirs = namesOf(user);
	const text = rows.map((r) => r.source).join("\n");
	return [...namesOf(guide)]
		.filter((n) => n !== "" && theirs.has(n) && text.includes(n))
		.sort(byteCompare);
}
