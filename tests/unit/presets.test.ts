import { describe, expect, test } from "vitest";
import { PRESETS, presetMutation } from "../../src/config/presets.ts";

// R-10a: the preset maps are the single source of the values (spec/R-10.md).
describe("scenario presets (R-10)", () => {
	test("[R-10] pinnacle-boss exact map", () => {
		expect(PRESETS["pinnacle-boss"]).toEqual({
			enemyIsBoss: "Pinnacle",
			multiplierNearbyEnemies: 1,
			multiplierNearbyRareOrUniqueEnemies: 1,
			conditionEnemyIsolated: true,
			conditionKilledRecently: false,
			conditionSurrounded: false,
		});
	});
	test("[R-10] mapping exact map", () => {
		expect(PRESETS.mapping).toEqual({
			enemyIsBoss: "None",
			multiplierNearbyEnemies: 5,
			multiplierNearbyRareOrUniqueEnemies: 1,
			conditionEnemyIsolated: false,
			conditionKilledRecently: true,
			conditionSurrounded: true,
		});
	});
	test("[R-10] presetMutation is one configBatch with all flasks and charms on", () => {
		for (const name of ["pinnacle-boss", "mapping"] as const) {
			expect(presetMutation(name)).toEqual({
				kind: "configBatch",
				values: PRESETS[name],
				flasksAndCharms: "all",
			});
		}
	});
	test("[R-10] presetMutation returns a copy, so editing it leaves PRESETS unchanged", () => {
		const m = presetMutation("mapping") as { values: Record<string, unknown> };
		m.values.multiplierNearbyEnemies = 99;
		expect(PRESETS.mapping.multiplierNearbyEnemies).toBe(5);
	});
});
