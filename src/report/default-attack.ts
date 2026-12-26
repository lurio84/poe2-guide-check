import type { CompareReport } from "../compare/types.ts";
import type { MainSkillPick } from "./main-skill-choice.ts";

const NO_SKILL = "your code has no skills in it";
const EMPTY_SET = "the skill set your code was saved with has no skills in it";
const NO_MAIN_SKILL = "your code was saved with no main skill selected";

type NoDps = Pick<
	CompareReport,
	"playerHasNoSkill" | "playerHasOtherSkillSet" | "playerHasNoMainSkill"
>;

/** R-17v rules 3 and 4: what is missing in the player's code for a DPS; undefined when nothing is. */
export const noDpsInCode = (compare: NoDps): string | undefined =>
	compare.playerHasNoSkill
		? compare.playerHasOtherSkillSet
			? EMPTY_SET
			: NO_SKILL
		: compare.playerHasNoMainSkill
			? NO_MAIN_SKILL
			: undefined;

/** Rule 4: where the main skill is selected (R-17w), or in Path of Building when the code offers none to pick. */
function howToSelect(pick: MainSkillPick | undefined): string {
	if (pick === "cli")
		return "run the same command with --main-skill and the skill's name.";
	if (pick === "mcp")
		return "call compare_builds again with main_skill and the skill's name.";
	if (pick === "app")
		return `pick it under "Main skill" on the Guide Check page.`;
	return "select it in Path of Building (top left), copy the code again and compare.";
}

/** R-17v: the warning when the user's code was saved on the weapon's basic attack and the DPS numbers are that attack's; undefined otherwise. */
export function defaultAttackWarning(
	compare: Pick<
		CompareReport,
		"dpsStat" | "mainSkill" | "mainSkillChoice" | "playerSkills"
	> &
		NoDps,
	pick?: MainSkillPick,
): string | undefined {
	const missing = noDpsInCode(compare);
	if (missing !== undefined) {
		const how = !compare.playerHasNoSkill
			? howToSelect(compare.playerSkills?.length ? pick : undefined)
			: compare.playerHasOtherSkillSet
				? "select the right one in Path of Building, copy the code again and compare."
				: "add them in Path of Building, copy the code again and run a new comparison.";
		return `DPS is not measured because ${missing}: ${how}`;
	}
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
