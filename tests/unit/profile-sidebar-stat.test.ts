import { describe, expect, test } from "vitest";
import { profileTotalsFromOutput } from "../../src/compare/report.ts";
import { sidebarDpsValue } from "../../src/compare/sidebar-stat.ts";

// R-17p (spec/R-17.md): profile DPS figures are read as the ranked rows read dpsStat, i.e. lua/bridge.lua
// sidebarPowerValue = PoB2 GetFromOutput (player + Minion.<stat>) with the FullDPS fallback.

describe("[R-17p] profile figures read dpsStat as the ranked rows do", () => {
	test("minion main skill: TotalDPS, CombinedDPS and AverageDamage add the minion's value", () => {
		const t = profileTotalsFromOutput(
			{
				CombinedDPS: 100,
				TotalDPS: 80,
				AverageDamage: 50,
				"Minion.CombinedDPS": 1000,
				"Minion.TotalDPS": 900,
				"Minion.AverageDamage": 400,
			},
			5000,
		);
		expect(t.sidebar.TotalDPS).toBe(980);
		expect(t.sidebar.CombinedDPS).toBe(1100);
		expect(t.sidebar.AverageDamage).toBe(450);
		// "none" keeps the player's CombinedDPS as before
		expect(t.CombinedDPS).toBe(100);
		expect(t.TotalEHP).toBe(5000);
	});

	test("pure-minion skill (player output 0) does not read 0", () => {
		const out = { CombinedDPS: 0, TotalDPS: 0, "Minion.TotalDPS": 1234 };
		expect(sidebarDpsValue(out, "TotalDPS")).toBe(1234);
	});

	test("no minion: player value only", () => {
		expect(sidebarDpsValue({ TotalDPS: 77 }, "TotalDPS")).toBe(77);
	});

	test("FullDPS with no skill in Full DPS (SkillDPS empty, FullDPS 0) falls back to CombinedDPS + Minion.CombinedDPS", () => {
		const base = { FullDPS: 0, CombinedDPS: 300, "Minion.CombinedDPS": 20 };
		expect(sidebarDpsValue({ ...base, SkillDPS: {} }, "FullDPS")).toBe(320);
		expect(sidebarDpsValue({ ...base, SkillDPS: [] }, "FullDPS")).toBe(320);
		expect(sidebarDpsValue(base, "FullDPS")).toBe(320);
		expect(
			profileTotalsFromOutput({ ...base, SkillDPS: {} }, 1).sidebar.FullDPS,
		).toBe(320);
	});

	test("FullDPS with skills in Full DPS reads FullDPS as is (no minion added)", () => {
		const out = {
			FullDPS: 5000,
			CombinedDPS: 300,
			"Minion.CombinedDPS": 20,
			SkillDPS: [{ name: "Ice Shot", dps: 5000, count: 1 }],
		};
		expect(sidebarDpsValue(out, "FullDPS")).toBe(5000);
	});
});
