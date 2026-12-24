import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";

// R-09s (spec/R-09.md): what a support named in the Armour Broken rule does, by PoB2's own text at fe64d19.
// Mark for Death I / II (Data/Skills/sup_str.lua:5440, :5475): "Targets Marked by Supported Skills take 30 % /
// 40 % increased Armour Break". Armour Break, the first tier (:200): an Endurance Charge "when Fully Breaking
// target Armour". Neither breaks Armour itself.
const armourBroken = (skills: { name: string; supports: string[] }[]) => {
	const { values, rows } = evaluateRealisticConfig(
		{
			mainSkill: { name: "Default Attack", skillTypes: [] },
			passives: { keystones: [], notables: [] },
			uniques: [],
			flags: { CanArmourBreak: true },
			maxima: {},
			skills: skills.map((s) => ({
				...s,
				group: 1,
				weaponSet: 1,
				skillTypes: [],
				ailments: {},
				ailmentDurations: {},
				chances: {},
			})),
		} as unknown as ConfigSignals,
		"pinnacle-boss",
		{ input: {}, customMods: [] },
	);
	return {
		value: values.conditionEnemyArmourBroken,
		row: rows.find((r) => r.key === "conditionEnemyArmourBroken"),
	};
};

describe("supports that only strengthen Armour Break (R-09s)", () => {
	test.fails("[R-09s] Mark for Death alone is a review row that says it breaks nothing", () => {
		for (const name of ["Mark for Death I", "Mark for Death II"]) {
			expect(
				armourBroken([{ name: "Sniper's Mark", supports: [name] }]),
			).toEqual({
				value: undefined,
				row: {
					key: "conditionEnemyArmourBroken",
					class: 3,
					status: "review",
					source: `${name} makes Armour Break stronger but breaks no Armour; no source that does was recognised`,
				},
			});
		}
	});

	test("[R-09s] a real source next to it still enables, and is the one named", () => {
		const { value, row } = armourBroken([
			{ name: "Sniper's Mark", supports: ["Mark for Death II"] },
			{ name: "Armour Breaker", supports: [] },
		]);
		expect(value).toBe(true);
		expect(row?.source).toBe("Armour Break from Armour Breaker");
	});

	test("[R-09s] the first Armour Break tier is no source", () => {
		const { value, row } = armourBroken([
			{ name: "Boneshatter", supports: ["Armour Break"] },
		]);
		expect(value).toBeUndefined();
		expect(row?.status).toBe("review");
	});
});
