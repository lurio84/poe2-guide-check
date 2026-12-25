import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { BuildSpirit, Need } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { itemIn, wear } from "./_guide-edits.ts";
import { edit, savedInSet, xmlOf } from "./_item-edits.ts";

// R-08-usable, Spirit, on F5's user (147 of 158 Spirit reserved with the quest rewards: Eternal Rage 120, War
// Banner 27). Expected values: the user's XML with the change made by hand, loaded fresh in the engine.

type Spirit = { reserved: number; total: number };

const has = existsSync("tests/fixtures/F5/user.txt");
const RAGE = "Eternal Rage";
const BANNER = "War Banner";

const skillsOf = (xml: string) => xml.match(/<Skill [\s\S]*?<\/Skill>/g) ?? [];
const skillOf = (xml: string, gem: string): string => {
	const found = skillsOf(xml).find((s) =>
		/<Gem [^>]*nameSpec="([^"]*)"/.exec(s)?.[1]?.includes(gem),
	);
	if (!found) throw new Error(`no skill ${gem}`);
	return found;
};
const gemOf = (skill: string): string =>
	/<Gem [\s\S]*?(?:\/>|<\/Gem>)/.exec(skill)?.[0] ?? "";
const addSkill = (xml: string, skill: string) =>
	edit(xml, "</SkillSet>", `${skill}\n</SkillSet>`);
const off = (skill: string) =>
	edit(skill, '<Skill enabled="true"', '<Skill enabled="false"');
const inSets = (skill: string, sets: readonly number[]) =>
	[1, 2, 3].reduce(
		(s, n) =>
			s.replace(
				new RegExp(` set${n}="\\w+"`),
				` set${n}="${sets.includes(n)}"`,
			),
		skill,
	);
/** An item with one more modifier line. */
const withLine = (item: string, line: string) =>
	edit(item, /(?=\s*(?:<ModRange|<\/Item>))/, `\n${line}`);
/** The item's text as the loop and the rows send it. */
const textOf = (item: string) =>
	item
		.replace(/<ModRange[^>]*\/>/g, "")
		.replace(/<Item [^>]*>|<\/Item>/g, "")
		.replaceAll("&apos;", "'")
		.replaceAll("&quot;", '"')
		.trim();

describe.skipIf(!has)("a change that needs more Spirit (R-08-usable)", () => {
	let host: EngineHost;
	const guide = xmlOf("F5/guide.txt");
	const user = xmlOf("F5/user.txt");

	async function load(xml: string, questNodes = true): Promise<number> {
		const { buildId } = await host.call<{ buildId: number }>("load", { xml });
		if (questNodes)
			await host.call("mutate", {
				buildId,
				kind: "configBatch",
				reset: true,
				values: {},
				questNodes: true,
				customMods: [],
			});
		return buildId;
	}
	async function fresh(xml: string, questNodes = true): Promise<Spirit> {
		const buildId = await load(xml, questNodes);
		const { output } = await host.call<{ output: Record<string, number> }>(
			"calc",
			{ buildId, keys: ["Spirit", "SpiritUnreserved"] },
		);
		const total = output.Spirit ?? Number.NaN;
		return { total, reserved: total - (output.SpiritUnreserved ?? 0) };
	}
	/** What the tool says of Spirit for one change on `xml`. */
	async function said(
		xml: string,
		change: object,
		{ guideXml = guide, questNodes = true } = {},
	): Promise<Need[]> {
		const buildId = await load(xml, questNodes);
		const { changes } = await host.call<{ changes: { needs: Need[] }[] }>(
			"requirements",
			{ buildId, xml: guideXml, changes: [{ id: "x", ...change }] },
		);
		return (changes[0]?.needs ?? []).filter((n) => n.what === "Spirit");
	}
	/** Position (from 1) of the group whose first gem has this name, as PoB lists the loaded build's groups. */
	async function groupIndex(xml: string, gem: string): Promise<number> {
		const buildId = await load(xml);
		const { skills } = await host.call<{
			skills: { groups: { gems: { name: string }[] }[] };
		}>("facts", { buildId });
		const at = skills.groups.findIndex((g) => g.gems[0]?.name === gem);
		expect(at, gem).toBeGreaterThanOrEqual(0);
		return at + 1;
	}
	const need = ({ reserved, total }: Spirit, more: object = {}) => [
		expect.objectContaining({
			what: "Spirit",
			need: reserved,
			have: total,
			...more,
		}),
	];

	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host?.shutdown();
	});

	const ownAmulet = itemIn(user, "Amulet");
	const poorer = withLine(ownAmulet, "-20 to Spirit");
	const slightlyPoorer = withLine(ownAmulet, "-10 to Spirit");

	test("[R-08-usable] an item that leaves too little Spirit says how much is reserved and there is", async () => {
		const today = await fresh(user);
		expect(today.reserved).toBeLessThanOrEqual(today.total);
		const after = await fresh(wear(user, "Amulet", poorer));
		expect(after.reserved).toBeGreaterThan(after.total);
		expect(
			await said(user, {
				kind: "item",
				slot: "Amulet",
				guideText: textOf(poorer),
			}),
		).toEqual(need(after));
	}, 120_000);

	test("[R-08-usable] control: an item that takes Spirit and leaves enough says nothing", async () => {
		const after = await fresh(wear(user, "Amulet", slightlyPoorer));
		expect(after.reserved).toBeLessThanOrEqual(after.total);
		expect(after.total).toBeLessThan((await fresh(user)).total);
		expect(
			await said(user, {
				kind: "item",
				slot: "Amulet",
				guideText: textOf(slightlyPoorer),
			}),
		).toEqual([]);
	}, 120_000);

	test("[R-08-usable] without the quest rewards that give Spirit the total is not known: nothing is said", async () => {
		const after = await fresh(wear(user, "Amulet", poorer), false);
		expect(after.reserved).toBeGreaterThan(after.total);
		expect(
			await said(
				user,
				{ kind: "item", slot: "Amulet", guideText: textOf(poorer) },
				{ questNodes: false },
			),
		).toEqual([]);
	}, 120_000);

	test("[R-08-usable] a gem that reserves more at the guide's quality", async () => {
		const tight = wear(user, "Amulet", slightlyPoorer);
		const gem = gemOf(skillOf(user, BANNER));
		expect(gem).toContain('quality="20"');
		const after = await fresh(
			edit(tight, gem, edit(gem, 'quality="20"', 'quality="0"')),
		);
		expect(after.reserved).toBeGreaterThan(after.total);
		expect(
			await said(tight, {
				kind: "gem",
				ops: [
					{
						kind: "gemLevel",
						group: await groupIndex(user, BANNER),
						index: 1,
						userSkillId: / skillId="([^"]*)"/.exec(gem)?.[1],
						userNameSpec: BANNER,
						level: Number(/ level="(\d+)"/.exec(gem)?.[1]),
						quality: 0,
						corruptLevel: 0,
					},
				],
			}),
		).toEqual(need(after));
	}, 120_000);

	test("[R-08-usable] a buff the player already has in another group counts once", async () => {
		// The guide keeps both buffs in one group; the player has one group for each.
		const both = edit(
			skillOf(guide, BANNER),
			"</Skill>",
			`${gemOf(skillOf(guide, RAGE))}\n</Skill>`,
		);
		const guideXml = edit(
			edit(guide, skillOf(guide, RAGE), ""),
			skillOf(guide, BANNER),
			both,
		);
		const added = edit(user, skillOf(user, BANNER), both);
		const twice = await fresh(added);
		expect(twice.reserved).toBeGreaterThan(twice.total);
		const own = skillOf(user, RAGE);
		const once = await fresh(edit(added, own, off(own)));
		expect(once.reserved).toBeLessThanOrEqual(once.total);
		const change = {
			kind: "group",
			guideGroup: await groupIndex(guideXml, BANNER),
			replaces: await groupIndex(user, BANNER),
		};
		expect(await said(user, change, { guideXml })).toEqual([]);

		// With an amulet that gives less, the buffs counted once are still too many.
		const poor = wear(user, "Amulet", withLine(ownAmulet, "-40 to Spirit"));
		const bare = edit(poor, own, off(own));
		const short = await fresh(edit(bare, skillOf(bare, BANNER), both));
		expect(short.reserved).toBeGreaterThan(short.total);
		expect(await said(bare, change, { guideXml })).toEqual(need(short));
	}, 240_000);

	test("[R-08-usable] a skill of every set counts in the weapon set where the Spirit is short", async () => {
		const ghost = inSets(
			skillOf(xmlOf("F6/user.txt"), "Ghost Dance"),
			[1, 2, 3],
		);
		const rich = addSkill(
			wear(user, "Amulet", withLine(ownAmulet, "+40 to Spirit")),
			ghost,
		);
		const before = await fresh(savedInSet(rich, 2));
		expect(before.reserved).toBeLessThanOrEqual(before.total);
		const sword = withLine(itemIn(user, "Weapon 1 Swap"), "-60 to Spirit");
		const after = wear(rich, "Weapon 1 Swap", sword);
		const [first, second] = [
			await fresh(savedInSet(after, 1)),
			await fresh(savedInSet(after, 2)),
		];
		expect(first.reserved).toBeLessThanOrEqual(first.total);
		expect(second.reserved).toBeGreaterThan(second.total);
		expect(
			await said(rich, {
				kind: "item",
				slot: "Weapon 1 Swap",
				guideText: textOf(sword),
			}),
		).toEqual(need(second, { weaponSet: 2 }));
	}, 240_000);

	test("[R-08-usable] a weapon set already over before the change says nothing, the other one still does", async () => {
		const ghost = inSets(
			skillOf(xmlOf("F6/user.txt"), "Ghost Dance"),
			[1, 2, 3],
		);
		const sword = (spirit: number) =>
			withLine(itemIn(user, "Weapon 1 Swap"), `-${spirit} to Spirit`);
		const over = wear(
			addSkill(
				wear(user, "Amulet", withLine(ownAmulet, "+40 to Spirit")),
				ghost,
			),
			"Weapon 1 Swap",
			sword(60),
		);
		const inSet = (xml: string, set: number) => fresh(savedInSet(xml, set));
		const today = [await inSet(over, 1), await inSet(over, 2)] as const;
		expect(today[0].reserved).toBeLessThanOrEqual(today[0].total);
		expect(today[1].reserved).toBeGreaterThan(today[1].total);

		// Set 2 further over, set 1 as it was.
		const worse = await inSet(wear(over, "Weapon 1 Swap", sword(80)), 2);
		expect(worse.total).toBeLessThan(today[1].total);
		expect(
			await said(over, {
				kind: "item",
				slot: "Weapon 1 Swap",
				guideText: textOf(sword(80)),
			}),
		).toEqual([]);

		// Both sets short: set 2 by more, but only set 1 had enough before.
		const poor = wear(over, "Amulet", ownAmulet);
		const [first, second] = [await inSet(poor, 1), await inSet(poor, 2)];
		expect(first.reserved).toBeGreaterThan(first.total);
		expect(second.reserved - second.total).toBeGreaterThan(
			first.reserved - first.total,
		);
		const needs = await said(over, {
			kind: "item",
			slot: "Amulet",
			guideText: textOf(ownAmulet),
		});
		expect(needs).toEqual(need(first));
		expect(needs[0]?.weaponSet).toBeUndefined();
	}, 240_000);

	test("[R-08-usable] an item brings the Spirit its skill reserves, and takes the old one's away", async () => {
		const own = itemIn(user, "Weapon 1");
		const granting = (level: number) =>
			withLine(own, `Grants Skill: Level ${level} Withering Presence`);
		const item = {
			kind: "item",
			slot: "Weapon 1",
			guideText: textOf(granting(18)),
		};
		const with2 = wear(user, "Weapon 1", granting(18));
		const after = await fresh(with2);
		expect(after.reserved).toBeGreaterThan(after.total);
		expect(await said(user, item)).toEqual(need(after));
		// Worn already, with just enough Spirit: another item with the same skill changes nothing.
		const rich = wear(
			with2,
			"Amulet",
			withLine(ownAmulet, `+${after.reserved - after.total} to Spirit`),
		);
		const fits = await fresh(rich);
		expect(fits.reserved).toBe(fits.total);
		expect(
			await said(rich, { ...item, guideText: textOf(granting(17)) }),
		).toEqual([]);
	}, 240_000);

	const ownBody = itemIn(user, "Body Armour");
	const grants = (item: string, ...skills: string[]) =>
		skills.reduce((i, s) => withLine(i, `Grants Skill: Level 18 ${s}`), item);
	/** The guide's group its body armour grants, asked as the row does. */
	const grantedGroup = async (guideXml: string, gem: string) => ({
		kind: "group",
		guideGroup: await groupIndex(guideXml, gem),
	});

	test("[R-08-usable] a skill group that comes with an item takes away the skills of the item worn there", async () => {
		const old = wear(user, "Body Armour", grants(ownBody, "Trinity"));
		const tight = await fresh(old);
		// Just enough Spirit today, so the old item's skill and the new one together would be too many.
		const rich = wear(
			old,
			"Amulet",
			withLine(ownAmulet, `+${tight.reserved - tight.total} to Spirit`),
		);
		const body = grants(ownBody, "Withering Presence");
		const after = await fresh(wear(rich, "Body Armour", body));
		expect(after.reserved).toBeGreaterThan(147);
		expect(after.reserved).toBeLessThanOrEqual(after.total);
		const guideXml = wear(guide, "Body Armour", body);
		expect(
			await said(rich, await grantedGroup(guideXml, "Withering Presence"), {
				guideXml,
			}),
		).toEqual([]);
	}, 240_000);

	test("[R-08-usable] a skill group that comes with an item brings the item's other skills too", async () => {
		const body = grants(ownBody, "Mana Tempest", "Archmage");
		const after = await fresh(wear(user, "Body Armour", body));
		expect(after.reserved).toBeGreaterThan(after.total);
		const guideXml = wear(guide, "Body Armour", body);
		for (const gem of ["Mana Tempest", "Archmage"])
			expect(
				await said(user, await grantedGroup(guideXml, gem), { guideXml }),
				gem,
			).toEqual(need(after));
		expect(
			await said(user, {
				kind: "item",
				slot: "Body Armour",
				guideText: textOf(body),
			}),
		).toEqual(need(after));
	}, 240_000);

	test("[R-08-usable] a buff an item grants and the player has as a gem counts once", async () => {
		const own = skillOf(user, RAGE);
		const body = grants(ownBody, RAGE);
		const both = wear(user, "Body Armour", body);
		const twice = await fresh(both);
		expect(twice.reserved).toBeGreaterThan(twice.total);
		const once = await fresh(edit(both, own, off(own)));
		expect(once.reserved).toBeLessThanOrEqual(once.total);
		const item = {
			kind: "item",
			slot: "Body Armour",
			guideText: textOf(body),
		};
		expect(await said(user, item)).toEqual([]);
		expect(
			await said(user, {
				kind: "slotset",
				slots: ["Body Armour"],
				guideTexts: [textOf(body)],
			}),
		).toEqual([]);

		// The report's own Spirit table counts the same way (R-11e).
		const buildId = await load(both);
		const { spirit } = await host.call<{ spirit: BuildSpirit }>("facts", {
			buildId,
		});
		expect(spirit).toMatchObject(once);
		expect(spirit.unreserved).toBe(once.total - once.reserved);
		expect(spirit.groups.filter((g) => g.notCounted)).toEqual([
			expect.objectContaining({ name: RAGE }),
		]);

		// In the player's own total too: the build is not over today, and an amulet that gives less says so.
		const poor = withLine(ownAmulet, "-60 to Spirit");
		const short = await fresh(edit(wear(both, "Amulet", poor), own, off(own)));
		expect(short.reserved).toBeGreaterThan(short.total);
		expect(
			await said(both, {
				kind: "item",
				slot: "Amulet",
				guideText: textOf(poor),
			}),
		).toEqual(need(short));
	}, 240_000);

	test("[R-08-usable] an item that granted a buff for free leaves the player's own gem of it to pay", async () => {
		const free = `<Item id="1">
Rarity: RARE
Free Charm
Absent Amulet
Item Level: 79
Implicits: 1
Grants Skill: Level 18 ${RAGE}
+50 to Spirit
</Item>`;
		const own = skillOf(user, RAGE);
		const worn = wear(user, "Amulet", free);
		// With the gem off the amulet still gives the buff, and reserves nothing for it.
		const today = await fresh(edit(worn, own, off(own)));
		expect(today.reserved).toBeLessThan(120);
		const after = await fresh(wear(worn, "Amulet", poorer));
		expect(after.reserved).toBeGreaterThan(after.total);
		expect(
			await said(worn, {
				kind: "item",
				slot: "Amulet",
				guideText: textOf(poorer),
			}),
		).toEqual(need(after));
	}, 120_000);

	test("[R-08-usable] a passive that costs Spirit", async () => {
		// Trusted Kinship: skills that are not companions have 20 % less Reservation Efficiency.
		const today = await fresh(user);
		expect(await said(user, { kind: "node", nodeId: 41861 })).toEqual(
			need({
				reserved: Math.round(120 / 0.8) + Math.round(27 / 0.8),
				total: today.total,
			}),
		);
	}, 120_000);
});
