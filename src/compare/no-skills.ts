/** R-17v rules 3 and 4: a player's code without a skill, or without one selected, whose DPS would be a basic attack's. Pure. */
import type { SkillGroupFact } from "../diff/skills-types.ts";
import type { MainSkill } from "./types.ts";

/** Groups PoB makes for damage that is not a skill of the player's. */
const EFFECTS = new Set(["Thorns", "Explode"]);

/**
 * False only when nothing but basic attacks, Thorns and on-kill explosions is there. A gem that is switched off or that
 * PoB does not know, a skill an item or a passive grants, and a basic attack with a gem linked to it all count as one.
 */
export const hasSkill = (groups: readonly SkillGroupFact[]): boolean =>
	groups.some(({ source, gems }) =>
		source !== null && EFFECTS.has(source)
			? false
			: source === "Default Attack"
				? gems.length > 1
				: gems.some((g) => !g.support),
	);

/**
 * False when the group selected as the main one has no skill that is on: PoB then uses "Punch". A gem PoB does not know
 * counts as one, and so does a skill that a support grants.
 */
export const hasMainSkill = (
	groups: readonly SkillGroupFact[],
	main: Pick<MainSkill, "group">,
): boolean => {
	const selected = groups[main.group - 1];
	return (
		!selected ||
		(selected.skillNames ?? []).length > 0 ||
		selected.gems.some((g) => g.enabled && !g.support)
	);
};
