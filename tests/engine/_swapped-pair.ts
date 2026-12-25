import { expect } from "vitest";
import { edit, xmlOf } from "./_item-edits.ts";
import { pairReport } from "./_reports.ts";

/**
 * Synthetic user: the F4 user renumbered (weapon sets 1 and 2 swapped, saved on set 2, item-granted groups
 * moved with their weapon), its set-2 staff replaced by the F4 guide's Ghoul Pile with "87% more Spell
 * Damage" rolled to 77 % (same name, different version) and that staff's granted Consecrate group.
 */
function swappedUserXml(): string {
	const guide = xmlOf("F4/guide.txt");
	let xml = xmlOf("F4/user.txt");
	const guideStaff = /<Item id="4">([\s\S]*?)<\/Item>/.exec(guide)?.[1] ?? "";
	expect(guideStaff, "F4 guide item 4 is Ghoul Pile").toContain("Ghoul Pile");
	const staff = edit(
		guideStaff,
		"87% more Spell Damage",
		"77% more Spell Damage",
	);
	xml = edit(
		xml,
		/<Item id="1">[\s\S]*?<\/Item>/,
		`<Item id="1">${staff}</Item>`,
	);
	const guideGroup =
		/<Skill [^>]*source="Item:4:Ghoul Pile, Sanctified Staff">[\s\S]*?<\/Skill>/.exec(
			guide,
		)?.[0] ?? "";
	const userGroup = edit(
		guideGroup,
		'set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:4:',
		'set1="false" set2="true" set3="false" slot="Weapon 1 Swap" source="Item:1:',
	);
	xml = edit(
		xml,
		/<Skill [^>]*source="Item:1:Screamcatcher, Roaring Staff">[\s\S]*?<\/Skill>/,
		userGroup,
	);
	xml = edit(
		xml,
		'set1="false" set2="true" set3="false" slot="Weapon 1 Swap" source="Item:2:',
		'set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:2:',
	);
	for (const [a, b] of [
		["Weapon 1", "Weapon 1 Swap"],
		["Weapon 2", "Weapon 2 Swap"],
	] as const) {
		xml = edit(xml, `name="${a}"/>`, 'name="__TMP__"/>');
		xml = edit(xml, `name="${b}"/>`, `name="${a}"/>`);
		xml = edit(xml, 'name="__TMP__"/>', `name="${b}"/>`);
	}
	xml = edit(
		xml,
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="1">',
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="2">',
	);
	return edit(
		xml,
		'<ItemSet id="1" title="Default" weaponSet="1">',
		'<ItemSet id="1" title="Default" weaponSet="2">',
	);
}

/** The synthetic swapped pair (F4 guide vs renumbered F4 user), no preset like `fixtureReport`, from the shared store. */
export const swappedReport = () =>
	pairReport("F4-swapped", xmlOf("F4/guide.txt"), swappedUserXml());
