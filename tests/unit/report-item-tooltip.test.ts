import { describe, expect, test } from "vitest";
import { HTML_JS } from "../../src/report/html-script.ts";
import {
	itemClassOfSlot,
	itemTooltip,
	parseItemText,
} from "../../src/report/item-tooltip.ts";

const text = (lines: string[]) => ({
	name: "x",
	rarity: "RARE",
	text: lines.join("\n"),
});
const GLOVES = [
	"Rarity: RARE",
	"Havoc Talons",
	"Barbed Bracers",
	"Evasion: 805",
	"Unique ID: abc",
	"Item Level: 81",
	"Quality: 20",
	"Sockets: S S",
	"Rune: Greater Iron Rune",
	"Rune: Rabbit Idol",
	"LevelReq: 75",
	"Implicits: 3",
	"{enchant}{rune}18% increased Armour, Evasion and Energy Shield",
	"{enchant}{rune}Bonded: +20 to maximum Life",
	"Can roll Marksman modifiers",
	"+102 to Evasion Rating",
	"+44 to maximum Life",
];
const PAIR = [
	"Rarity: RARE",
	"Skull Nails",
	"Massive Mitts",
	"Armour: 485",
	"Item Level: 80",
	"Quality: 20",
	"LevelReq: 80",
	"Implicits: 0",
	"+29 to maximum Life",
];
const parse = (lines: string[]) => {
	const p = parseItemText(text(lines));
	if (!p) throw new Error("no item");
	return p;
};

describe("R-11-html item tooltip: game property order", () => {
	test("[R-11-html] properties run class, Quality, defences, Item Level; Sockets and rune names are not text", () => {
		const t = itemTooltip("Gloves", parse(GLOVES), parse(PAIR));
		expect(t.cls).toBe("Gloves");
		expect(t.props).toEqual([
			["Quality", "+20%", 1],
			["Evasion Rating", "805", 1],
			["Item Level", "81", 0],
		]);
		const shown = JSON.stringify(t.props);
		expect(shown).not.toContain("Sockets");
		expect(shown).not.toContain("Rune");
		expect(t.sockets).toBe(2);
	});

	test("[R-11-html] Requires is one 'Level N' line, shown only when the paired slot differs", () => {
		expect(itemTooltip("Gloves", parse(GLOVES), parse(PAIR)).req).toBe(
			"Level 75",
		);
		const same = PAIR.map((l) => (l === "LevelReq: 80" ? "LevelReq: 75" : l));
		const t = itemTooltip("Gloves", parse(GLOVES), parse(same));
		expect(t.req).toBeNull();
		expect(t.props.map((p) => p[0])).toContain("Item Level");
		expect(itemTooltip("Gloves", parse(GLOVES), null).req).toBeNull();
		const zero = (l: string[]) =>
			l.map((x) => (x.startsWith("LevelReq") ? "LevelReq: 0" : x));
		expect(
			itemTooltip("Jewel socket 1", parse(zero(GLOVES)), parse(PAIR)).req,
		).toBeNull();
	});

	test("[R-11-html] rune effects form their own block before the implicits; explicits stay apart", () => {
		const t = itemTooltip("Gloves", parse(GLOVES), parse(PAIR));
		expect(t.runeMods.map((m) => m.text)).toEqual([
			"18% increased Armour, Evasion and Energy Shield",
			"Bonded: +20 to maximum Life",
		]);
		expect(t.implicits.map((m) => m.text)).toEqual([
			"Can roll Marksman modifiers",
		]);
		expect(t.explicits.map((m) => m.text)).toEqual([
			"+102 to Evasion Rating",
			"+44 to maximum Life",
		]);
	});

	test("[R-11-html] rune names with no effect lines fall back to one 'Runes: …' line in the rune block", () => {
		const bare = GLOVES.filter((l) => !l.includes("{rune}")).map((l) =>
			l === "Implicits: 3" ? "Implicits: 1" : l,
		);
		const t = itemTooltip("Gloves", parse(bare), parse(PAIR));
		expect(t.runeMods.map((m) => m.text)).toEqual([
			"Runes: Greater Iron Rune, Rabbit Idol",
		]);
	});

	test("[R-11-html] a defence is plain white with no quality and no mod raising it", () => {
		const plain = [
			"Rarity: RARE",
			"A",
			"Massive Mitts",
			"Armour: 120",
			"Quality: 0",
			"Implicits: 0",
			"+10 to Strength",
		];
		const t = itemTooltip("your Gloves Swap", parse(plain), null);
		expect(t.props).toEqual([["Armour", "120", 0]]);
		expect(t.cls).toBe("Gloves");
	});

	test("[R-11-html] item class comes from the slot; weapon slots name none", () => {
		expect(itemClassOfSlot("Ring 2")).toBe("Ring");
		expect(itemClassOfSlot("Body Armour")).toBe("Body Armour");
		expect(itemClassOfSlot("Jewel socket 61419")).toBe("Jewel");
		expect(itemClassOfSlot("Weapon 1 Swap")).toBeNull();
	});

	test("[R-11] Corrupted, Twice Corrupted and Mirrored are the item's state, not mods", () => {
		const it = parse([
			"Rarity: RARE",
			"Glyph Turn",
			"Sapphire Ring",
			"Implicits: 1",
			"+20% to Cold Resistance",
			"+29 to maximum Life",
			"Twice Corrupted",
			"Mirrored",
		]);
		const t = itemTooltip("Ring 1", it, null);
		expect(t.states).toEqual(["Twice Corrupted", "Mirrored"]);
		expect(t.explicits.map((m) => m.text)).toEqual(["+29 to maximum Life"]);
		expect(HTML_JS).toContain("it.states.map(");
		expect(itemTooltip("Gloves", parse(GLOVES), null).states).toEqual([]);
	});
});
