import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { buildRankedDifferences, verdictOf } from "../../src/report/render.ts";
import { replaceChecked } from "./_synthetic-weapons.ts";
import {
	compare,
	expectReal,
	hold,
	mainInSet1,
	rare,
	rowOf,
	textIn,
	unitOf,
	wear,
	xmlOf,
} from "./_weapon-pairs.ts";

// R-08-granted (spec/R-08-granted.md). Two users with real saved groups: F4, a caster whose staffs are written here
// (Sigil of Power raises its damage, so a staff that wrongly keeps or misses it reads differently), and F6, whose
// quarterstaff grants Moonbeam with four supports in it.

const F4 = mainInSet1(xmlOf("F4", "user"));
const staff = (name: string, ...mods: string[]) =>
	rare(name, "Chiming Staff", ...mods);
const PLAIN = staff("Test Plain Staff", "40% increased Spell Damage");
const SIGIL = staff(
	"Test Sigil Staff",
	"Grants Skill: Level 18 Sigil of Power",
	"20% increased Spell Damage",
);

const F6 = xmlOf("F6", "user");
/** The F6 user's own quarterstaff, and the group PoB2 saved for its Moonbeam. */
const OWN_STAFF = textIn(F6, "Weapon 1");
const MOONBEAM_SOURCE = /source="(Item:\d+:Torment Mast, [^"]*)"/;
const MOONBEAM_GROUP = 4;
/** With its quality written: PoB2's compare reads a guide item below 20 % at 20 %, a fresh load does not. */
const quarterstaff = (name: string, ...mods: string[]) =>
	rare(
		name,
		"Dreaming Quarterstaff\nQuality: 20",
		...mods,
		"120% increased Physical Damage",
	);
const PLAIN_QS = quarterstaff("Test Plain Quarterstaff");
const MOONBEAM_QS = quarterstaff(
	"Test Moonbeam Quarterstaff",
	"Grants Skill: Level 20 Moonbeam",
);

/** Saves the build with socket group `group` as main skill. */
const withMain = (xml: string, group: number) =>
	replaceChecked(xml, /mainSocketGroup="\d+"/, `mainSocketGroup="${group}"`);

/** `xml` holding `text`, with the Moonbeam group saved as that item's: its supports stay on load. */
function keepingMoonbeam(xml: string, text: string): string {
	const out = hold(xml, text, null);
	const id = /<Slot itemId="(\d+)" itemPbURL="" name="Weapon 1"\/>/.exec(
		out,
	)?.[1];
	const [, name, base] = text.split("\n");
	return replaceChecked(
		out,
		MOONBEAM_SOURCE,
		`source="Item:${id}:${name}, ${base}"`,
	);
}

let host: EngineHost;
beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

describe("an item brings and takes the skills it grants (R-08-granted)", () => {
	const row = async (xml: string, mine: string, theirs: string) => {
		const user = hold(xml, mine, null);
		const guide = hold(xml, theirs, null);
		const r = await compare(host, guide, user);
		await expectReal(host, r, rowOf(r, "Weapon 1") ?? {}, user, guide);
	};

	test("[R-08-granted] the skill of the staff that leaves goes with it", async () => {
		await row(F4, SIGIL, PLAIN);
	}, 120_000);

	test("[R-08-granted] the skill of the staff that arrives comes with it", async () => {
		await row(F4, PLAIN, SIGIL);
	}, 120_000);

	test("[R-08-granted] control: a granted skill that the main skill does not use changes nothing, either way", async () => {
		await row(F6, OWN_STAFF, PLAIN_QS);
		await row(F6, PLAIN_QS, OWN_STAFF);
	}, 120_000);

	test("[R-08-granted] any slot and a same-named item (a loop unit) count too", async () => {
		const gloves = (...mods: string[]) =>
			rare("Test Gloves", "Riveted Mitts", ...mods, "+80 to maximum Life");
		const user = wear(
			F4,
			"Gloves",
			gloves("Grants Skill: Level 18 Sigil of Power"),
		);
		const guide = wear(F4, "Gloves", gloves());
		const r = await compare(host, guide, user);
		const unit = unitOf(r, "Gloves");
		expect(unit.measuredBy).toBe("loop");
		await expectReal(host, r, unit, user, guide);
	}, 120_000);
});

describe("an item that grants a support (R-08-granted item 9)", () => {
	test("[R-08-granted] PoB makes its group, and the row equals the build saved with that group", async () => {
		const user = xmlOf("F7", "user");
		const wand = rare(
			"Test Discharge",
			"Dueling Wand\nQuality: 20",
			"Grants Skill: Level 20 Elemental Discharge",
			"90% increased Spell Damage",
		);
		const guide = wear(user, "Weapon 1", wand);
		const id = /<Slot itemId="(\d+)" itemPbURL="" name="Weapon 1"\/>/.exec(
			guide,
		)?.[1];
		// As PoB2 saves it: a build with the group already in it loads whatever PoB2 does with a new one.
		const saved = replaceChecked(
			guide,
			/<\/SkillSet>/,
			`<Skill enabled="true" includeInFullDPS="false" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:${id}:Test Discharge, Dueling Wand"><Gem corruptLevel="0" corrupted="false" count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SupportGemElementalDischarge" level="1" nameSpec="Elemental Discharge" quality="0" skillId="SupportElementalDischargePlayer" variantId="ElementalDischarge"/></Skill></SkillSet>`,
		);
		const r = await compare(host, saved, user);
		const row = rowOf(r, "Weapon 1");
		expect(row?.zero).toBe(false);
		await expectReal(host, r, row ?? {}, user, saved);
	}, 120_000);
});

describe("both items grant the same skill (R-08-granted item 3)", () => {
	test("[R-08-granted] the player's supports stay in it, at the new item's level", async () => {
		const guide = hold(F6, MOONBEAM_QS, null);
		const r = await compare(host, guide, withMain(F6, MOONBEAM_GROUP));
		const row = rowOf(r, "Weapon 1");
		expect(row?.flags ?? []).toEqual([]);
		await expectReal(
			host,
			r,
			row ?? {},
			withMain(F6, MOONBEAM_GROUP),
			keepingMoonbeam(withMain(F6, MOONBEAM_GROUP), MOONBEAM_QS),
		);
	}, 120_000);
});

describe("the main skill is granted by the item that leaves (R-08-granted item 4)", () => {
	test("[R-08-granted] the figure is the skill PoB2 takes instead, and the row says so", async () => {
		const user = withMain(F6, MOONBEAM_GROUP);
		const guide = hold(user, PLAIN_QS, null);
		const r = await compare(host, guide, user);
		const row = rowOf(r, "Weapon 1");
		await expectReal(host, r, row ?? {}, user, guide);
		expect(row?.flags?.join()).toMatch(/^main skill changed: Moonbeam/);
	}, 120_000);
});

describe("a gain that costs the main skill (R-08-granted item 4)", () => {
	test("[R-08-granted] a better wand without the main skill is never advised", async () => {
		// The F7 user's first group is Shard of Winter, from the wand.
		const user = withMain(xmlOf("F7", "user"), 1);
		const guide = wear(
			user,
			"Weapon 1",
			rare(
				"Test Rod",
				"Dueling Wand\nQuality: 20",
				"120% increased Spell Damage",
				"+5 to Level of all Spell Skills",
			),
		);
		const r = await compare(host, guide, user);
		await expectReal(host, r, rowOf(r, "Weapon 1") ?? {}, user, guide);
		const entry = buildRankedDifferences(r).find(
			(e) => e.key === "slot:Weapon 1",
		);
		expect(entry?.flags.join()).toMatch(/main skill changed: Shard of Winter/);
		expect(entry && verdictOf(entry)).not.toBe("adopt");
	}, 120_000);
});

describe("undo (R-08-granted item 5)", () => {
	test("[R-08-granted] an item that also grants a jewel socket leaves the jewel rows alone", async () => {
		// PoB2 numbers the player's jewel sockets the first time a calculation grants a passive like Zarokh's Gift;
		// the jewel rows carry that name, and F7 has a guide jewel in a socket the player uses.
		const amulet = (name: string, line: string) =>
			rare(name, "Gold Amulet", line, "+80 to maximum Life");
		const user = wear(
			xmlOf("F7", "user"),
			"Amulet",
			amulet("Test Amulet", "Grants Skill: Level 18 Sigil of Power"),
		);
		const guide = wear(
			xmlOf("F7", "guide"),
			"Amulet",
			amulet("Guide Amulet", "Allocates Zarokh's Gift"),
		);
		const r = await compare(host, guide, user);
		expect(rowOf(r, "Amulet")).toBeDefined();
		expect(r.rows.some((x) => /, Socket$/.test(x.name))).toBe(true);
	}, 120_000);

	test("[R-08-granted] the groups, their supports and the figures are as before", async () => {
		const guide = hold(F6, PLAIN_QS, null);
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: F6,
		});
		const state = async () => [
			(await host.call<{ skills: unknown }>("facts", { buildId })).skills,
			(await host.call<{ output: unknown }>("calc", { buildId })).output,
			await host.call("mainSkill", { buildId }),
		];
		const before = await state();
		const rows = () =>
			host.call("comparePower", { buildId, xml: guide, stat: "TotalDPS" });
		const first = await rows();
		expect(await state()).toEqual(before);
		expect(await rows()).toEqual(first);
		const { token } = await host.call<{ token: number }>("mutate", {
			buildId,
			kind: "itemEquip",
			slot: "Weapon 1",
			text: PLAIN_QS,
		});
		expect(await state()).not.toEqual(before);
		await host.call("restore", { buildId, token });
		expect(await state()).toEqual(before);
	}, 120_000);
});
