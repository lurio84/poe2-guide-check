import type { CompareReport } from "../compare/types.ts";

/** R-17v: the warning when the user's code was saved on the weapon's basic attack; undefined otherwise. */
export function defaultAttackWarning(
	compare: Pick<CompareReport, "mainSkill" | "mainSkillChoice">,
): string | undefined {
	const { gem, defaultAttack } = compare.mainSkill.user;
	// R-17w: picked by the player, so it is not an oversight.
	if (!defaultAttack || compare.mainSkillChoice) return undefined;
	return `Your Path of Building code was saved with ${gem}, your weapon's basic attack, as the main skill, so every DPS number here is about ${gem}. If you play another skill, select it as the main skill in Path of Building (top left), copy the code again and compare again.`;
}
