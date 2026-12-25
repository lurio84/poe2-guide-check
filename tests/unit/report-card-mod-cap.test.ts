import { expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11 top detail: the card of two unique items shows as many mods as the card of a rare item.

const VERSION: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const item = (
	name: string,
	prefix: string,
	uncounted: string[],
	first: string[] = [],
) => ({
	name,
	rarity: "UNIQUE",
	uncounted,
	text: [
		"Rarity: UNIQUE",
		name,
		"Leather Belt",
		"Implicits: 0",
		...first,
		...[1, 2, 3, 4, 5].map((i) => `${prefix} exp ${i}`),
	].join("\n"),
});

const page = (
	userUncounted: string[],
	rolls: [string[], string[]] = [[], []],
) => {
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
					guide: item("Guide Belt", "G", [], rolls[0]),
					user: item("My Belt", "U", userUncounted, rolls[1]),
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
	const html = renderHtml(full, NO_ART);
	const card = html.match(/<article class="top"[\s\S]*?<\/article>/)?.[0] ?? "";
	return {
		html,
		card,
		md: renderMarkdown(full),
		shown: [...card.matchAll(/[GU] exp \d(?=<\/li>)/g)].map((m) => m[0]),
	};
};

test("[R-11] a card of two unique items shows 4 mods and says how many differ", () => {
	const { card, shown, md, html } = page([]);
	expect(shown).toEqual(["G exp 1", "G exp 2", "U exp 1", "U exp 2"]);
	expect(card).toContain(
		'<p class="mod-count">Mods shown: 4 of 10 that differ</p>',
	);
	// the whole list stays in the Markdown and in the page's data
	expect(md).toContain("Mod: You have: U exp 5");
	expect(html).toContain("U exp 5");
});

test("[R-11] a mod the card's text quotes stays on the card", () => {
	const { card, shown } = page(["U exp 5"]);
	expect(card).toContain("U exp 5");
	expect(shown).toContain("U exp 5");
	expect(shown).toHaveLength(4);
});

test("[R-11] mods of one item only come before another roll of a shared mod", () => {
	const { card, shown } = page(
		[],
		[["28% reduced Light Radius"], ["22% reduced Light Radius"]],
	);
	expect(card).not.toContain("Light Radius");
	expect(shown).toHaveLength(4);
});
