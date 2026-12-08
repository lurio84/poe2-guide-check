import type { PresetConfig, PresetName } from "./presets.ts";
import { PRESETS } from "./presets.ts";
import type { EvaluateBuildInput, Rule, RuleOutcome } from "./rules.ts";
import {
	BRANCHING_QUEST_VARS,
	byteCompare,
	FIXED_QUEST_VARS,
	RULES,
} from "./rules.ts";
import type { ConfigSignals } from "./signals.ts";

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

function applyQuestRewards(
	target: PresetConfig,
	buildInput: PresetConfig,
): void {
	for (const key of FIXED_QUEST_VARS) {
		target[key] = true;
	}
	for (const key of BRANCHING_QUEST_VARS) {
		if (!Object.hasOwn(buildInput, key)) continue;
		const val = buildInput[key];
		if (val !== undefined) {
			target[key] = val;
		}
	}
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

export function pobDefaultConfig(
	preset: PresetName,
	buildInput: PresetConfig,
): PresetConfig {
	const rawValues = baseValues(preset);
	applyQuestRewards(rawValues, buildInput);
	return sortConfigKeys(rawValues);
}

export function evaluateRealisticConfig(
	signals: ConfigSignals,
	preset: PresetName,
	build: EvaluateBuildInput,
): { values: PresetConfig; rows: RuleRow[] } {
	const rawValues = baseValues(preset);
	const rows: RuleRow[] = [];

	applyQuestRewards(rawValues, build.input);

	for (const rule of RULES) {
		evaluateRule(rule, signals, preset, build, rawValues, rows);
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
