import { describe, expect, test } from "vitest";
import type { MainSkill } from "../../src/compare/types.ts";
import { defaultAttackWarning } from "../../src/report/default-attack.ts";

// R-17v (spec/R-17.md): the warning's text; tests/engine/saved-on-basic-attack.test.ts has where it is shown.

const skill = (gem: string, defaultAttack?: true): MainSkill => ({
	group: 1,
	gem,
	CombinedDPS: 1,
	FullDPS: 0,
	TotalDPS: 1,
	...(defaultAttack ? { defaultAttack } : {}),
});

describe("[R-17v] the player's code saved on a basic attack", () => {
	test("[R-17v] names the attack and says what to do", () => {
		const text = defaultAttackWarning({
			dpsStat: "TotalDPS",
			mainSkill: {
				guide: skill("Crossbow Shot", true),
				user: skill("Crossbow Shot", true),
			},
		});
		expect(text).toBe(
			"Your code was saved with Crossbow Shot, your weapon's basic attack, as the main skill, so every DPS number is about it. To compare another skill, select it in Path of Building (top left) and copy the code again.",
		);
	});

	test("[R-17v] nothing with Full DPS: the numbers are the total of the ticked skills", () => {
		expect(
			defaultAttackWarning({
				dpsStat: "FullDPS",
				mainSkill: {
					guide: skill("Bow Shot", true),
					user: skill("Bow Shot", true),
				},
			}),
		).toBeUndefined();
	});

	test("[R-17v] in the browser app it points to the page's list, not to Path of Building", () => {
		const compare = {
			dpsStat: "TotalDPS" as const,
			mainSkill: {
				guide: skill("Bow Shot", true),
				user: skill("Bow Shot", true),
			},
		};
		expect(defaultAttackWarning(compare, "app")).toBe(
			`Your code was saved with Bow Shot, your weapon's basic attack, as the main skill, so every DPS number is about it. To compare another skill, pick it under "Main skill" on the Guide Check page.`,
		);
		for (const pick of ["cli", "mcp", undefined] as const)
			expect(defaultAttackWarning(compare, pick)).toMatch(
				/select it in Path of Building \(top left\) and copy the code again\.$/,
			);
	});

	test("[R-17v] in the browser app with no other skill to pick, the list is not there to point at", () => {
		const text = defaultAttackWarning(
			{
				dpsStat: "TotalDPS",
				mainSkill: { guide: skill("Ice Shot"), user: skill("Bow Shot", true) },
				playerSkills: [{ group: 1, skill: 1, name: "Bow Shot", main: true }],
			},
			"app",
		);
		expect(text).toMatch(/in Path of Building \(top left\)/);
	});

	test("[R-17v] a guide saved on one is R-17l's case, not this one", () => {
		expect(
			defaultAttackWarning({
				dpsStat: "TotalDPS",
				mainSkill: {
					guide: skill("Bow Shot", true),
					user: skill("Ice Shot"),
				},
			}),
		).toBeUndefined();
	});
});
