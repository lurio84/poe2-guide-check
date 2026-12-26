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
/** The report as the app shows it. */
const framed = join(dir, "framed.html");
writeFileSync(
	framed,
	'<iframe sandbox="allow-scripts" src="report.html" style="width:1200px;height:700px"></iframe>',
);
/** The same pair where neither number of the first row was measured. */
const unmeasured = join(dir, "unmeasured.html");
writeFileSync(
	unmeasured,
	renderHtml(
		buildFullReport(
			{
				...compare,
				dpsStat: "none",
				rows: compare.rows.map((r, i) => ({
					...r,
					dpsPercent: 0,
					ehpPercent: 175 - i,
					...(i === 0 ? { ehpNotMeasured: true, ehpNotMeasuredSet: 1 } : {}),
				})),
			} as unknown as CompareReport,
			VERSION,
		),
		NO_ART,
	),
);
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
	}, 60_000);
	afterAll(async () => {
		await browser?.close();
	}, 60_000);

	const open = async (path = file) => {
		await page?.close();
		page = await (browser as Browser).newPage({
			viewport: { width: 1280, height: 800 },
			reducedMotion: "reduce",
		});
		await page.goto(pathToFileURL(path).href);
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
			// the first ten changes and the setting under them (R-11-row-verdict)
			expect(await shownRows()).toHaveLength(11);
			await page.fill(".search-input", "maximum life");
			expect(await shownRows()).toEqual(["Guide item 7"]);
			await page.fill(".search-input", "+120 to maximum mana");
			expect(await shownRows()).toEqual(["Guide item 12"]);
			await page.fill(".search-input", "slot 3");
			expect(await shownRows()).toEqual(["Guide item 3"]);
		},
	);

	const state = () =>
		page.evaluate(() => {
			const a = document.activeElement;
			const title = document.querySelector(".panel.on h2");
			const sel = document.querySelector(".row.sel .row-name");
			return {
				focus: a?.closest(".panel")
					? a.className
					: (a?.textContent ?? "").split(",")[0],
				panel: title ? title.textContent : null,
				selected: sel ? (sel.textContent ?? "").split(",")[0] : null,
				y: Math.round(scrollY),
			};
		});
	const press = async (...keys: string[]) => {
		for (const k of keys) await page.keyboard.press(k);
		return state();
	};

	run(
		"[R-11-html] the arrows scroll the page until a row is selected; j and k select",
		async () => {
			await open();
			await press("ArrowDown", "ArrowDown");
			await expect.poll(async () => (await state()).y).toBeGreaterThan(0);
			expect((await state()).selected).toBeNull();
			expect((await press("j")).selected).toBe("Guide item 1");
			expect((await press("ArrowDown")).selected).toBe("Guide item 2");
			expect((await press("ArrowUp")).selected).toBe("Guide item 1");
			const off = await press("Escape");
			expect(off.selected).toBeNull();
			await press("ArrowUp", "ArrowUp");
			await expect.poll(async () => (await state()).y).toBeLessThan(off.y);
		},
	);

	run(
		"[R-11-html] a card opens with Enter or Space; the focus goes into the panel, stays there and comes back",
		async () => {
			await open();
			for (const key of ["Enter", "Space"]) {
				await page.locator(".top .card-open").nth(1).focus();
				expect(await press(key)).toMatchObject({
					panel: "Slot 2",
					focus: "p-close",
				});
				const stops: (string | undefined)[] = [];
				for (let i = 0; i < 4; i++) stops.push((await press("Tab")).focus);
				expect(stops).toEqual(["p-body", "p-close", "p-body", "p-close"]);
				expect((await press("Shift+Tab")).focus).toBe("p-body");
				expect(await press("Escape")).toMatchObject({
					panel: null,
					focus: "Slot 2",
				});
			}
			await press("Enter");
			await page.locator(".p-close").press("Space");
			expect(await state()).toMatchObject({ panel: null, focus: "Slot 2" });
		},
	);

	run(
		"[R-11-html] Tab reaches the ranked rows; the focused one is selected and opens like a card",
		async () => {
			await open();
			await page.locator(".sort-btn").last().focus();
			const names: (string | null | undefined)[] = [];
			// search field, then each row's checkbox and name
			for (let i = 0; i < 5; i++) names.push((await press("Tab")).selected);
			expect(names).toEqual([
				null,
				"Guide item 1",
				"Guide item 1",
				"Guide item 2",
				"Guide item 2",
			]);
			expect(await press("Space")).toMatchObject({ panel: "Slot 2" });
			expect(await press("j")).toMatchObject({
				panel: "Slot 3",
				focus: "p-close",
			});
			expect(await press("Escape")).toMatchObject({
				panel: null,
				focus: "Guide item 3",
				selected: "Guide item 3",
			});
		},
	);

	run(
		"[R-11-html] with the panel open the arrows scroll it, not the page behind",
		async () => {
			await open();
			await page.setViewportSize({ width: 1280, height: 420 });
			await page.locator(".top .card-open").first().focus();
			const before = await press("Enter");
			const top = () =>
				page.locator(".p-body").evaluate((el) => Math.round(el.scrollTop));
			expect(await top()).toBe(0);
			await press("ArrowDown", "PageDown");
			await expect.poll(top).toBeGreaterThan(60);
			await press("Home");
			await expect.poll(top).toBe(0);
			expect((await state()).y).toBe(before.y);
		},
	);

	run(
		"[R-11-html] a mark stays in a frame without storage, as the app shows the report",
		async () => {
			await open(framed);
			const frame = page.frameLocator("iframe");
			const boxes = frame.locator(".row input[data-done]");
			// the box a player clicks is drawn over the real one
			const drawn = frame.locator(".row .done-box");
			const done = () => frame.locator(".progress-n").textContent();
			await drawn.nth(0).click();
			await drawn.nth(1).click();
			expect(await done()).toBe("2");
			await drawn.nth(0).click();
			expect(await done()).toBe("1");
			expect(await boxes.nth(1).isChecked()).toBe(true);
		},
	);

	run(
		"[R-11-html] x marks the open or focused difference as done, card or row",
		async () => {
			await open();
			const done = () => page.locator(".progress-n").textContent();
			await page.locator(".top .card-open").first().focus();
			await press("x");
			expect(await done()).toBe("1");
			await press("Enter", "x");
			expect(await done()).toBe("0");
			await press("Escape");
			await page.locator(".top .card-open").nth(2).focus();
			await press("Enter", "x", "Escape");
			expect(await done()).toBe("1");
			expect(
				await page.locator(".row.done .row-name").first().textContent(),
			).toContain("Guide item 3");
		},
	);

	run(
		"[R-11-html] the settings stay under the changes in every order, and have nothing to mark as done",
		async () => {
			await open();
			const SETTING = "Do you have Onslaught?";
			const list = async () =>
				(await shownRows()).map((n) =>
					n?.startsWith(SETTING) ? "setting" : n?.replace("Guide item ", ""),
				);
			const first = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
			const more = page.locator(".more");
			expect(await list()).toEqual([...first, "setting"]);
			expect(await more.textContent()).toBe("Show all 14 changes");
			await more.click();
			expect((await list()).at(-1)).toBe("setting");
			expect(await list()).toHaveLength(15);
			await more.click();

			// biggest first, smallest first, the report's own order
			const byDps = page.locator('.sort-btn[data-sort="dps"]');
			await byDps.click();
			expect(await list()).toEqual([...first, "setting"]);
			await byDps.click();
			expect((await list()).slice(0, 3)).toEqual(["13", "14", "12"]);
			expect((await list()).at(-1)).toBe("setting");
			await byDps.click();
			expect(await list()).toEqual([...first, "setting"]);

			// every total is of the changes; the group and the Config filter count the settings
			const group = page.locator(".ranked-settings");
			const text = (css: string) => page.locator(css).textContent();
			expect(await text(".ranked h2 .count")).toBe("14");
			expect(await text('.filter[data-filter="all"] .fcount')).toBe("14");
			expect(await text('.filter[data-filter="config"] .fcount')).toBe("1");
			expect(await text(".ranked-settings .count")).toBe("1");

			// the column heads stand over the first list that has rows, and over nothing else
			const heads = () =>
				page.evaluate(() =>
					[...document.querySelectorAll(".list-head")]
						.filter((e) => e.checkVisibility())
						.map((e) => (e.closest(".ranked-settings") ? "settings" : "all")),
				);
			expect(await heads()).toEqual(["all"]);
			await page.click('.filter[data-filter="config"]');
			expect(await list()).toEqual(["setting"]);
			expect(await heads()).toEqual(["settings"]);
			expect(await page.locator(".list").first().isVisible()).toBe(false);
			await page.emulateMedia({ media: "print" });
			expect(await heads()).toEqual(["all"]);
			expect(
				await page.evaluate(
					() =>
						[...document.querySelectorAll(".row")].filter((r) =>
							r.checkVisibility(),
						).length,
				),
			).toBe(15);
			await page.emulateMedia({ media: "screen" });
			expect(await page.locator(".list-empty").isVisible()).toBe(false);
			await page.click('.filter[data-filter="items"]');
			expect(await group.isVisible()).toBe(false);
			expect(await more.textContent()).toBe("Show all 14");
			await page.click('.filter[data-filter="all"]');
			await page.fill(".search-input", "onslaught");
			expect(await list()).toEqual(["setting"]);
			await page.fill(".search-input", "no such thing");
			expect(await group.isVisible()).toBe(false);
			expect(await heads()).toEqual([]);
			expect(await page.locator(".list-empty").isVisible()).toBe(true);
			await page.fill(".search-input", "");

			// j goes on from the last change to the setting; x does nothing there, Enter opens it
			await page.locator(".row-name").nth(9).focus();
			expect((await press("j")).selected).toContain(SETTING);
			const done = () => page.locator(".progress").textContent();
			await press("x");
			expect(await done()).toBe("0 of 14 done");
			expect((await press("Enter")).panel).toContain("Onslaught");
			expect(await page.locator(".p-sub").textContent()).toContain(
				"Not a change to make",
			);
			await press("x", "Escape");
			expect(await done()).toBe("0 of 14 done");
			await page.locator(".row-name").nth(1).click();
			expect(await page.locator(".p-sub").textContent()).toContain(
				"Rank 2 of 14",
			);
			await press("Escape");
			// its card keeps the box it had, and does not count as a change done
			await page.locator(".vg-config .card-open").focus();
			await press("x");
			expect(await page.locator(".vg-config .vcard.done").count()).toBe(1);
			expect(await page.locator(".row.done").count()).toBe(0);
			expect(await done()).toBe("0 of 14 done");
		},
	);

	run(
		"[R-11-html] a number that was not measured stays inside its column, on every screen and on paper",
		async () => {
			await open(unmeasured);
			const outside = () =>
				page.evaluate(() =>
					[...document.querySelectorAll(".row .num")].flatMap((n) => {
						const cell = n.parentElement?.getBoundingClientRect();
						const text = document.createRange();
						text.selectNodeContents(n);
						const { left, right } = text.getBoundingClientRect();
						return right > 0 &&
							cell &&
							(left < cell.left - 0.5 || right > cell.right + 0.5)
							? [n.textContent]
							: [];
					}),
				);
			expect(await page.locator(".c-dps").first().textContent()).toBe(
				"not measured",
			);
			expect(await page.locator(".c-ehp .txt").first().textContent()).toBe(
				"EHP not measured (weapon set 1)",
			);
			for (const width of [1600, 1440, 1100, 900, 641, 390]) {
				await page.setViewportSize({ width, height: 900 });
				expect(await outside(), `${width} px`).toEqual([]);
			}
			await page.setViewportSize({ width: 703, height: 1000 });
			await page.emulateMedia({ media: "print" });
			expect(await outside(), "print").toEqual([]);
		},
	);

	run(
		"[R-11-html] a mouse click on a card or row still opens it, and Close gives the page back",
		async () => {
			await open();
			await page
				.locator(".top")
				.first()
				.click({ position: { x: 40, y: 120 } });
			expect((await state()).panel).toBe("Slot 1");
			await page.locator(".p-close").click();
			await page
				.locator(".row")
				.nth(3)
				.click({ position: { x: 700, y: 10 } });
			expect((await state()).panel).toBe("Slot 4");
			await page.locator(".scrim").click({ position: { x: 20, y: 300 } });
			expect((await state()).panel).toBeNull();
		},
	);

	run(
		"[R-11-first-screen] the link in the header opens the measuring data and goes there",
		async () => {
			await open();
			const fold = page.locator("#measured details");
			expect(await fold.getAttribute("open")).toBeNull();
			await page.getByRole("link", { name: "How this was measured" }).click();
			expect(await fold.getAttribute("open")).not.toBeNull();
			expect(
				await page.getByText("DPS stat:", { exact: true }).isVisible(),
			).toBe(true);
			const top = await fold.evaluate((e) => e.getBoundingClientRect().top);
			// under the bar that stays at the top of the page, not behind it
			expect(top).toBeGreaterThanOrEqual(60);
			expect(top).toBeLessThan(800);
		},
	);

	run(
		"[R-11-html] paper gets the whole report in dark ink, and the page goes back to how it was",
		async () => {
			await open();
			// what the reader left on screen must not decide what is printed
			await page.fill(".search-input", "maximum life");
			await page.locator(".top .card-open").first().focus();
			await page.keyboard.press("Enter");
			const seen = () =>
				page.evaluate(() => {
					const shown = (sel: string) =>
						[...document.querySelectorAll(sel)].filter((e) =>
							e.checkVisibility(),
						);
					return {
						rows: shown(".row").length,
						keepCards: shown(".vg-keep .vcard").length,
						closed: document.querySelectorAll("details:not([open])").length,
						controls: shown(".toolbar, .more, .vg-toggle, .panel, .keys, .th")
							.length,
						wide:
							document.documentElement.scrollWidth -
							document.documentElement.clientWidth,
						pale: shown("h1, h2, h3, p, li, td, th, dd, dt, .row-name, .num")
							.map((e) => getComputedStyle(e).color.match(/\d+/g) ?? [])
							.filter((c) => c.some((v) => Number(v) > 160)).length,
						shadows: shown("*").filter((e) => {
							const c = getComputedStyle(e);
							return c.textShadow !== "none" || c.boxShadow !== "none";
						}).length,
					};
				});
			const screen = await seen();
			expect(screen).toMatchObject({ rows: 1, keepCards: 0 });
			expect(screen.closed).toBeGreaterThan(0);
			// A4 less its margins; the browsers fire these two events around a real print
			await page.setViewportSize({ width: 703, height: 1000 });
			await page.emulateMedia({ media: "print" });
			await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
			expect(await seen()).toEqual({
				rows: 15,
				keepCards: 2,
				closed: 0,
				controls: 0,
				wide: 0,
				pale: 0,
				shadows: 0,
			});
			await page.evaluate(() => dispatchEvent(new Event("afterprint")));
			await page.emulateMedia({ media: "screen" });
			await page.setViewportSize({ width: 1280, height: 800 });
			expect(await seen()).toEqual(screen);
		},
	);
});
