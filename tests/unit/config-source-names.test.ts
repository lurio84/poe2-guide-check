import { describe, expect, test } from "vitest";
import {
	evaluateRealisticConfig,
	sourcesInBoth,
} from "../../src/config/evaluate.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";

// R-09w (spec/R-09.md): the name in a rule's source text is the thing that gives the condition.
type Skill = {
	name: string;
	supports?: string[];
	comboStacksMax?: number;
	hitRate?: number;
	shock?: number;
	blind?: number;
	skillTypes?: string[];
};
const signals = (
	main: string,
	skills: Skill[],
	over: { uniques?: string[]; notables?: string[]; keystones?: string[] } = {},
) =>
	({
		mainSkill: { name: main, skillTypes: ["ComboStacking"] },
		passives: {
			keystones: over.keystones ?? [],
			notables: (over.notables ?? []).map((name) => ({ name, weaponSet: 0 })),
		},
		uniques: (over.uniques ?? []).map((name) => ({
			name,
			slot: "Ring 1",
			weaponSet: 0,
		})),
		flags: {},
		maxima: {
			ComboStacksMax: Math.max(0, ...skills.map((s) => s.comboStacksMax ?? 0)),
		},
		skills: skills.map((s) => ({
			name: s.name,
			group: 1,
			weaponSet: 1,
			skillTypes: s.skillTypes ?? ["Attack", "Damage"],
			supports: s.supports ?? [],
			ailments: { Shock: s.shock ?? 0 },
			ailmentDurations: { Shock: 8 },
			chances: { Blind: s.blind ?? 0 },
			critChance: 0,
			speed: 1,
			hitChance: 100,
			hitRate: s.hitRate ?? 1,
			comboStacksMax: s.comboStacksMax ?? 0,
		})),
	}) as unknown as ConfigSignals;
const sourceOf = (key: string, s: ConfigSignals) =>
	evaluateRealisticConfig(s, "pinnacle-boss", {
		input: {},
		customMods: [],
	}).rows.find((r) => r.key === key)?.source;

describe("what a condition's source names (R-09w)", () => {
	test("[R-09w] Combo: the support that sets the maximum, not the main skill that has none", () => {
		const skills = [
			{ name: "Tempest Bell", supports: ["Heft"] },
			{
				name: "Shade Dash",
				supports: ["Culmination II", "Heft"],
				comboStacksMax: 10,
			},
		];
		expect(sourceOf("multiplierCombo", signals("Tempest Bell", skills))).toBe(
			"Combo stacking (Culmination II)",
		);
	});

	test("[R-09w] Combo: the main skill's own support before another skill's with the same maximum", () => {
		const skills = [
			{
				name: "Shade Dash",
				supports: ["Vruun's Inevitability"],
				comboStacksMax: 10,
			},
			{ name: "Rend", supports: ["Culmination II"], comboStacksMax: 10 },
		];
		expect(sourceOf("multiplierCombo", signals("Rend", skills))).toBe(
			"Combo stacking (Culmination II)",
		);
	});

	test("[R-09w] Combo: the main skill when no known support sets the maximum", () => {
		const skills = [{ name: "Rend", comboStacksMax: 10 }];
		expect(sourceOf("multiplierCombo", signals("Rend", skills))).toBe(
			"Combo stacking (Rend)",
		);
	});

	test("[R-09w] equal uptime: the main skill, then another skill, never a default attack", () => {
		const shocks = [
			{ name: "Bow Shot", shock: 100 },
			{ name: "Frost Bomb", shock: 100 },
			{ name: "Ice Shot", shock: 100 },
		];
		const key = "conditionEnemyShocked";
		expect(sourceOf(key, signals("Ice Shot", shocks))).toBe(
			"Shock uptime 100 % from Ice Shot",
		);
		expect(sourceOf(key, signals("Rend", shocks))).toBe(
			"Shock uptime 100 % from Frost Bomb",
		);
		expect(sourceOf(key, signals("Bow Shot", shocks))).toBe(
			"Shock uptime 100 % from Frost Bomb",
		);
		expect(sourceOf(key, signals("Bow Shot", shocks.slice(0, 1)))).toBe(
			"Shock uptime 100 % from Bow Shot",
		);
	});

	test("[R-09w] equal means the same printed number; a higher one is still named", () => {
		const key = "conditionEnemyShocked";
		// 1 - 0.4^8 = 99.93 %, 1 - 0.5^8 = 99.61 %: both print 100 %.
		expect(
			sourceOf(
				key,
				signals("Ice Shot", [
					{ name: "Bow Shot", shock: 60 },
					{ name: "Ice Shot", shock: 50 },
				]),
			),
		).toBe("Shock uptime 100 % from Ice Shot");
		expect(
			sourceOf(
				key,
				signals("Ice Shot", [
					{ name: "Bow Shot", shock: 60 },
					{ name: "Ice Shot", shock: 10 },
				]),
			),
		).toBe("Shock uptime 100 % from Bow Shot");
	});

	test("[R-09w] neither is the main skill: the higher unrounded uptime, whatever the name", () => {
		expect(
			sourceOf(
				"conditionEnemyShocked",
				signals("Rend", [
					{ name: "Frost Bomb", shock: 50 },
					{ name: "Ice Shot", shock: 60 },
				]),
			),
		).toBe("Shock uptime 100 % from Ice Shot");
	});

	test("[R-09w] the same order for effects by chance on hit and for Blackheart", () => {
		const skills = [
			{ name: "Bow Shot", blind: 100 },
			{ name: "Frost Bomb", blind: 100 },
			{ name: "Ice Shot", blind: 100 },
		];
		expect(
			sourceOf("conditionEnemyBlinded", signals("Ice Shot", skills)),
		).toContain("from Ice Shot");
		expect(
			sourceOf(
				"conditionEnemyIntimidated",
				signals("Ice Shot", skills, { uniques: ["Blackheart"] }),
			),
		).toContain("from Blackheart (Ice Shot)");
	});

	test("[R-09w] sourcesInBoth: the names both builds hold, of those the rows give", () => {
		const row = (source: string) => ({
			key: "k",
			class: 1 as const,
			status: "enabled" as const,
			source,
		});
		const a = signals(
			"Rend",
			[{ name: "Rend", supports: ["Culmination II", "Heft"] }],
			{ uniques: ["Blackheart"], notables: ["Wither Away"] },
		);
		const b = signals(
			"Rend",
			[{ name: "Rend", supports: ["Culmination II", "Heft"] }],
			{ uniques: ["Blackheart"] },
		);
		expect(
			sourcesInBoth(
				a,
				b,
				[
					"Combo stacking (Culmination II)",
					"Shock uptime 100 % from Rend",
					"Intimidate uptime 90 % from Blackheart (Rend)",
					"Withered from Wither Away",
				].map(row),
			),
		).toEqual(["Blackheart", "Culmination II", "Rend"]);
	});
});
