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
			mainSkill: {
				guide: skill("Crossbow Shot", true),
				user: skill("Crossbow Shot", true),
			},
		});
		expect(text).toMatch(
			/^Your Path of Building code was saved with Crossbow Shot, your weapon's basic attack, .*copy the code again/,
		);
	});

	test("[R-17v] a guide saved on one is R-17l's case, not this one", () => {
		expect(
			defaultAttackWarning({
				mainSkill: {
					guide: skill("Bow Shot", true),
					user: skill("Ice Shot"),
				},
			}),
		).toBeUndefined();
	});
});
