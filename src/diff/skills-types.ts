/** R-07 skills part: facts read from PoB2's active skill set. Contract: contracts/R-07-skills.md. */
import type { BuildFacts } from "./types.ts";

/** One gem instance of a socket group (PoB2 `socketGroup.gemList[i]`). */
export type GemFact = {
	/** `gem.skillId` (the granted-effect id), or null when PoB2 could not resolve the gem. */
	skillId: string | null;
	/** `gem.nameSpec` after PoB2 processed the group. */
	name: string;
	/** The granted effect is a support (`grantedEffect.support`). */
	support: boolean;
	/** `gem.enabled`. */
	enabled: boolean;
	/** `gem.level` after PoB2's validation (corruption bonus not included). */
	level: number;
	/** `gem.corruptLevel` (+1/-1 from corruption, 0 otherwise); PoB2 uses `max(level + corruptLevel, 1)`. */
	corruptLevel: number;
	/** `gem.quality`. */
	quality: number;
	/** R-11m: the lines Path of Building marks as not counted, whole sentences; absent when none. */
	uncounted?: string[];
	/** R-08-usable item 8: a passive grants this skill, and PoB2 has no gem of it that a player could socket. */
	grantedOnly?: true;
};

/** One socket group of the active skill set, in list order (granted groups included). */
export type SkillGroupFact = {
	/** `group.label`, null when empty. */
	label: string | null;
	/** `group.source` (`Item:<slot>:<name>`, `Tree:<node>`, `Default Attack`, `Explode`, ...): non-null means PoB2 granted the group; its `gems[0]` is the generated gem. */
	source: string | null;
	/** In weapon set 1 / 2 (`group.setN ~= false`, `SkillsTab.lua:302-303`). */
	set1: boolean;
	set2: boolean;
	/** R-33: in weapon set 3 (`group.set3 ~= false`, `SkillsTab.lua:509`); absent counts as true. */
	set3?: boolean;
	/** `group.enabled`. */
	enabled: boolean;
	gems: GemFact[];
	/**
	 * R-17m: the group's selected-skill list (`group.displaySkillList` granted skill names, in order;
	 * "" for a skill with no name, kept so positions match PoB's indices). Empty when PoB did not
	 * list the group (disabled, or not in the calculated weapon set).
	 */
	skillNames?: string[];
	/** R-17m: the 1-based index PoB selects in `skillNames` (`min(#list, mainActiveSkill or 1)`), 0 when empty. */
	selectedSkill?: number;
};

export type SkillsFacts = {
	/** Every group in `socketGroupList` order, granted ones (non-null `source`) included. */
	groups: SkillGroupFact[];
	/** R-33d rule 3: PoB2's `mainEnv.weaponSet` after calcs (1, 2 or 3). */
	mainSkillWeaponSet?: 1 | 2 | 3;
	/** R-37: damage types the computed main skill is flagged to deal none of (omitted when empty). */
	mainSkillDealsNo?: string[];
};

/** `BuildFacts` once the Lua `facts` method returns `skills` (the implementation adds it to types.ts). */
export type BuildFactsWithSkills = BuildFacts & { skills: SkillsFacts };
