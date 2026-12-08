import { describe, expect, test } from "vitest";
import { diffItems, normalizeItemText } from "../../src/diff/items.ts";
import type { ItemFact, ItemsFacts } from "../../src/diff/types.ts";

// R-07 items part on synthetic facts (no engine). Contract: contracts/R-07-items.md.

const item = (
	name: string,
	rarity: string,
	mods: string[],
	extra: string[] = [],
): ItemFact => ({
	name,
	rarity,
	text: [`Rarity: ${rarity}`, name, "Some Base", ...extra, ...mods].join("\n"),
});
const facts = (
	slots: [string, ItemFact | null][],
	jewels: [number, ItemFact][] = [],
): ItemsFacts => ({
	slots: slots.map(([slot, it]) => ({ slot, item: it })),
	jewels: jewels.map(([nodeId, it]) => ({ nodeId, item: it })),
});

describe("item diff on synthetic facts (R-07)", () => {
	test("[R-07] normalized text ignores Unique ID, League, Item Level, blank lines and a rare's own name", () => {
		const a =
			"Rarity: RARE\r\nDoom Bane\nLazuli Ring\nUnique ID: abc\nItem Level: 80\nLeague: Standard\n\n+30 to maximum Life";
		const b =
			"  Rarity: RARE\nSol Whorl\nLazuli Ring\nUnique ID: def\nItem Level: 82\n+30 to maximum Life  ";
		expect(normalizeItemText(a)).toBe(normalizeItemText(b));
		expect(normalizeItemText(a)).toBe(
			"Rarity: RARE\nLazuli Ring\n+30 to maximum Life",
		);
		// A unique keeps its name: two different uniques on the same base are different items.
		const u1 = "Rarity: UNIQUE\nMegalomaniac\nDiamond\n+1 to Level";
		const u2 = "Rarity: UNIQUE\nFrom Nothing\nDiamond\n+1 to Level";
		expect(normalizeItemText(u1)).not.toBe(normalizeItemText(u2));
		// A magic item's single name line carries its base: kept.
		expect(
			normalizeItemText(
				"Rarity: MAGIC\nBubbling Flask of the Eternal\nUnique ID: x",
			),
		).toBe("Rarity: MAGIC\nBubbling Flask of the Eternal");
	});

	test("[R-07] same unique with different mods is one unit flagged sameName; identical copies give none", () => {
		const rule80 = item(
			"Atziri's Rule",
			"UNIQUE",
			["20% increased maximum Life"],
			["Unique ID: 1"],
		);
		const rule80b = item(
			"Atziri's Rule",
			"UNIQUE",
			["20% increased maximum Life"],
			["Unique ID: 2"],
		);
		const rule60 = item("Atziri's Rule", "UNIQUE", [
			"15% increased maximum Life",
		]);
		const user = facts([
			["Weapon 1", rule80],
			["Helmet", rule80],
		]);
		const guide = facts([
			["Weapon 1", rule60],
			["Helmet", rule80b],
		]);
		expect(diffItems(guide, user)).toEqual([
			{
				kind: "item",
				slot: "Weapon 1",
				user: rule80,
				guide: rule60,
				sameName: true,
			},
		]);
		expect(diffItems(user, user)).toEqual([]);
	});

	test("[R-07] empty vs filled slots, weapon-swap slots, slot order user-first then guide-only", () => {
		const bow = item("Widowhail", "UNIQUE", ["+50% bow damage"]);
		const ring = item("Sol Whorl", "RARE", ["+30 to maximum Life"]);
		const user = facts([
			["Weapon 1", null],
			["Weapon 1 Swap", bow],
			["Ring 1", ring],
			["Ring 3", null],
		]);
		const guide = facts([
			["Ring 3", ring],
			["Ring 1", null],
			["Weapon 1", bow],
			["Weapon 1 Swap", null],
			["Charm 1", null],
			["Arm 1", ring],
		]);
		expect(diffItems(guide, user)).toEqual([
			{
				kind: "item",
				slot: "Weapon 1",
				user: null,
				guide: bow,
				sameName: false,
			},
			{
				kind: "item",
				slot: "Weapon 1 Swap",
				user: bow,
				guide: null,
				sameName: false,
			},
			{
				kind: "item",
				slot: "Ring 1",
				user: ring,
				guide: null,
				sameName: false,
			},
			{
				kind: "item",
				slot: "Ring 3",
				user: null,
				guide: ring,
				sameName: false,
			},
			{ kind: "item", slot: "Arm 1", user: null, guide: ring, sameName: false },
		]);
	});

	test("[R-07] jewels: one unit per differing socket, ascending; a timeless jewel is one unit", () => {
		const heroicA = item("Heroic Tragedy", "UNIQUE", [
			"Remembrancing 1234 songworthy deeds by the line of Vorana",
		]);
		const heroicB = item("Heroic Tragedy", "UNIQUE", [
			"Remembrancing 5678 songworthy deeds by the line of Olroth",
		]);
		const emerald = item("Bramble Creed", "RARE", ["+10% to Cold Resistance"]);
		const emerald2 = item("Eagle Delirium", "RARE", [
			"+10% to Cold Resistance",
		]);
		const user = facts(
			[],
			[
				[61419, heroicA],
				[7960, emerald],
				[100, emerald],
			],
		);
		const guide = facts(
			[],
			[
				[7960, emerald2],
				[61419, heroicB],
				[32763, emerald],
			],
		);
		// 7960: rares with different names but the same mods are the same item.
		expect(diffItems(guide, user)).toEqual([
			{
				kind: "jewel",
				nodeId: 100,
				user: emerald,
				guide: null,
				sameName: false,
			},
			{
				kind: "jewel",
				nodeId: 32763,
				user: null,
				guide: emerald,
				sameName: false,
			},
			{
				kind: "jewel",
				nodeId: 61419,
				user: heroicA,
				guide: heroicB,
				sameName: true,
			},
		]);
	});

	test("[R-07] item units come before jewel units", () => {
		const a = item("A", "UNIQUE", ["x"]);
		const b = item("B", "UNIQUE", ["y"]);
		const d = diffItems(
			facts([["Belt", a]], [[5, a]]),
			facts([["Belt", b]], [[5, b]]),
		);
		expect(d.map((u) => u.kind)).toEqual(["item", "jewel"]);
	});
});
