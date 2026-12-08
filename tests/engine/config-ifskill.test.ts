import { describe, expect, test } from "vitest";

// R-11d: which skill a config option belongs to comes from PoB's own ConfigOptions.lua at the pin
// (`ifSkill = "X"` or `ifSkill = { "A", "B" }`), never from a hand list. Values read by Claude from
// runtime/pob2/src/Modules/ConfigOptions.lua at 601768b on 2026-12-04 (lines 749, 260).

describe("config option -> skill map from PoB (R-11d)", () => {
	test("[R-11] loadConfigIfSkill reads single and list ifSkill from the pinned ConfigOptions.lua", async () => {
		const path = "../../src/config/ifskill.ts";
		const mod = (await import(/* @vite-ignore */ path)) as {
			loadConfigIfSkill: () => Map<string, string[]>;
		};
		const map = mod.loadConfigIfSkill();
		expect(map.get("windDancerStacks")).toEqual(["Wind Dancer"]);
		expect(map.get("bannerPlanted")).toEqual([
			"Dread Banner",
			"War Banner",
			"Defiance Banner",
		]);
		// An option with no ifSkill has no entry.
		expect(map.has("enemyIsBoss")).toBe(false);
	});
});
