import { edit } from "./_item-edits.ts";

// XML edits of skill groups and gems on the fixtures' builds, always inside the active skill set (F6's guide has six).

/** The one skill group of the active set whose first gem is `gem`. */
export function groupOf(xml: string, gem: string): string {
	const set = /activeSkillSet="(\d+)"/.exec(xml)?.[1];
	const from = xml.search(new RegExp(`<SkillSet [^>]*id="${set}"`));
	const groups = xml
		.slice(from, xml.indexOf("</SkillSet>", from))
		.match(/<Skill [\s\S]*?<\/Skill>/g);
	const found = (groups ?? []).filter((g) =>
		/<Gem [^>]*>/.exec(g)?.[0].includes(`nameSpec="${gem}"`),
	);
	if (found.length !== 1) throw new Error(`${found.length} groups for ${gem}`);
	return found[0] as string;
}

const inGroup = (xml: string, gem: string, fn: (group: string) => string) => {
	const group = groupOf(xml, gem);
	if (xml.split(group).length !== 2) throw new Error(`${gem}: not one group`);
	return edit(xml, group, fn(group));
};

/** Sets an attribute of the first tag `tagRe` finds in the group of `gem`. */
const setAttr = (
	xml: string,
	gem: string,
	tagRe: RegExp,
	key: string,
	value: string,
) =>
	inGroup(xml, gem, (g) =>
		g.replace(tagRe, (tag) =>
			edit(tag, new RegExp(` ${key}="[^"]*"`), ` ${key}="${value}"`),
		),
	);

export const groupOff = (xml: string, gem: string) =>
	setAttr(xml, gem, /<Skill [^>]*>/, "enabled", "false");
/** Switches one gem of the group off: its active gem unless `name` says which. */
export const gemOff = (xml: string, gem: string, name = gem) =>
	setAttr(
		xml,
		gem,
		new RegExp(`<Gem [^>]*nameSpec="${name}"[^>]*>`),
		"enabled",
		"false",
	);
/** Ticks "Include in Full DPS" on the group. */
export const inFullDps = (xml: string, gem: string) =>
	setAttr(xml, gem, /<Skill [^>]*>/, "includeInFullDPS", "true");
export const gemLevel = (xml: string, gem: string, level: number) =>
	setAttr(xml, gem, /<Gem [^>]*>/, "level", String(level));

export const withoutGroup = (xml: string, gem: string) =>
	inGroup(xml, gem, () => "");
export const addGem = (xml: string, gem: string, tag: string) =>
	inGroup(xml, gem, (g) => edit(g, "</Skill>", `${tag}</Skill>`));
export const replaceGem = (
	xml: string,
	gem: string,
	name: string,
	tag: string,
) =>
	inGroup(xml, gem, (g) =>
		edit(g, new RegExp(`<Gem [^>]*nameSpec="${name}"[^>]*>`), tag),
	);
/** The gem's tag, from the group of `gem`. */
export function gemTag(xml: string, gem: string, name = gem): string {
	const tag = new RegExp(`<Gem [^>]*nameSpec="${name}"[^>]*>`).exec(
		groupOf(xml, gem),
	)?.[0];
	if (!tag) throw new Error(`no ${name} in ${gem}`);
	return tag;
}
/** A plain level 1 support, enabled or not. */
export const supportTag = (name: string, skillId: string, enabled = true) =>
	`<Gem nameSpec="${name}" skillId="${skillId}" level="1" quality="0" enabled="${enabled}" enableGlobal1="true" enableGlobal2="true" count="1" corruptLevel="0"/>`;

/** The build saved with another main skill group. */
export const savedOn = (xml: string, mainGroup: number) =>
	xml.replace(/(<Build [^>]*mainSocketGroup=")\d+"/, `$1${mainGroup}"`);
