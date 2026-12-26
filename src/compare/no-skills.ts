/** R-17v rules 3 and 4: a player's code without a skill, or without one selected, whose DPS would be a basic attack's. Pure. */
import type { SkillGroupFact } from "../diff/skills-types.ts";
import { maskXmlNoise, openTags } from "../parse.ts";
import { isMainSkillChangeFlag } from "./main-skill-change.ts";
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

const isSupportTag = (gem: Record<string, string>): boolean =>
	/SupportGem/.test(gem.gemId ?? "") || /^Support/.test(gem.skillId ?? "");

/** Rule 3: whether a skill set the code is not saved on has skills. A group with a `source` is one PoB makes or grants. */
export function otherSetHasSkills(xml: string): boolean {
	const masked = maskXmlNoise(xml);
	const sets = [
		...masked.matchAll(
			/<SkillSet(?=[\s/>])[^<>]*(?:(?<=\/)>|(?<!\/)>[\s\S]*?<\/SkillSet>)/g,
		),
	].map(([set], i) => ({
		id: openTags(set, "SkillSet")[0]?.id ?? String(i + 1),
		set,
	}));
	const wanted = openTags(masked, "Skills")[0]?.activeSkillSet;
	const active = sets.find((s) => s.id === wanted) ?? sets[0];
	return sets.some(
		(s) =>
			s !== active &&
			[...s.set.matchAll(/<Skill(?=\s)[^<>]*(?<!\/)>[\s\S]*?<\/Skill>/g)].some(
				([group]) =>
					!openTags(group, "Skill")[0]?.source &&
					openTags(group, "Gem").some((gem) => !isSupportTag(gem)),
			),
	);
}

/**
 * Without a main skill of the player's, what PoB measures in its place ("Punch", or the weapon's basic attack) is not
 * named: "" is none. The guide's is not either when it is the same "Punch".
 */
export function withoutStandIn(main: { guide: MainSkill; user: MainSkill }): {
	guide: MainSkill;
	user: MainSkill;
} {
	const { defaultAttack: _, ...user } = main.user;
	const { guide } = main;
	const same = guide.gem === user.gem && !guide.defaultAttack;
	return {
		guide: same ? { ...guide, gem: "" } : guide,
		user: { ...user, gem: "", dpsNotMeasured: true },
	};
}

/** The skill a change brings then takes the place of none, so the report does not flag it as another main skill. */
export function withoutMainSkillChange<T extends object>(
	entries: readonly T[],
): T[] {
	return entries.map((entry) => {
		const out: { flags?: string[]; mainSkillChange?: unknown } = { ...entry };
		delete out.mainSkillChange;
		const flags = out.flags?.filter((f) => !isMainSkillChangeFlag(f));
		if (flags?.length) out.flags = flags;
		else delete out.flags;
		return out as T;
	});
}

/** The conditions that "Punch" sets off are read with these words in the config section. */
export const UNARMED_ATTACK = "an unarmed attack";
