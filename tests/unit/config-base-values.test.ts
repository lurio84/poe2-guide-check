import { describe, expect, test } from "vitest";
import { pobDefaultConfig } from "../../src/config/evaluate.ts";
import { PRESETS } from "../../src/config/presets.ts";

// R-09e decision 7 (spec/R-09.md "R-09e slice A"): DisableEHPGainOnBlock is set in the PoB-default
// floor too (ConfigOptions.lua:200), so both profiles skip EHP gained on block; PRESETS stay as they are.
describe("R-09e base values", () => {
	test("[R-09e] pobDefaultConfig sets DisableEHPGainOnBlock on both presets, PRESETS unchanged", () => {
		for (const preset of ["pinnacle-boss", "mapping"] as const) {
			expect(pobDefaultConfig(preset, {}).DisableEHPGainOnBlock).toBe(true);
			expect("DisableEHPGainOnBlock" in PRESETS[preset]).toBe(false);
		}
	});
});
