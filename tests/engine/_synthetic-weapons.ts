// In-test weapon edits on the 1.0 fixtures (no committed fixture file): new items equipped in item set 1
// and an optional player skill group appended to skill set 1. Replaced the 0.5 fixtures' bow user (F1)
// on 2026-12-21.

/** Applies a string/regex replacement and throws when it matched nothing. */
export function replaceChecked(
	xml: string,
	from: string | RegExp,
	to: string,
): string {
	const out = xml.replace(from, to);
	if (out === xml) throw new Error(`synthetic edit: no match for ${from}`);
	return out;
}

const gem = (
	gemId: string,
	nameSpec: string,
	skillId: string,
	variantId: string,
	level: number,
) =>
	`<Gem corruptLevel="nil" corrupted="nil" count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="${gemId}" level="${level}" nameSpec="${nameSpec}" quality="0" skillId="${skillId}" variantId="${variantId}"/>`;

/** The five supports the 0.5 F1 user had on its Bow Shot, in that order (1.0 renames Blind II to Blinding Potency). */
const BOW_SUPPORTS = [
	gem(
		"Metadata/Items/Gems/SupportGemLacerateThree",
		"Bleed III",
		"SupportBleedPlayerThree",
		"BleedSupportThree",
		1,
	),
	gem(
		"Metadata/Items/Gems/SupportGemSplinter",
		"Armour Break I",
		"SupportArmourBreakPlayer",
		"ArmourBreakSupport",
		1,
	),
	gem(
		"Metadata/Items/Gems/SupportGemBrutality",
		"Brutality I",
		"SupportBrutalityPlayer",
		"BrutalitySupport",
		1,
	),
	gem(
		"Metadata/Items/Gems/SupportGemBlindTwo",
		"Blind II",
		"SupportBlindPlayerTwo",
		"BlindSupportTwo",
		1,
	),
	gem(
		"Metadata/Items/Gem/SupportGemCullingStrikeTwo",
		"Culling Strike II",
		"SupportCullingStrikePlayerTwo",
		"CullingStrikeSupportTwo",
		1,
	),
];

/** A player-made Bow Shot group (the bow's Default Attack) with its first `supports` supports. */
export function bowShotGroup(supports: number): string {
	return `	<Skill enabled="true" includeInFullDPS="nil" label="" mainActiveSkill="1" mainActiveSkillCalcs="1">
				${gem("Metadata/Items/Gem/SkillGemPlayerDefaultBow", "Bow Shot", "MeleeBowPlayer", "PlayerDefaultBow", 20)}
				${BOW_SUPPORTS.slice(0, supports).join("\n\t\t\t\t")}
			</Skill>
		`;
}

export const BOW_AND_QUIVER: [string, string][] = [
	["Weapon 1", "Rarity: NORMAL\nCrude Bow"],
	["Weapon 2", "Rarity: NORMAL\nBroadhead Quiver"],
];

/**
 * Equips `items` (slot name, item text) as new items 901, 902, ... in item set 1 of a 1.0 fixture build
 * and, when given, appends `group` to skill set 1. Every edit must match.
 */
export function equipSynthetic(
	xml: string,
	items: [string, string][],
	group?: string,
): string {
	let out = xml;
	let added = "";
	items.forEach(([slot, text], i) => {
		const id = 901 + i;
		out = replaceChecked(
			out,
			new RegExp(`(<Slot itemId=")\\d+(" itemPbURL="" name="${slot}"/>)`),
			`$1${id}$2`,
		);
		added += `<Item id="${id}">\n${text}\n</Item>\n\t\t`;
	});
	out = replaceChecked(out, /<ItemSet id="1"/, `${added}<ItemSet id="1"`);
	// Appended after skill set 1's last group, so `mainSocketGroup` and every saved group index stay put.
	if (group)
		out = replaceChecked(
			out,
			/(<SkillSet id="1"[^>]*>[\s\S]*?)(<\/SkillSet>)/,
			`$1${group}$2`,
		);
	return out;
}
