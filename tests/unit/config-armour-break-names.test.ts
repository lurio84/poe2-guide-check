import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";

// R-09s (spec/R-09.md): what a support named in the Armour Broken rule does, by PoB2's own text at fe64d19.
// Mark for Death I / II (Data/Skills/sup_str.lua:5440, :5475): "Targets Marked by Supported Skills take 30 % /
// 40 % increased Armour Break". Armour Break, the first tier (:200): an Endurance Charge "when Fully Breaking
// target Armour". Neither breaks Armour itself.
const armourBroken = (
	skills: { name: string; supports: string[]; hitRate?: number }[],
	canArmourBreak = true,
) => {
	const { values, rows } = evaluateRealisticConfig(
		{
			mainSkill: { name: "Default Attack", skillTypes: [] },
			passives: { keystones: [], notables: [] },
			uniques: [],
			flags: { CanArmourBreak: canArmourBreak },
			maxima: {},
			skills: skills.map((s) => ({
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

describe("supports that only strengthen Armour Break (R-09s)", () => {
	test("[R-09s] Mark for Death alone is a review row that says it breaks nothing", () => {
		for (const name of ["Mark for Death I", "Mark for Death II"]) {
			expect(
				armourBroken([{ name: "Sniper's Mark", supports: [name] }]),
			).toEqual({
				value: undefined,
				row: {
					key: "conditionEnemyArmourBroken",
					class: 3,
					status: "review",
					source: `${name} makes Armour Break stronger but does not break Armour itself, and no skill or item that does was found.`,
				},
			});
		}
	});

	test("[R-09s] both of them read as two", () => {
		const { row } = armourBroken([
			{ name: "Sniper's Mark", supports: ["Mark for Death I"] },
			{ name: "Voltaic Mark", supports: ["Mark for Death II"] },
		]);
		expect(row?.source).toBe(
			"Mark for Death I and Mark for Death II make Armour Break stronger but do not break Armour themselves, and no skill or item that does was found.",
		);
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

describe("Eroding Sands (R-09t)", () => {
	// "Hits from Sand Disks created by Supported Skills Break {0} Armour" (Data/Skills/sup_str.lua:9459).
	const build = [
		{ name: "Sandblast", supports: ["Eroding Sands"] },
		{ name: "Bloodhound's Mark", supports: ["Mark for Death II"] },
	];

	test("[R-09t] enables the condition as the other dedicated sources do, and is the one named", () => {
		const { value, row } = armourBroken(build);
		expect(value).toBe(true);
		expect(row).toMatchObject({
			class: 1,
			status: "enabled",
			source: "Armour Break from Eroding Sands",
		});
	});

	// PoB2 raises CanArmourBreak only for what it calculates, and Eroding Sands is not among it: two builds with
	// the gem must read the same whether or not something else (Mark for Death) raises the flag.
	test("[R-09t] enables it also when PoB2 raises no flag", () => {
		const { value, row } = armourBroken(build.slice(0, 1), false);
		expect(value).toBe(true);
		expect(row).toMatchObject({
			class: 1,
			status: "enabled",
			source: "Armour Break from Eroding Sands",
		});
	});

	// Perforate, Cyclone, Sword Slash and the others make Sand Disks only in Sand Stance or after a Heavy Stun
	// (their descriptions in act_str.lua, other.lua); a hit rate of 0 is a skill the weapon in hand cannot use.
	test("[R-09t] on another skill, or on a Sandblast that cannot be used, it is a review row", () => {
		for (const skill of [
			{ name: "Perforate", supports: ["Eroding Sands"] },
			{ name: "Sandblast", supports: ["Eroding Sands"], hitRate: 0 },
		]) {
			for (const flag of [true, false]) {
				const { value, row } = armourBroken([skill], flag);
				expect(value).toBeUndefined();
				expect(row).toMatchObject({
					class: 3,
					status: "review",
					source: "Armour Break only from incidental sources (Eroding Sands)",
				});
			}
		}
	});
});
