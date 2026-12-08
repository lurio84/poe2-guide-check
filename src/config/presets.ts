export type PresetName = "pinnacle-boss" | "mapping";

/** Default scenario preset for the CLI and the MCP compare_builds tool (R-10c). */
export const DEFAULT_PRESET: PresetName = "pinnacle-boss";

export type PresetConfig = Record<string, string | number | boolean>;

export type ConfigBatchMutation = {
	kind: "configBatch";
	values: PresetConfig;
	flasksAndCharms: "all";
};

export const PRESETS: Record<PresetName, PresetConfig> = {
	"pinnacle-boss": {
		enemyIsBoss: "Pinnacle",
		multiplierNearbyEnemies: 1,
		multiplierNearbyRareOrUniqueEnemies: 1,
		conditionEnemyIsolated: true,
		conditionKilledRecently: false,
		conditionSurrounded: false,
	},
	mapping: {
		enemyIsBoss: "None",
		multiplierNearbyEnemies: 5,
		multiplierNearbyRareOrUniqueEnemies: 1,
		conditionEnemyIsolated: false,
		conditionKilledRecently: true,
		conditionSurrounded: true,
	},
};

export function presetMutation(name: PresetName): ConfigBatchMutation {
	return {
		kind: "configBatch",
		values: { ...PRESETS[name] },
		flasksAndCharms: "all",
	};
}
