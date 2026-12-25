import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";

// R-09v (spec/R-09.md): six gems that break Armour by PoB2's own text, each only when something else happens
// first: Molten Blast (an Ignite), Shattering Parry (a Parry), Brittle Armour (a Freeze), Rending Apex (a Final
// Strike), Undermine (a Maim it consumes), Breaking Pin (a Pinned enemy).
const armourBroken = (
	skill: { name: string; supports?: string[]; hitRate?: number },
	canArmourBreak: boolean,
	more: { name: string; supports?: string[] }[] = [],
) => {
	const { values, rows } = evaluateRealisticConfig(
		{
			mainSkill: { name: "Default Attack", skillTypes: [] },
			passives: { keystones: [], notables: [] },
			uniques: [],
			flags: { CanArmourBreak: canArmourBreak },
			maxima: {},
			skills: [skill, ...more].map((s) => ({
				supports: [],
				hitRate: 1,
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
const review = (name: string) => ({
	value: undefined,
	row: {
		key: "conditionEnemyArmourBroken",
		class: 3,
		status: "review",
		source: `Armour Break only from incidental sources (${name})`,
	},
});

describe("gems that break Armour only after something else (R-09v)", () => {
	test("[R-09v] each is a review row that names it, with and without PoB2's flag, never a value", () => {
		for (const flag of [false, true]) {
			expect(armourBroken({ name: "Molten Blast" }, flag)).toEqual(
				review("Molten Blast"),
			);
			for (const name of [
				"Shattering Parry",
				"Brittle Armour",
				"Rending Apex",
				"Undermine",
				"Breaking Pin",
			])
				expect(
					armourBroken({ name: "Parry", supports: [name] }, flag),
					name,
				).toEqual(review(name));
		}
	});

	test("[R-09v] no row from a skill the weapon in hand cannot use", () => {
		expect(
			armourBroken({ name: "Molten Blast", hitRate: 0 }, false).row,
		).toBeUndefined();
		expect(
			armourBroken(
				{ name: "Parry", supports: ["Shattering Parry"], hitRate: 0 },
				false,
			).row,
		).toBeUndefined();
	});

	test("[R-09v] a dedicated source beside it still decides", () => {
		expect(
			armourBroken({ name: "Molten Blast" }, true, [
				{ name: "Armour Breaker" },
			]),
		).toMatchObject({
			value: true,
			row: { source: "Armour Break from Armour Breaker" },
		});
	});
});
