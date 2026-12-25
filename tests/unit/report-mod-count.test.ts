import { expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { itemMods } from "../../src/report/top-detail.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11 top detail (spec/R-11.md): a card lists at most 4 differing mods, and says when there are more.

const VERSION: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const item = (name: string, mods: string[]) => ({
	name,
	rarity: "RARE",
	text: [
		"Rarity: RARE",
		name,
		"Leather Belt",
		"Implicits: 0",
		"+1 to Spirit",
		...mods,
	].join("\n"),
});

const page = (guide: string[], user: string[]) => {
	const full = buildFullReport(
		{
			basis: { config: "each build's own active set", preset: "none" },
			dpsStat: "CombinedDPS",
			weaponSetMapping: "identity",
			mainSkill: {
				guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
				user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
			},
			dpsComparable: true,
			config: [],
			units: [
				{
					kind: "item",
					slot: "Belt",
					guide: item("Guide Belt", guide),
					user: item("My Belt", user),
					measuredBy: "compare",
					rowKeys: ["slot:Belt"],
				},
			],
			rows: [
				{
					key: "slot:Belt",
					name: "Guide Belt, Leather Belt, Belt",
					category: "Item",
					dpsPercent: 5,
					ehpPercent: 0,
				},
			],
			unmappedRows: [],
		} as unknown as CompareReport,
		VERSION,
	);
	return {
		detail: full.rankedDifferences[0]?.detail,
		md: renderMarkdown(full).split("\n"),
		html: renderHtml(full, NO_ART),
	};
};

test("[R-11] a card with more than 4 differing mods says how many it shows", () => {
	const { detail, md, html } = page(["G1", "G2", "G3"], ["U1", "U2"]);
	expect(detail?.mods).toHaveLength(4);
	expect(detail?.modsTotal).toBe(5);
	const last = md.lastIndexOf("   - Mod: You have: U2");
	expect(md[last + 1]).toBe("   - Mods shown: 4 of 5 that differ");
	expect(html).toContain(
		'<p class="mod-count">Mods shown: 4 of 5 that differ</p>',
	);
});

test("[R-11] a card that lists every differing mod has no such line", () => {
	const { detail, md, html } = page(["G1", "G2"], ["U1", "U2"]);
	expect(detail?.mods).toHaveLength(4);
	expect(detail).not.toHaveProperty("modsTotal");
	expect(md.join("\n")).not.toContain("Mods shown");
	expect(html).not.toContain('class="mod-count"');
});

// The four real items of the 172 stored reports whose mod was printed as two: the game breaks the sentence,
// repeats "Bonded: " on both halves, and the second half may start with a capital letter.
const TWO_LINE_MODS = [
	[
		"Bonded: 12% chance when collecting an Elemental Infusion to gain an",
		"Bonded: additional Elemental Infusion of the same type",
	],
	[
		"Bonded: Damage of Enemies Hitting you is Unlucky if",
		"Bonded: your Runic Ward has been damaged Recently",
	],
	[
		"Gain 2% of Damage as Extra Damage of a random Element per",
		"Rune Socketed in Equipped Items",
	],
] as const;

test.each(TWO_LINE_MODS)(
	"[R-11] a mod on two lines is counted once: %s",
	(a, b) => {
		const whole = `${a} ${b.replace("Bonded: ", "")}`;
		const guide = { ...item("Guide Belt", [a, b]), uncounted: [whole] };
		expect(itemMods(guide, item("My Belt", []))).toEqual([
			`Guide has: ${whole}`,
		]);
	},
);

test("[R-11] two Bonded mods stay two", () => {
	const mods = ["Bonded: +40 to maximum Life", "Bonded: +40 to maximum Mana"];
	const guide = { ...item("Guide Belt", mods), uncounted: [...mods] };
	expect(itemMods(guide, item("My Belt", []))).toEqual(
		mods.map((m) => `Guide has: ${m}`),
	);
});
