import type { CompareReport } from "../compare/types.ts";
import type { MainSkillPick } from "./main-skill-choice.ts";

const NO_SKILL =
	"DPS is not measured because your code has no skills in it: add them in Path of Building, copy the code again and run a new comparison.";

/** R-17v: the warning when the user's code was saved on the weapon's basic attack and the DPS numbers are that attack's; undefined otherwise. */
export function defaultAttackWarning(
	compare: Pick<
		CompareReport,
		| "dpsStat"
		| "mainSkill"
		| "mainSkillChoice"
		| "playerHasNoSkill"
		| "playerSkills"
	>,
	pick?: MainSkillPick,
): string | undefined {
	if (compare.playerHasNoSkill) return NO_SKILL;
	const { gem, defaultAttack } = compare.mainSkill.user;
	// R-17w: picked by the player, so it is not an oversight.
	if (!defaultAttack || compare.mainSkillChoice) return undefined;
	// Full DPS is the total of the ticked skills, whatever the main one is.
	if (compare.dpsStat === "FullDPS") return undefined;
	// R-17w: the app has its own list of the skills, shown when there is another one to pick.
	const alone = compare.playerSkills?.every((s) => s.name === gem);
	const how =
		pick === "app" && !alone
			? `pick it under "Main skill" on the Guide Check page.`
			: "select it in Path of Building (top left) and copy the code again.";
	return `Your code was saved with ${gem}, your weapon's basic attack, as the main skill, so every DPS number is about it. To compare another skill, ${how}`;
}
