/** R-17v rule 3: a player's code without a skill, whose DPS would be that of the basic attack. Pure. */
import type { SkillGroupFact } from "../diff/skills-types.ts";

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
