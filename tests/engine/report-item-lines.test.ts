import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { field, mods, type Rendered, render } from "./_cards.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11-item-lines (spec/R-11.md "Item text is what Path of Building applies"). Target tests written by Claude
// before the implementation. Bug audit 2026-12-22: item texts carry every variant of a unique picked in PoB and
// `{range:x}(a-b)` instead of the roll, and the cards, tooltips and MCP `itemMods` showed them as real mods.
// Two Atziri's Splendour with different variants and rolls gave "EHP +18.4 %" and no mod line at all.
//
// The truth is PoB's own text of each equipped item: `exportBuildFile` runs PoB's build exporter, whose
// `ItemAdditionalText` prints the lines that apply (CheckModLineVariant) through `itemLib.formatModLine`.
//
// The pair is the F4 user on both sides, so only the items below differ:
// - Body Armour: Atziri's Splendour from PoB's unique list on both sides (variant groups, other rolls);
// - Ring 1: the same crafted rare with other rolls;
// - Belt, Charm 1 (guide): Headhunter (base variants) and Rite of Passage (variants) as saved in the F6 guide;
// - Helmet (guide): the F4 guide's, copied from the game. The user can wear it, or it would be no card
//   (R-11-usable): its level is the user's here, and Ring 1 gives both sides the Intelligence it needs.

const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}.txt`, "utf8"));

/** Atziri's Splendour as PoB's unique list has it, with one variant per group and every roll at `range`. */
function splendour(slot: number, defence: number, range: number): string {
	const list = readFileSync(
		join(runtimePaths().pob2, "src/Data/Uniques/body.lua"),
		"utf8",
	).replaceAll("\r", "");
	const text = /Atziri's Splendour\n[\s\S]*?(?=\n\]\])/.exec(list)?.[0];
	if (!text) throw new Error("Atziri's Splendour not in PoB's unique list");
	return `Rarity: UNIQUE\n${text}`
		.replace(
			/^Implicits:/m,
			`Selected Variant Group: 1=${slot}\nSelected Variant Group: 2=${defence}\nImplicits:`,
		)
		.replace(/\+?\(\d+-\d+\)/g, `{range:${range}}$&`);
}

const ring = (name: string, range: number) => `Rarity: RARE
${name}
Ruby Ring
Crafted: true
Item Level: 80
Implicits: 1
{range:0.5}+(20-30)% to Fire Resistance
{range:${range}}+(100-119) to maximum Life
{range:${range}}+(20-40)% to Cold Resistance
+20 to Intelligence`;

/** Text of the item called `name` in a build. */
function savedItem(xml: string, name: string): string {
	const item = [...xml.matchAll(/<Item id="\d+"[^>]*>([\s\S]*?)<\/Item>/g)]
		.map((m) => (m[1] ?? "").replace(/<ModRange[^>]*\/>/g, "").trim())
		.find((t) => t.split("\n")[1]?.trim() === name);
	if (!item) throw new Error(`no item "${name}"`);
	return item;
}

function equip(xml: string, items: [slot: string, text: string][]): string {
	let out = xml;
	const add = (from: RegExp, to: string) => {
		const next = out.replace(from, to);
		if (next === out) throw new Error(`no match for ${from}`);
		out = next;
	};
	items.forEach(([slot, text], i) => {
		add(
			new RegExp(`(itemId=")\\d+("[^>]* name="${slot}"/>)`),
			`$1${901 + i}$2`,
		);
		add(
			/<ItemSet id="1"/,
			`<Item id="${901 + i}">\n${text}\n</Item>\n<ItemSet id="1"`,
		);
	});
	return out;
}

type Lines = Record<string, string[]>;
/** PoB slot of a `.build` inventory entry, for the slots read here. */
const SLOT: Record<string, string> = {
	"BodyArmour1 0": "Body Armour",
	"Belt1 0": "Belt",
	"Ring1 0": "Ring 1",
	"Helm1 0": "Helmet",
	"Flask1 2": "Charm 1",
	"Weapon1 0": "Weapon 1",
	"Offhand1 0": "Weapon 2",
};

/** Mod lines of each equipped item as PoB prints them (item name, base and colours removed). */
async function pobLines(host: EngineHost, xml: string): Promise<Lines> {
	await host.call("load", { xml });
	const { json } = await host.call<{ json: string }>("exportBuildFile", {});
	const { inventory_slots } = JSON.parse(json) as {
		inventory_slots: {
			inventory_id: string;
			slot_x: number;
			additional_text: string;
		}[];
	};
	const out: Lines = {};
	for (const s of inventory_slots) {
		const slot = SLOT[`${s.inventory_id} ${s.slot_x}`];
		if (!slot) continue;
		// Header: "<colour>{<b>{Name\nBase}}\n", then one "<colour>{line}" per mod.
		const body = s.additional_text.slice(s.additional_text.indexOf("}}") + 2);
		out[slot] = body
			.split("\n")
			.map((l) => l.replace(/^<[^>]*>\{(.*)\}$/, "$1").trim())
			.filter((l) => l.length > 0);
	}
	return out;
}

const only = (a: string[] = [], b: string[] = []) =>
	a.filter((l) => !b.includes(l));

/** Lines the HTML page (cards and tooltip data) does not hold. */
const notOnPage = (lines: string[]) =>
	lines.filter((l) => !out.page.includes(l));

const RANGE = /\(-?\d+(\.\d+)?--?\d+(\.\d+)?\)/;
/** Lines of the choices nobody selected, in the four items with variants. */
const UNSELECTED =
	/as though it was also (Gloves|a Shield)|increased Evasion Rating|increased Armour and Evasion|increased Armour and Energy Shield|increased Evasion and Energy Shield|charges per Second|Spirit Of The (Owl|Serpent|Primate|Bear|Boar|Ox|Stag|Cat)/;
const VARIANT_META = /Variant|\{(range|variant|group|base|version|tags):/;
const SLOTS = ["Body Armour", "Ring 1", "Belt", "Helmet"] as const;

let host: EngineHost;
let compare: CompareReport;
let out: Rendered;
let guide: Lines;
let user: Lines;
let aloneEhp: { before: number; after: number };

beforeAll(async () => {
	host = new EngineHost();
	const base = xmlOf("F4/user");
	const f6 = xmlOf("F6/guide");
	const body = splendour(1, 5, 1);
	const userXml = equip(base, [
		["Body Armour", splendour(3, 6, 0)],
		["Ring 1", ring("My Loop", 0)],
	]);
	const guideXml = equip(base, [
		["Body Armour", body],
		["Ring 1", ring("Guide Loop", 1)],
		["Belt", savedItem(f6, "Headhunter")],
		["Charm 1", savedItem(f6, "Rite of Passage")],
		[
			"Helmet",
			savedItem(xmlOf("F4/guide"), "Foe Shelter").replace(
				"LevelReq: 70",
				"LevelReq: 64",
			),
		],
	]);
	guide = await pobLines(host, guideXml);
	user = await pobLines(host, userXml);
	compare = await compareReport(host, guideXml, userXml);
	out = render(compare);
	// The user's EHP with only the guide's body armour swapped in, in the weapon set the report measured.
	const set = compare.basis.ehpWeaponSet?.user.measured;
	const ehp = async (xml: string) => {
		await host.call("load", {
			xml: xml.replaceAll('weaponSet="1"', `weaponSet="${set}"`),
		});
		const c = await host.call<{ output: { TotalEHP: number } }>("calc", {
			keys: ["TotalEHP"],
		});
		return c.output.TotalEHP;
	};
	aloneEhp = {
		before: await ehp(userXml),
		after: await ehp(
			equip(base, [
				["Body Armour", body],
				["Ring 1", ring("My Loop", 0)],
			]),
		),
	};
}, 300_000);
afterAll(async () => {
	await host.shutdown();
	await shutdownReportHost();
});

describe("R-11-item-lines: controls", () => {
	test("[R-11] PoB's own text of the pair holds the chosen variants and the rolls", () => {
		expect(guide["Body Armour"]).toEqual([
			"+1 to Level of all Corrupted Skill Gems",
			"Only Soul Cores can be Socketed in this item",
			"This item gains bonuses from Socketed Soul Cores as though it was also a Helmet",
			"Has no Attribute Requirements",
			"120% increased Armour, Evasion and Energy Shield",
			"+20% to all Elemental Resistances",
			"Skills from Corrupted Gems have 50% of Mana Costs Converted to Life Costs",
		]);
		expect(only(user["Body Armour"], guide["Body Armour"])).toEqual([
			"This item gains bonuses from Socketed Soul Cores as though it was also Boots",
			"200% increased Armour",
			"+10% to all Elemental Resistances",
		]);
		expect(only(guide["Ring 1"], user["Ring 1"])).toEqual([
			"+119 to maximum Life",
			"+40% to Cold Resistance",
		]);
		expect(only(user["Ring 1"], guide["Ring 1"])).toEqual([
			"+100 to maximum Life",
			"+20% to Cold Resistance",
		]);
		expect(guide.Belt).toContain("25% increased Stun Threshold");
		// PoB has no roll for this line and prints its range.
		expect(guide["Charm 1"]).toEqual([
			"Used when you kill a Rare or Unique enemy",
			"Possessed by Spirit Of The Wolf for (10-20) seconds on use",
		]);
		for (const l of [guide, user].flatMap((x) => Object.values(x).flat()))
			expect(l).not.toMatch(UNSELECTED);
	});

	test("[R-11] a card with two items copied from the game keeps every line", () => {
		expect(out.card("slot:Helmet").md).toEqual([
			"Helmet",
			"Guide: Foe Shelter",
			"You: Skull Glance",
			"On your build: DPS +0.0 %, EHP +46.8 %",
			"Verdict: adopt the guide's version (+46.8 % EHP)",
			"Mod: Guide has: 165% increased Energy Shield",
			"Mod: You have: +53 to Armour",
			"Mod: Guide has: +30 to maximum Life",
			"Mod: You have: +16 to maximum Energy Shield",
			"Mods shown: 4 of 16 that differ",
		]);
	});

	test("[R-11] the page keeps every mod of the items copied from the game", () => {
		const lines = [
			...(guide.Helmet ?? []),
			...(user.Helmet ?? []),
			...(user.Belt ?? []),
		];
		expect(lines.length).toBeGreaterThan(15);
		expect(notOnPage(lines)).toEqual([]);
	});

	test("[R-08] the measured change is still PoB's own item, not the shown text", () => {
		const unit = compare.units.find(
			(u) => u.kind === "item" && u.slot === "Body Armour",
		) as { measuredBy: string; ehpPct?: number };
		expect(unit.measuredBy).toBe("loop");
		expect(unit.ehpPct).toBeCloseTo(
			(aloneEhp.after / aloneEhp.before - 1) * 100,
			6,
		);
	});
});

describe("R-11-item-lines: cards and tooltips", () => {
	test("[R-11-item-lines] a card with the same unique on both sides shows the variants and rolls that differ", () => {
		const card = out.titled("Body Armour");
		expect(field(card, "Guide")).toBe("Atziri's Splendour");
		expect(mods(card).toSorted()).toEqual(
			[
				...only(guide["Body Armour"], user["Body Armour"]).map(
					(l) => `Guide has: ${l}`,
				),
				...only(user["Body Armour"], guide["Body Armour"]).map(
					(l) => `You have: ${l}`,
				),
			].toSorted(),
		);
	});

	test("[R-11-item-lines] a card with two rares that differ only in rolls shows both values", () => {
		expect(mods(out.card("slot:Ring 1")).toSorted()).toEqual([
			"Guide has: +119 to maximum Life",
			"Guide has: +40% to Cold Resistance",
			"You have: +100 to maximum Life",
			"You have: +20% to Cold Resistance",
		]);
	});

	test("[R-11-item-lines] the page holds every line PoB applies, with its roll", () => {
		const lines = SLOTS.flatMap((s) => [
			...(guide[s] ?? []),
			...(user[s] ?? []),
		]);
		expect(notOnPage(lines)).toEqual([]);
	});

	test("[R-11-item-lines] the page holds no unselected variant, range or variant metadata", () => {
		// Only the item data and the visible text: the page's own scripts are code.
		const text = out.page
			.split("\n")
			.filter((l) => /Splendour|Headhunter|Loop/.test(l))
			.join("\n");
		expect(text).toContain("Headhunter");
		expect(text).not.toMatch(UNSELECTED);
		expect(text).not.toMatch(RANGE);
		expect(text).not.toMatch(VARIANT_META);
	});

	test("[R-11-item-lines] F7: the item cards and the weapon's tooltip show the player's rolls, not their ranges", async () => {
		const f7 = render(await fixtureReport("F7", "pinnacle-boss"));
		const truth = await pobLines(host, xmlOf("F7/user"));
		// Weapon 1 has no card since R-11-usable (the user cannot wear the guide's): its rolls are on the page below.
		for (const slot of ["Weapon 2", "Helmet"]) {
			const mine = mods(f7.card(`slot:${slot}`))
				.filter((m) => m.startsWith("You have: "))
				.map((m) => m.slice("You have: ".length));
			expect(mine.length, slot).toBeGreaterThan(0);
			for (const l of mine) expect(truth[slot], slot).toContain(l);
		}
		const rolls = truth["Weapon 1"] ?? [];
		expect(rolls.length).toBeGreaterThan(3);
		expect(rolls.filter((l) => !f7.page.includes(l))).toEqual([]);
		expect(f7.page).toContain("27% of Damage as Extra Fire Damage");
		expect(f7.page).not.toContain("(25-27)%");
	}, 300_000);
});

describe("R-12 itemMods", () => {
	type Side = { guide: string[]; user: string[] };
	const itemMods = () =>
		(
			JSON.parse(summarize(compare, "r.json")) as {
				itemMods: Record<string, Side>;
			}
		).itemMods;

	test("[R-12] control: the mods of a belt copied from the game are listed as they are", () => {
		expect(itemMods().Belt?.user).toEqual(user.Belt);
	});

	test("[R-12-item-lines] itemMods lists the lines PoB applies on one side only, with their rolls", () => {
		const got = itemMods();
		for (const slot of [...SLOTS, "Charm 1"]) {
			expect(got[slot]?.guide, slot).toEqual(
				expect.arrayContaining(only(guide[slot], user[slot])),
			);
			expect(got[slot]?.user, slot).toEqual(
				expect.arrayContaining(only(user[slot], guide[slot])),
			);
		}
	});

	test("[R-12-item-lines] itemMods holds no PoB tag, range, unselected variant or variant metadata", () => {
		const got = itemMods();
		for (const slot of [...SLOTS, "Charm 1"]) {
			const applied = [...(guide[slot] ?? []), ...(user[slot] ?? [])];
			const rest = [
				...(got[slot]?.guide ?? []),
				...(got[slot]?.user ?? []),
			].filter((l) => !applied.includes(l));
			for (const l of rest) {
				expect(l, slot).not.toMatch(/[{}]|Variant|Heavy Belt/);
				expect(l, slot).not.toMatch(RANGE);
				expect(l, slot).not.toMatch(UNSELECTED);
			}
		}
	});
});

describe("R-32b: uniques a .build guide names", () => {
	test("[R-32b] a unique rebuilt by name shows none of its variants anywhere", async () => {
		const file = parseBuildFile(
			JSON.stringify({
				name: "t",
				ascendancy: "Druid1",
				passives: [],
				skills: [],
				inventory_slots: [
					{
						inventory_id: "BodyArmour1",
						slot_x: 0,
						slot_y: 0,
						unique_name: "Atziri's Splendour (Boots)",
					},
				],
			}),
		);
		const { xml } = await host.call<{ xml: string }>("fromBuildFile", {
			build: file,
		});
		expect(xml).toContain("as though it was also Gloves");
		const partial = await compareReport(host, xml, xmlOf("F4/user"), {
			guideSource: "build-file",
		});
		const r = render(partial);
		for (const text of [r.md, r.page, summarize(partial, "r.json")]) {
			expect(text).not.toContain("as though it was also");
			expect(text).not.toContain("Selected Variant");
		}
		expect(r.md).toContain("Atziri's Splendour");
	}, 120_000);
});
