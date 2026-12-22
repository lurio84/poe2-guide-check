import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { diffItems } from "../../src/diff/items.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { field, remarks, render } from "../engine/_cards.ts";

// R-11-card and R-11-item-lines on synthetic reports: the cases the four fixtures do not have.

const row = (key: string, dpsPercent: number, ehpPercent = 0): Row => ({
	key,
	category: "Skill gem",
	name: "PoB row name",
	dps: 0,
	dpsPercent,
	ehp: 0,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const gem = (name: string, support: boolean, enabled = true) => ({
	skillId: name,
	name,
	support,
	enabled,
	level: 1,
	corruptLevel: 0,
	quality: 0,
});

const support = (
	op: "add" | "remove",
	name: string,
	measurement: object,
	fact: object = gem(name, true),
) => ({
	kind: "support",
	op,
	groupKey: "CometPlayer",
	groupOccurrence: 1,
	gemKey: name,
	name,
	occurrence: 1,
	guide: op === "add" ? fact : null,
	user: op === "remove" ? fact : null,
	...measurement,
});

const report = (rows: Row[], units: object[], extra: object = {}) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
			user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units,
		rows,
		unmappedRows: [],
		...extra,
	}) as unknown as CompareReport;

const swap = (dpsPct: number, rowKeys: string[]) => ({
	measuredBy: "loop",
	dpsPct,
	ehpPct: 0,
	setKey: "gem-swap:2:Rage#1->Heft#1",
	note: "swap Rage for Heft",
	rowKeys,
});

describe("R-11-card: one card, one change", () => {
	test("[R-11-card] a support row's card adds that gem only and limits advice the whole swap contradicts", () => {
		const m = swap(-5, ["support:3:Heft"]);
		const card = render(
			report(
				[row("support:3:Heft", 20)],
				[support("remove", "Rage", m), support("add", "Heft", m)],
			),
		).card("support:3:Heft");
		expect(field(card, "Guide")).toBe("Heft");
		expect(field(card, "You")).toBe("(none)");
		expect(remarks(card)).toEqual([
			"Verdict: adopt the guide's version (+20.0 % DPS)",
			"Support swap (your Rage for Heft): DPS -5.0 %, EHP +0.0 %",
			"Careful: this advice is only for adding Heft alone; if you make the whole support swap, keep yours",
		]);
	});

	test("[R-11-card] a swap with the same verdict adds its figures and no limit", () => {
		const m = swap(12, ["support:3:Heft"]);
		const card = render(
			report(
				[row("support:3:Heft", 20)],
				[support("remove", "Rage", m), support("add", "Heft", m)],
			),
		).card("support:3:Heft");
		expect(remarks(card).join("\n")).toContain("DPS +12.0 %");
		expect(remarks(card).join("\n")).not.toContain("Careful");
	});

	test("[R-11-card] a paired group row no measurement claims names the enabled gems the user's group lacks", () => {
		const none = { measuredBy: "none", reason: "other", note: "x" };
		const card = render(
			report(
				[row("group:3", 20)],
				[
					support("add", "Frost Bomb", none, gem("Frost Bomb", false)),
					support("add", "Heft", none, gem("Heft", true, false)),
					support("remove", "Rage", none),
				],
				{
					unmappedRows: ["group:3"],
					groupRowPairs: {
						"group:3": { groupKey: "CometPlayer", groupOccurrence: 1 },
					},
				},
			),
		).card("group:3");
		expect(card.md[0]).toBe("Skill group: Comet");
		expect(field(card, "Guide")).toBe("Frost Bomb");
		expect(field(card, "You")).toBe("your Comet group, without these gems");
	});

	const none = { measuredBy: "none", reason: "other", note: "x" };
	const paired = {
		unmappedRows: ["group:3"],
		groupRowPairs: {
			"group:3": { groupKey: "CometPlayer", groupOccurrence: 1 },
		},
	};
	const toggled = (name: string, inGuide: boolean) => ({
		...support("add", name, none, gem(name, false, inGuide)),
		op: "toggle",
		user: gem(name, false, !inGuide),
	});

	test("[R-11-card] a gem the user's group has disabled is one the guide's group adds", () => {
		const card = render(
			report([row("group:3", 20)], [toggled("Frost Bomb", true)], paired),
		).card("group:3");
		expect(card.md[0]).toBe("Skill group: Comet");
		expect(field(card, "Guide")).toBe("Frost Bomb");
		expect(field(card, "You")).toBe("Frost Bomb (disabled)");
	});

	test("[R-11-card] a group with a missing and a disabled gem names each", () => {
		const card = render(
			report(
				[row("group:3", 20)],
				[toggled("Frost Bomb", true), support("add", "Heft", none)],
				paired,
			),
		).card("group:3");
		expect(field(card, "Guide")).toBe("Frost Bomb, Heft");
		expect(field(card, "You")).toBe(
			"Frost Bomb (disabled), your Comet group without Heft",
		);
	});

	test("[R-11-card] a paired group with no gem to name keeps the row's own name", () => {
		const card = render(
			report([row("group:3", 20)], [toggled("Frost Bomb", false)], paired),
		).card("group:3");
		expect(card.md[0]).toBe("PoB row name");
		expect(field(card, "Guide")).toBe("PoB row name");
		expect(field(card, "You")).toBe("your Comet group");
	});

	test("[R-11-card] a granted guide group with no user group shows all its gems", () => {
		const card = render(
			report([{ ...row("group:2", 20), name: "Sigil of Power + Heft" }], []),
		).card("group:2");
		expect(field(card, "Guide")).toBe("Sigil of Power, Heft");
		expect(field(card, "You")).toBe("(none)");
	});

	test("[R-11-card] a jewel measured only with its parent's sockets shows its own socket", () => {
		const jewel = (nodeId: number, name: string) => ({
			kind: "jewel",
			nodeId,
			guide: { name, rarity: "RARE", text: `Rarity: RARE\n${name}\nSapphire` },
			user: null,
			sameName: false,
			measuredBy: "loop",
			dpsPct: 0,
			ehpPct: 0,
			setKey: "jewelset:1",
		});
		const card = render(
			report(
				[row("jewel:2", 7)],
				[jewel(1, "Voices"), jewel(2, "Plague Star")],
			),
		).card("jewel:2");
		expect(card.md[0]).toBe("Jewel (socket 2)");
		expect(field(card, "Guide")).toBe("Plague Star");
		expect(field(card, "You")).toBe("(none)");
	});
});

describe("R-11-item-lines: shown text and PoB's full text", () => {
	const item = (raw: string): ItemFact => ({
		name: "Loop",
		rarity: "RARE",
		text: "Rarity: RARE\nLoop\nRuby Ring\nImplicits: 0\n+20 to maximum Life",
		raw: `Rarity: RARE\nLoop\nRuby Ring\nImplicits: 0\n${raw}`,
	});
	const items = (i: ItemFact) => ({
		slots: [{ slot: "Ring 1", item: i }],
		jewels: [],
	});

	test("[R-07] a difference only PoB's full text has is still a unit", () => {
		const a = item("{range:0.5}+(10-30) to maximum Life");
		const b = item("{range:0.51}+(10-30) to maximum Life");
		expect(diffItems(items(a), items(b))).toHaveLength(1);
		expect(diffItems(items(a), items(a))).toHaveLength(0);
	});

	test("[R-12] itemMods leaves out the item's properties and PoB's tags", () => {
		const side = (mod: string) => ({
			name: "Shell",
			rarity: "RARE",
			text: `Rarity: RARE\nShell\nVile Robe\nArmour: 9\nRunic Ward: 5\nImplicits: 1\n{enchant}{rune}${mod}\n+1 to Spirit`,
		});
		const out = JSON.parse(
			summarize(
				report(
					[row("slot:Body Armour", 5)],
					[
						{
							kind: "item",
							slot: "Body Armour",
							guide: side("+5 to Strength"),
							user: side("+9 to Strength"),
							sameName: true,
							measuredBy: "compare",
							rowKeys: ["slot:Body Armour"],
						},
					],
				),
				"r.json",
			),
		);
		expect(out.itemMods["Body Armour"]).toEqual({
			guide: ["+5 to Strength"],
			user: ["+9 to Strength"],
		});
	});
});
