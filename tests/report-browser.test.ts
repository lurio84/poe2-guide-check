import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type Browser, chromium, firefox, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../src/compare/types.ts";
import { NO_ART } from "../src/report/art.ts";
import { renderHtml } from "../src/report/html.ts";
import { buildFullReport } from "../src/report/render.ts";
import type { VersionCheck } from "../src/version.ts";

// R-11-html (spec/R-11.md): what report.html does in a real browser. Each engine is skipped where Playwright has
// not installed it (`npx playwright install chromium firefox`); no Path of Building is needed.

const VERSION: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const item = (name: string, mod: string) => ({
	name,
	rarity: "RARE",
	text: `Rarity: RARE\n${name}\nLeather Belt\nImplicits: 0\n${mod}`,
});

/** 14 items (12 gains, 2 losses) and one config condition: 3 top cards, a "Yours is better" group, a cut list. */
const slots = Array.from({ length: 14 }, (_, i) => `Slot ${i + 1}`);
const compare = {
	basis: {
		config: "each build's own active set",
		preset: "none",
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
	units: slots.map((slot, i) => ({
		kind: "item",
		slot,
		guide: item(`Guide item ${i + 1}`, `+${i + 1}0 to maximum Mana`),
		user: item(
			`My item ${i + 1}`,
			i === 6 ? "+99 to maximum Life" : "+1 to Dexterity",
		),
		measuredBy: "compare",
		rowKeys: [`slot:${slot}`],
	})),
	rows: [
		...slots.map((slot, i) => ({
			key: `slot:${slot}`,
			name: `Guide item ${i + 1}, Leather Belt, ${slot}`,
			category: "Item",
			dpsPercent: i < 12 ? 60 - i : -(20 - i),
			ehpPercent: 0,
		})),
		{
			key: "config:buffOnslaught",
			name: "Do you have Onslaught?  ((not set) -> Yes)",
			category: "Config",
			dpsPercent: 1,
			ehpPercent: 0,
		},
	],
	unmappedRows: [],
} as unknown as CompareReport;

const dir = mkdtempSync(join(tmpdir(), "poe2gc-report-browser-"));
const file = join(dir, "report.html");
writeFileSync(file, renderHtml(buildFullReport(compare, VERSION), NO_ART));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.each([
	["Chromium", chromium],
	["Firefox", firefox],
] as const)("report.html in %s", (_name, type) => {
	const run = test.skipIf(!existsSync(type.executablePath()));
	let browser: Browser | undefined;
	let page: Page;

	beforeAll(async () => {
		if (!existsSync(type.executablePath())) return;
		browser = await type.launch({ headless: true });
	});
	afterAll(async () => {
		await browser?.close();
	});

	const open = async () => {
		await page?.close();
		page = await (browser as Browser).newPage({
			viewport: { width: 1280, height: 800 },
			reducedMotion: "reduce",
		});
		await page.goto(pathToFileURL(file).href);
	};
	const shownRows = () =>
		page
			.locator(".row:not([hidden]) .row-name")
			.allTextContents()
			.then((xs) => xs.map((x) => x.split(",")[0]));

	run(
		"[R-11-html] the search finds a mod of either item, not only names",
		async () => {
			await open();
			expect(await shownRows()).toHaveLength(10);
			await page.fill(".search-input", "maximum life");
			expect(await shownRows()).toEqual(["Guide item 7"]);
			await page.fill(".search-input", "+120 to maximum mana");
			expect(await shownRows()).toEqual(["Guide item 12"]);
			await page.fill(".search-input", "slot 3");
			expect(await shownRows()).toEqual(["Guide item 3"]);
		},
	);
});
