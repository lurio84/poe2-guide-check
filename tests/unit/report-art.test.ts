import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import {
	type ArtManifest,
	loadArt,
	NO_ART,
	type ReportArt,
} from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	type ArtRow,
	itemKey,
	renderArtLayer,
} from "../../src/report/html-art.ts";
import { ART_JS } from "../../src/report/html-art-script.ts";
import { buildFullReport, GGG_NOTICE } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-html art (spec/R-11.md): game art from the shipped manifest, inlined; missing art never breaks the page.

const manifest: ArtManifest = {
	format: 1,
	frames: { "sep-rare": "ui/sep-rare.webp", "slot-weapon": "ui/w.webp" },
	gems: {
		Spark: ["int", 0, "gems/spark.webp"],
		"Elemental Focus": ["int", 1, null],
	},
	uniques: { Headhunter: "items/u-headhunter.webp" },
	bases: {
		"Heavy Belt": ["Belt", 0, "items/b-heavy-belt.webp"],
		"Reaping Staff": ["Staff", 2, "items/b-reaping-staff.webp"],
		"Dueling Wand": ["Wand", 1, null],
		Staff: ["Staff", 2, null],
	},
	trees: ["0_5", "0_4"],
	passives: {
		"7777": [["Breaking Point", "notable", "passives/bp.webp", "0_5 0_4"]],
		"42": [
			["Old Name", "normal", "passives/old.webp", "0_4"],
			["New Name", "notable", "passives/new.webp", "0_5"],
		],
	},
};
/** Every file reads as a few bytes except the ones listed as missing. */
const fakeArt = (missing: string[] = []): ReportArt => ({
	manifest,
	read: (f) => (missing.includes(f) ? null : Buffer.from(`img:${f}`)),
});
const icons = (html: string) =>
	JSON.parse(
		/<script type="application\/json" id="poe2gc-icons">([\s\S]*?)<\/script>/.exec(
			html,
		)?.[1] ?? "{}",
	);
const side = (slot: string, rarity: string, name: string, base = "") => ({
	slot,
	item: name ? { rarity, name, base } : null,
});
const itemRow = (
	key: string,
	guide: ArtRow["items"] extends infer T
		? T extends { guide: infer G }
			? G
			: never
		: never,
	user: typeof guide,
): ArtRow => ({
	key,
	name: key,
	category: "Item",
	detail: {},
	items: { guide, user },
});
const layer = (rows: ArtRow[], art = fakeArt(), md = "", tv = "0_5") =>
	renderArtLayer(
		{ md, mainSkill: { guide: "Spark", user: "Spark" }, treeVersion: tv, rows },
		art,
	);

describe("R-11-html art: manifest lookup and fallbacks", () => {
	test("[R-11-html] item art by exact key: unique art, else base art; a magic item's base is found inside its name", () => {
		const hh = side("Belt", "UNIQUE", "Headhunter", "Heavy Belt");
		const rareBelt = side("Belt", "RARE", "Doom Cord", "Heavy Belt");
		const magic = side("Weapon 1", "MAGIC", "Vicious Reaping Staff of Ire");
		const html = layer([itemRow("slot:Belt", [hh, rareBelt], [magic])]);
		const m = icons(html);
		const cls = (s: typeof hh) => m.items[itemKey(s.item as never)];
		expect(cls(hh)).toMatch(/^ii-\d+$/);
		expect(cls(rareBelt)).toMatch(/^ii-\d+$/);
		expect(cls(hh)).not.toBe(cls(rareBelt));
		expect(cls(magic)).toMatch(/^ii-\d+$/);
		expect(m.hands[itemKey(magic.item as never)]).toBe(2);
		// each image is embedded once, as a data: URI
		const uri = Buffer.from("img:items/b-heavy-belt.webp").toString("base64");
		expect(html.split(uri).length - 1).toBe(1);
		expect(html).toContain(
			`.${cls(rareBelt)}{background-image:url(data:image/webp;base64,${uri})}`,
		);
	});

	test("[R-11-html] missing art falls back: no class for a missing file, no frame variables, art-off flag in the script", () => {
		const hh = side("Belt", "UNIQUE", "Headhunter", "Heavy Belt");
		const art = fakeArt([
			"items/u-headhunter.webp",
			"items/b-heavy-belt.webp",
			"gems/spark.webp",
		]);
		const html = layer([itemRow("slot:Belt", [hh], [])], art);
		const m = icons(html);
		expect(m.items).toEqual({});
		expect(m.gems.Spark).toEqual({ a: "int", s: false, c: null });
		const none = layer([itemRow("slot:Belt", [hh], [])], NO_ART);
		expect(icons(none).frames).toEqual({});
		expect(icons(none).slots).toEqual({});
		expect(none).not.toMatch(/--sep-rare:url/);
		expect(ART_JS).toContain('classList.add("art-off")');
	});

	test("[R-11-html] names are looked up as own keys only (no prototype hits)", () => {
		const evil = side("Belt", "UNIQUE", "constructor", "__proto__");
		const m = icons(layer([itemRow("slot:Belt", [evil], [])]));
		expect(m.items).toEqual({});
		expect(m.hands).toEqual({});
		expect(ART_JS).not.toMatch(/D\.(gems|tree|treeNames|slots|frames|items)\[/);
	});

	test("[R-11-html] passive art: the tree version whose names match the rows wins", () => {
		const row = (key: string, name: string): ArtRow => ({
			key,
			name,
			category: "Tree",
			detail: {},
			items: null,
		});
		const m = icons(layer([row("node:42", "Old Name")], fakeArt(), "", "0_5"));
		expect(m.tree["42"]).toMatchObject({ k: "normal", n: "Old Name" });
		const m2 = icons(layer([row("node:42", "New Name")]));
		expect(m2.tree["42"]).toMatchObject({ k: "notable", n: "New Name" });
	});

	test("[R-11-html] a two-handed main hand leaves no off-hand placeholder; a one-handed one keeps it", () => {
		const staff = side("Weapon 1", "RARE", "Victory Spire", "Reaping Staff");
		const wand = side("Weapon 1", "RARE", "Empyrean Needle", "Dueling Wand");
		const emptyOff = side("Weapon 2", "", "");
		const swapStaff = side(
			"Weapon 1 Swap",
			"RARE",
			"Grim Song",
			"Reaping Staff",
		);
		const emptySwapOff = side("Weapon 2 Swap", "", "");
		const m = icons(
			layer([
				itemRow(
					"set",
					[staff, emptyOff, swapStaff, emptySwapOff],
					[wand, emptyOff],
				),
			]),
		);
		expect(m.no2h).toEqual({ "0|guide|1": 1, "0|guide|3": 1 });
	});

	test("[R-11-html] two-handed detection does not need the art: no off-hand placeholder with NO_ART either", () => {
		const staff = side("Weapon 1", "RARE", "Victory Spire", "Reaping Staff");
		const magic = side(
			"Weapon 1 Swap",
			"MAGIC",
			"Vicious Reaping Staff of Ire",
		);
		const m = icons(
			layer(
				[
					itemRow(
						"set",
						[
							staff,
							side("Weapon 2", "", ""),
							magic,
							side("Weapon 2 Swap", "", ""),
						],
						[],
					),
				],
				NO_ART,
			),
		);
		expect(m.items).toEqual({});
		expect(m.no2h).toEqual({ "0|guide|1": 1, "0|guide|3": 1 });
	});

	test("[R-11-html] art script cannot close its own tag and loads nothing", () => {
		expect(ART_JS.toLowerCase()).not.toContain("<script");
		expect(ART_JS.toLowerCase()).not.toContain("</script");
		expect(ART_JS).not.toMatch(
			/fetch\(|XMLHttpRequest|import\(|new Image|eval\(/,
		);
	});
});

// ---------------------------------------------------------------- whole page, with and without the shipped art

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};
const row = (o: Partial<Row> & { key: string }): Row => ({
	category: "Tree",
	name: `Name ${o.key}`,
	dps: 0,
	dpsPercent: 0,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
	...o,
});
const skill = {
	group: 1,
	gem: "Spark",
	CombinedDPS: 1000,
	FullDPS: 0,
	TotalDPS: 1000,
};
const compare = {
	basis: {
		config: "each build's own active set",
		preset: "pinnacle-boss",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: { guide: skill, user: skill },
	dpsComparable: true,
	config: [],
	units: [],
	rows: [
		row({ key: "node:7777", name: "Breaking Point", dpsPercent: 4.2, dps: 1 }),
		row({
			key: "support:Spark:Elemental Focus",
			category: "Support",
			name: "Elemental Focus",
			dpsPercent: 2,
			dps: 1,
		}),
	],
	unmappedRows: [],
} as unknown as CompareReport;
const strip = (html: string) =>
	html
		.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
		.replace(/<[^>]+>/g, " ")
		.replace(/&#39;/g, "'")
		.replace(/\s+/g, " ");

describe("R-11-html art: whole page", () => {
	const full = buildFullReport(compare, version);

	test("[R-11-html] with no art at all the page still renders the same visible text and its notice", () => {
		const withArt = renderHtml(full, fakeArt());
		const without = renderHtml(full, NO_ART);
		expect(strip(without)).toBe(strip(withArt));
		expect(strip(without)).toContain(GGG_NOTICE);
		expect(without).toContain('id="poe2gc-icons"');
	});

	test("[R-11-html] with the shipped art inlined the page references nothing over the network", () => {
		const art = loadArt();
		expect(art).not.toBe(NO_ART);
		const html = renderHtml(full, art);
		expect(html).toMatch(/url\(data:image\/webp;base64,/);
		expect(html).not.toMatch(/\b(src|href)\s*=\s*["']?\s*(https?:)?\/\//i);
		expect(html).not.toMatch(/url\(\s*["']?\s*(https?:)?\/\//i);
		expect(html).not.toMatch(/https?:\/\//i);
		expect(html).not.toMatch(/@import|<link\b/i);
	});

	test("[R-11-html] the art folder resolves from the package root and rejects paths outside it", () => {
		const art = loadArt();
		expect(art.manifest.trees.length).toBeGreaterThan(0);
		expect(art.read("../../package.json")).toBeNull();
		expect(art.read("manifest.json")).toBeNull();
		const f = Object.values(art.manifest.frames)[0] ?? "";
		expect(art.read(f)?.length ?? 0).toBeGreaterThan(0);
	});
});
