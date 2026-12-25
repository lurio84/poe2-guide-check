import { describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";

// R-09u (spec/R-09.md): Armour Break II / III give Endurance Charges on the skill whose hits break the Armour.
// Which supports do so is the bridge's `breakChargeSupports` (PoB2's stat and text); PoB2 raises no
// CanArmourBreak for them at fe64d19.
type Skill = {
	name?: string;
	supports?: string[];
	breakChargeSupports?: string[];
	skillTypes?: string[];
	hitRate?: number;
};
const evaluate = (skills: Skill[], canArmourBreak = false) => {
	const { values, rows } = evaluateRealisticConfig(
		{
			mainSkill: { name: "Default Attack", skillTypes: [] },
			passives: { keystones: [], notables: [] },
			uniques: [],
			flags: { CanArmourBreak: canArmourBreak },
			maxima: { EnduranceChargesMax: 3 },
			skills: skills.map((s) => ({
				name: "Boneshatter",
				supports: s.breakChargeSupports ?? [],
				skillTypes: ["Attack", "Damage"],
				hitRate: 1,
				...s,
				group: 1,
				weaponSet: 1,
				ailments: {},
				ailmentDurations: {},
				chances: {},
			})),
		} as unknown as ConfigSignals,
		"pinnacle-boss",
		{ input: {}, customMods: [] },
	);
	return {
		value: values.useEnduranceCharges,
		row: rows.find((r) => r.key === "useEnduranceCharges"),
	};
};

describe("Endurance Charges from Armour Break II / III (R-09u)", () => {
	test("[R-09u] counted without PoB2's CanArmourBreak, and named", () => {
		for (const name of ["Armour Break II", "Armour Break III"])
			expect(evaluate([{ breakChargeSupports: [name] }])).toMatchObject({
				value: true,
				row: { status: "enabled", source: `Endurance Charges from ${name}` },
			});
	});

	test("[R-09u] Charge Profusion on the same skill then adds its own", () => {
		expect(
			evaluate([
				{
					supports: ["Armour Break III", "Charge Profusion I"],
					breakChargeSupports: ["Armour Break III"],
				},
			]).row?.source,
		).toBe("Endurance Charges from Armour Break III, Charge Profusion I");
	});

	test("[R-09u] nothing from a skill that cannot break Armour, a minion's, or one the weapon cannot use", () => {
		const supports = ["Armour Break III"];
		for (const skill of [
			{ supports },
			{
				breakChargeSupports: supports,
				skillTypes: ["Minion", "Attack", "Damage"],
			},
			{ breakChargeSupports: supports, hitRate: 0 },
		])
			for (const flag of [false, true])
				expect(evaluate([skill], flag).row).toBeUndefined();
	});
});
