import type { CompareReport } from "../compare/types.ts";

/** R-17v: the warning when the user's code was saved on the weapon's basic attack and the DPS numbers are that attack's; undefined otherwise. */
export function defaultAttackWarning(
	compare: Pick<CompareReport, "dpsStat" | "mainSkill" | "mainSkillChoice">,
): string | undefined {
	const { gem, defaultAttack } = compare.mainSkill.user;
	// R-17w: picked by the player, so it is not an oversight.
	if (!defaultAttack || compare.mainSkillChoice) return undefined;
	// Full DPS is the total of the ticked skills, whatever the main one is.
	if (compare.dpsStat === "FullDPS") return undefined;
	return `Your code was saved with ${gem}, your weapon's basic attack, as the main skill, so every DPS number is about it. To compare another skill, select it in Path of Building (top left) and copy the code again.`;
}
