import { describe, expect, test } from "vitest";
import {
	anointsWith,
	diffAnoints,
	itemAnoints,
	ownedNotables,
	sameAnointSet,
	setItemAnoints,
} from "../../src/diff/anoints.ts";
import type {
	ItemFact,
	ItemsFacts,
	NodeFact,
	TreeFacts,
} from "../../src/diff/types.ts";
import { summarize } from "../../src/mcp/summary.ts";

// R-08-anoint text-edit helper and anoint units on synthetic facts (spec/R-08.md).

const base = [
	"Rarity: UNIQUE",
	"The Pandemonius",
	"Jade Amulet",
	"Implicits: 1",
	"+10 to Dexterity",
	"+30 to maximum Life",
];
const anointed = [
	"Rarity: UNIQUE",
	"The Pandemonius",
	"Jade Amulet",
	"Implicits: 2",
	"{enchant}Allocates Warlord Berserker",
	"+10 to Dexterity",
	"+30 to maximum Life",
];
const twoAnoints = [
	"Rarity: UNIQUE",
	"The Pandemonius",
	"Jade Amulet",
	"Implicits: 3",
	"{enchant}Allocates Warlord Berserker",
	"{enchant}Allocates Zarokh's Gift",
	"+10 to Dexterity",
];

describe("anoint text edits (R-08-anoint)", () => {
	test("[R-08] itemAnoints reads only `{enchant}Allocates` lines, all of them", () => {
		expect(itemAnoints(anointed.join("\n"))).toEqual(["Warlord Berserker"]);
		expect(itemAnoints(twoAnoints.join("\n"))).toEqual([
			"Warlord Berserker",
			"Zarokh's Gift",
		]);
		expect(itemAnoints(base.join("\n"))).toEqual([]);
		expect(
			itemAnoints(
				[
					"Implicits: 2",
					"{enchant}{rune}+4 to Maximum Rage",
					"{enchant}25% increased Spirit",
				].join("\n"),
			),
		).toEqual([]);
	});

	test("[R-08] add inserts after Implicits and sets N+1", () => {
		expect(setItemAnoints(base.join("\n"), ["Warlord Berserker"])).toBe(
			anointed.join("\n"),
		);
	});

	test("[R-08] remove deletes the line and sets N-1", () => {
		expect(setItemAnoints(anointed.join("\n"), [])).toBe(base.join("\n"));
		expect(setItemAnoints(twoAnoints.join("\n"), [])).toBe(
			[...twoAnoints.slice(0, 3), "Implicits: 1", "+10 to Dexterity"].join(
				"\n",
			),
		);
	});

	test("[R-08] remove fixes the Implicits line even when an anoint line sits above it", () => {
		const above = [
			"Rarity: UNIQUE",
			"{enchant}Allocates Warlord Berserker",
			"Jade Amulet",
			"Implicits: 2",
			"+10 to Dexterity",
			"+30 to maximum Life",
		];
		expect(setItemAnoints(above.join("\n"), [])).toBe(
			[
				"Rarity: UNIQUE",
				"Jade Amulet",
				"Implicits: 1",
				"+10 to Dexterity",
				"+30 to maximum Life",
			].join("\n"),
		);
	});

	test("[R-08] swap replaces in place, Implicits unchanged", () => {
		expect(setItemAnoints(anointed.join("\n"), ["Zarokh's Gift"])).toBe(
			anointed
				.map((l) =>
					l.startsWith("{enchant}Allocates")
						? "{enchant}Allocates Zarokh's Gift"
						: l,
				)
				.join("\n"),
		);
	});

	test("[R-08] a set replaces the whole set: one kept in place, the extra one removed", () => {
		expect(setItemAnoints(twoAnoints.join("\n"), ["Iron Will"])).toBe(
			[
				...twoAnoints.slice(0, 3),
				"Implicits: 2",
				"{enchant}Allocates Iron Will",
				"+10 to Dexterity",
			].join("\n"),
		);
	});

	test("[R-08] CRLF line ends are kept", () => {
		expect(setItemAnoints(base.join("\r\n"), ["Warlord Berserker"])).toBe(
			anointed.join("\r\n"),
		);
		expect(setItemAnoints(anointed.join("\r\n"), [])).toBe(base.join("\r\n"));
	});

	test("[R-08] nothing to remove leaves the text; add without Implicits is null", () => {
		expect(setItemAnoints(base.join("\n"), [])).toBe(base.join("\n"));
		expect(setItemAnoints("Rarity: RARE\nFoo\nBar", ["X"])).toBeNull();
	});

	test("[R-08] anoint sets compare ignoring order and case", () => {
		expect(
			sameAnointSet(
				["Zarokh's Gift", "Iron Will"],
				["iron will", "ZAROKH'S GIFT"],
			),
		).toBe(true);
		expect(sameAnointSet(["Iron Will"], ["Iron Will", "Zarokh's Gift"])).toBe(
			false,
		);
	});

	test("[R-08] anointsWith replaces the user anoint not on the guide item, else adds", () => {
		expect(
			anointsWith(["Iron Will"], ["Zarokh's Gift"], "Zarokh's Gift"),
		).toEqual(["Zarokh's Gift"]);
		expect(
			anointsWith(
				["iron will"],
				["Iron Will", "Zarokh's Gift"],
				"Zarokh's Gift",
			),
		).toEqual(["iron will", "Zarokh's Gift"]);
		expect(anointsWith([], ["Zarokh's Gift"], "Zarokh's Gift")).toEqual([
			"Zarokh's Gift",
		]);
	});
});

const fact = (name: string, lines: string[]): ItemFact => ({
	name,
	rarity: "UNIQUE",
	text: lines.join("\n"),
});
const items = (
	slots: [string, ItemFact | null][],
	jewels: [number, ItemFact][] = [],
): ItemsFacts => ({
	slots: slots.map(([slot, item]) => ({ slot, item })),
	jewels: jewels.map(([nodeId, item]) => ({ nodeId, item })),
});
const node = (id: number, name: string, allocMode = 0): NodeFact => ({
	id,
	name,
	type: "Notable",
	ascendancy: null,
	attribute: null,
	allocMode,
	linked: [],
});
const tree = (nodes: NodeFact[] = []): TreeFacts => ({
	treeVersion: "0_1",
	className: "Warrior",
	ascendClassName: "None",
	nodes,
});
const jewel = (anoint: string): ItemFact =>
	fact("Jewel", [
		"Rarity: RARE",
		"Jewel",
		"Ruby",
		"Implicits: 1",
		`{enchant}Allocates ${anoint}`,
	]);

describe("anoint units (R-08-anoint)", () => {
	const guide = items([["Amulet", fact("The Pandemonius", anointed)]]);
	const userAmulet = fact("The Pandemonius", base);

	test("[R-08] a notable the user lacks is a unit on the guide slot", () => {
		const user = items([["Amulet", userAmulet]]);
		expect(diffAnoints(guide, user, tree())).toEqual([
			{
				kind: "anoint",
				slot: "Amulet",
				notable: "Warlord Berserker",
				user: userAmulet,
				guideAnoints: ["Warlord Berserker"],
			},
		]);
	});

	test("[R-08] no unit when the notable is on another user item or on the tree", () => {
		const onHelmet = items([
			["Helmet", fact("Helm", anointed)],
			["Amulet", userAmulet],
		]);
		expect(diffAnoints(guide, onHelmet, tree())).toEqual([]);
		const user = items([["Amulet", userAmulet]]);
		expect(
			diffAnoints(guide, user, tree([node(5, "Warlord Berserker")])),
		).toEqual([]);
	});

	test("[R-08] notable names match case-insensitively; the unit keeps the guide's casing", () => {
		const user = items([["Amulet", userAmulet]]);
		expect(
			diffAnoints(guide, user, tree([node(5, "warlord berserker")])),
		).toEqual([]);
		const lowerGuide = items([
			["Amulet", fact("X", ["Implicits: 1", "{enchant}Allocates IRON will"])],
		]);
		expect(diffAnoints(lowerGuide, user, tree()).map((u) => u.notable)).toEqual(
			["IRON will"],
		);
	});

	test("[R-08] only active sources count as owned", () => {
		// Inactive weapon-swap item, weapon-set-2 tree node, and a jewel in an unallocated socket.
		const user = items(
			[
				["Amulet", userAmulet],
				["Weapon 1 Swap", fact("Swap Wand", anointed)],
			],
			[[200, jewel("Warlord Berserker")]],
		);
		const t = tree([node(6, "Warlord Berserker", 2)]);
		expect(ownedNotables(user, t).has("warlord berserker")).toBe(false);
		expect(diffAnoints(guide, user, t)).toHaveLength(1);
	});

	test("[R-08] an ascendancy notable with the anoint's name does not own it", () => {
		const user = items([["Amulet", userAmulet]]);
		const t = tree([
			{ ...node(6, "Warlord Berserker"), ascendancy: "Assassin" },
		]);
		expect(ownedNotables(user, t).has("warlord berserker")).toBe(false);
		expect(diffAnoints(guide, user, t)).toHaveLength(1);
	});

	test("[R-08] active jewels and weapon-set-1 nodes count as owned", () => {
		const user = items(
			[["Amulet", userAmulet]],
			[[200, jewel("Warlord Berserker")]],
		);
		expect(diffAnoints(guide, user, tree([node(200, "Jewel Socket")]))).toEqual(
			[],
		);
		const granted = items(
			[["Amulet", userAmulet]],
			[[70000, jewel("Warlord Berserker")]],
		);
		expect(diffAnoints(guide, granted, tree())).toEqual([]);
		const user2 = items([["Amulet", userAmulet]]);
		expect(
			diffAnoints(guide, user2, tree([node(6, "Warlord Berserker", 1)])),
		).toEqual([]);
	});

	test("[R-08] one unit per guide notable the user lacks on a multi-anoint item", () => {
		const g = items([["Amulet", fact("The Pandemonius", twoAnoints)]]);
		const user = items([["Amulet", userAmulet]]);
		expect(
			diffAnoints(g, user, tree()).map((u) => [u.slot, u.notable]),
		).toEqual([
			["Amulet", "Warlord Berserker"],
			["Amulet", "Zarokh's Gift"],
		]);
		const hasOne = items([["Amulet", fact("The Pandemonius", anointed)]]);
		expect(
			diffAnoints(g, hasOne, tree()).map((u) => [u.slot, u.notable]),
		).toEqual([["Amulet", "Zarokh's Gift"]]);
	});

	test("[R-08] empty user slot still yields a unit with user null", () => {
		const user = items([["Amulet", null]]);
		expect(diffAnoints(guide, user, tree())).toEqual([
			{
				kind: "anoint",
				slot: "Amulet",
				notable: "Warlord Berserker",
				user: null,
				guideAnoints: ["Warlord Berserker"],
			},
		]);
	});
});

describe("anoint units in the summary (R-08-anoint)", () => {
	test("[R-08] the compact anoint unit carries its notable", () => {
		const mainSkill = {
			group: 1,
			gem: "Frostbolt",
			CombinedDPS: 1,
			FullDPS: 0,
			TotalDPS: 1,
		};
		const out = summarize(
			{
				dpsStat: "CombinedDPS",
				weaponSetMapping: "identity",
				mainSkill: { guide: mainSkill, user: mainSkill },
				dpsComparable: true,
				config: [],
				units: [
					{
						kind: "anoint",
						slot: "Amulet",
						notable: "Warlord Berserker",
						measuredBy: "loop",
						dpsPct: 1.5,
						ehpPct: 0,
					},
				],
				rows: [],
				unmappedRows: [],
			},
			"report.md",
		);
		const parsed = JSON.parse(out) as {
			units: Array<{ id: string; notable?: string }>;
		};
		expect(parsed.units).toEqual([
			expect.objectContaining({
				id: "anoint:Amulet",
				notable: "Warlord Berserker",
			}),
		]);
	});
});
