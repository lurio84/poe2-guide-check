// R-17w rule 7: the player's skills as their code alone tells them, for the page's "Main skill" list before
// the first report. Path of Building's own list (`playerSkills`) replaces it with the report.

import { MainSkillNameError } from "../../src/compare/main-skill-choice.ts";
import { maskXmlNoise, openTags, parseBuild } from "../../src/parse.ts";
import { decodeShareCode } from "./shims/decode.ts";

/** Skill id of a gem -> the names of the skills it grants (browser/scripts/gem-skills.ts). */
export type GemSkills = Record<string, string[]>;

export type CodeSkills = {
	/** One of each name; every one can be given to a run as `mainSkill`. */
	names: string[];
	/** The one the code is saved with; absent when the code alone does not say. */
	saved?: string;
};

/** The skill a `run` message asks for, or undefined for the saved one. A choice is never dropped in silence. */
export function readMainSkill(value: unknown): string | undefined {
	if (value === undefined) return undefined;
	if (typeof value !== "string" || value.trim() === "")
		throw new MainSkillNameError(
			"The main skill choice is not valid. It is the name of one of your skills.",
		);
	return value;
}

type Tag = Record<string, string>;
type Group = Tag & { gems: Tag[] };

/** Groups that Path of Building adds by itself: the weapon's basic attacks, Thorns, on-kill explosions. */
const NOT_A_GEM = /^(?:Default Attack|Thorns|Explode)/;
const isBasicAttack = (gem: Tag) =>
	/SkillGemPlayerDefault/.test(gem.gemId ?? "");
const isSupport = (gem: Tag) =>
	/SupportGem/.test(gem.gemId ?? "") || /^Support/.test(gem.skillId ?? "");

/** The socket groups of the active skill set, in Path of Building's order. */
function activeGroups(xml: string, skillSetId: string): Group[] {
	const masked = maskXmlNoise(xml);
	const sets = [
		...masked.matchAll(/<SkillSet(?=[\s>])[^<>]*>[\s\S]*?<\/SkillSet>/g),
	].map((m) => m[0]);
	const set =
		sets.find((s) => openTags(s, "SkillSet")[0]?.id === skillSetId) ?? sets[0];
	return [
		...(set ?? "").matchAll(/<Skill(?=[\s>])[^<>]*(?:\/>|>[\s\S]*?<\/Skill>)/g),
	].map(([group]) => ({
		...openTags(group, "Skill")[0],
		gems: openTags(group, "Gem"),
	})) as Group[];
}

const isOn = (tag: Tag) => tag.enabled !== "false" && tag.removed !== "true";

function namesOf(gem: Tag, gemSkills: GemSkills): string[] {
	const own = (gem.nameSpec ?? "").trim();
	const names = gemSkills[gem.skillId ?? ""] ?? [own];
	return (
		names
			// "Companion: Antlion Charger": the gem's own name says which creature
			.map((n) => (own.startsWith(`${n}: `) ? own : n))
			.filter((name) => name !== "" && !name.includes("{"))
	);
}

/**
 * The skill the code is saved with. Undefined when the code alone does not say: a support can grant a skill
 * of its own, which only the engine lists. In 5 of 155 saved builds Path of Building selects another one
 * when it loads the code (it adds groups of its own); the list that comes with the report says which.
 */
function savedSkill(
	groups: Group[],
	mainSocketGroup: number,
	gemSkills: GemSkills,
): string | undefined {
	const main = groups[mainSocketGroup - 1];
	if (!main || !isOn(main)) return undefined;
	const nth = Number(main.mainActiveSkill) || 1; // "nil" or absent: the first
	const gems = main.gems.filter(isOn);
	const support = nth === 1 ? -1 : gems.findIndex(isSupport);
	return gems
		.slice(0, support === -1 ? undefined : support)
		.filter((gem) => !isSupport(gem))
		.flatMap((gem) => namesOf(gem, gemSkills))[nth - 1];
}

export function skillsInCode(xml: string, gemSkills: GemSkills): CodeSkills {
	const info = parseBuild(xml);
	const groups = activeGroups(xml, info.active.skillSetId);
	const saved = savedSkill(groups, info.mainSocketGroup, gemSkills);
	const names = groups
		.filter((g) => isOn(g) && !NOT_A_GEM.test(g.source ?? ""))
		.flatMap((g) => g.gems)
		.filter((gem) => isOn(gem) && !isSupport(gem) && !isBasicAttack(gem))
		.flatMap((gem) => namesOf(gem, gemSkills));
	return {
		names: [...new Set(saved === undefined ? names : [saved, ...names])],
		...(saved === undefined ? {} : { saved }),
	};
}

/** Null when there is nothing to pick, and for a code that cannot be read: the run itself reports that. */
export async function readPlayerSkills(
	code: string,
	gemSkills: GemSkills,
): Promise<CodeSkills | null> {
	try {
		const skills = skillsInCode(await decodeShareCode(code), gemSkills);
		return skills.names.some((n) => n !== skills.saved) ? skills : null;
	} catch {
		return null;
	}
}
