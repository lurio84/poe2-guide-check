// Click-through of the built app (browser/dist/app, run build-app.mjs first) in headless Chromium:
// the guide stage picker (spec/R-19.md) and the feedback buttons (spec/R-31.md, rule 11).
// - Mock worker under the live host name, every request answered from disk or here: which events are
//   counted, one vote per report, a new report asks again, Cancel, a refused run.
// - Real engine: the stage picked in the app gives the CLI's JSON for the same sets (F6 and the
//   synthetic multi-set guide), one-stage guides show no picker, unknown sets are refused.
// `mock` or `engine` as the only argument runs that half alone.
// APP_FLOW_SHOTS=<dir> also saves a screenshot of every state at 1440, 1024 and 390 px.
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright";
import { multisetCode, multisetXml } from "../../tests/engine/_multiset.ts";
import { compareReports, startStaticServer } from "./parity-lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..");
const appDir = join(repoRoot, "browser", "dist", "app");
const shotsDir = process.env.APP_FLOW_SHOTS;
const only = process.argv[2];
const LIVE = "https://lurio84.github.io/poe2-guide-check/app/";
const RUN_TIMEOUT_MS = 240_000;
const TYPES = { ".html": "text/html", ".js": "text/javascript" };

if (!existsSync(join(appDir, "engine-worker.js")))
	throw new Error("Build the app first: node browser/scripts/build-app.mjs");
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const fixture = (rel) =>
	readFileSync(join(repoRoot, "tests", "fixtures", rel), "utf8").trim();
const F6 = { guide: fixture("F6/guide.txt"), user: fixture("F6/user.txt") };
const F4 = { guide: fixture("F4/guide.txt"), user: fixture("F4/user.txt") };
/** The synthetic guide with the item set of its stage "Act4" saved with weapon set 3 active. */
const WEAPON_SET_3 = deflateSync(
	multisetXml
		.replace(/ weaponSet="[^"]*"/g, "")
		.replace(/<ItemSet(?=[^>]* title="Act4")/, '<ItemSet weaponSet="3"'),
).toString("base64");
/** The same guide with the tree of its active stage, "Act3", on an Early Access version. */
const SAVED_EARLY = deflateSync(
	multisetXml.replace(/(<Spec title="Act3"[^>]*treeVersion=")[^"]*/, "$10_5"),
).toString("base64");
const MULTI = { guide: multisetCode, user: F4.user };
const EARLY_ACCESS = fixture("unit/tree04-shaman.txt");

let failures = 0;
function check(what, ok, detail = "") {
	if (!ok) failures++;
	console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `: ${detail}`}`);
}
const equal = (what, got, want) =>
	check(
		what,
		JSON.stringify(got) === JSON.stringify(want),
		`got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`,
	);

/** `top`: the element to bring to the top of the window, for the long form view. */
async function shots(page, name, top) {
	if (!shotsDir) return;
	const before = page.viewportSize();
	for (const [width, height] of [
		[1440, 900],
		[1024, 768],
		[390, 844],
	]) {
		await page.setViewportSize({ width, height });
		if (top)
			await page.$eval(top, (el) => el.scrollIntoView({ block: "start" }));
		await page.waitForTimeout(900); // entrance animations
		await page.screenshot({ path: join(shotsDir, `${name}-${width}.png`) });
	}
	await page.setViewportSize(before);
}

async function newPage(browser, url, routes) {
	const context = await browser.newContext({
		viewport: { width: 1440, height: 900 },
	});
	const page = await context.newPage();
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	if (routes) await context.route("**/*", routes);
	await page.goto(url, { waitUntil: "domcontentloaded" });
	return { context, page, errors };
}

const visible = (page, sel) => page.locator(sel).isVisible();
const optionsOf = (page, sel) =>
	page.$$eval(`${sel} option`, (all) =>
		all.map((o) =>
			(o.closest("optgroup") || o).disabled || o.disabled
				? `(${o.textContent})`
				: o.textContent,
		),
	);

async function paste(page, { guide, user }, { ready = true } = {}) {
	await page.fill("#guide", guide);
	await page.fill("#mine", user);
	if (!ready) return;
	await page.waitForFunction(() => !document.getElementById("submit").disabled);
}

/** Presses `button` and waits for the report or the error card; returns the report's JSON. */
async function run(page, button) {
	await page.click(button);
	await page.waitForFunction(
		() => {
			const shown = (id) => !document.getElementById(id).hidden;
			return !shown("wait-view") && (shown("result-view") || shown("error"));
		},
		undefined,
		{ timeout: RUN_TIMEOUT_MS },
	);
	if (await visible(page, "#error")) return undefined;
	return page.evaluate(() => window.__poe2gcLastResult.json);
}

/** The report.json the CLI writes for the same two codes and set options. */
function cliJson({ guide, user }, setArgs) {
	const dir = mkdtempSync(join(tmpdir(), "poe2gc-app-flow-"));
	try {
		writeFileSync(join(dir, "guide.txt"), guide);
		writeFileSync(join(dir, "user.txt"), user);
		execFileSync(
			process.execPath,
			[
				join(repoRoot, "src", "cli.ts"),
				join(dir, "guide.txt"),
				join(dir, "user.txt"),
				"--out",
				dir,
				...setArgs,
			],
			{ cwd: repoRoot, stdio: "pipe" },
		);
		return JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

// PoB writes an item's `{base:n}` lines in pairs() order (Item.lua, BuildRaw), which differs between
// LuaJIT and this Lua 5.2 (its hash seed is the clock): the same item, so the order is not compared.
const BASE_LINES = /(?:^\{base:\d+\}[^{}\n]+\n){2,}/gm;
const sortBaseLines = (json) =>
	JSON.parse(JSON.stringify(json), (key, value) =>
		key === "raw" && typeof value === "string"
			? value.replace(
					BASE_LINES,
					(l) => `${l.trimEnd().split("\n").sort().join("\n")}\n`,
				)
			: value,
	);

async function mockFlow(browser) {
	const counted = [];
	const { context, page, errors } = await newPage(
		browser,
		`${LIVE}?mock=1`,
		(route) => {
			const url = new URL(route.request().url());
			if (url.hostname === "poe2gc.goatcounter.com") {
				counted.push(url.searchParams);
				return route.fulfill({ status: 200, contentType: "image/gif" });
			}
			if (!url.href.startsWith(LIVE)) return route.abort();
			const file = url.pathname.split("/app/")[1] || "index.html";
			return route.fulfill({
				contentType: TYPES[extname(file)],
				body: readFileSync(join(appDir, file)),
			});
		},
	);
	const events = () =>
		counted.map((q) => q.get("p")).filter((p) => /^feed/.test(p));
	// The counter is a picture request: it arrives a moment after the click.
	const eventsAfter = async (n) => {
		for (let i = 0; i < 60 && events().length < n; i++)
			await page.waitForTimeout(50);
		return events();
	};
	const question = () => page.textContent("#fb-q");
	try {
		await paste(page, F4);
		await page.waitForSelector("#form-stage:not([hidden])");
		await shots(page, "mock-form-picker", "#guide-slot");
		await run(page, "#submit");
		equal(
			"feedback: asks after a report",
			await question(),
			"Was this useful?",
		);
		await page.waitForTimeout(900); // entrance animations
		const box = await page.locator("#feedback").boundingBox();
		const frame = await page.locator("#report").boundingBox();
		check(
			"feedback: in view under the report, not over it",
			box.y >= frame.y + frame.height && box.y + box.height <= 900,
			JSON.stringify({ box, frame }),
		);
		await shots(page, "mock-feedback-ask");
		await page.click('[data-answer="yes"]');
		equal(
			"feedback: yes",
			[await question(), await eventsAfter(1)],
			["Thanks!", ["feedback-yes"]],
		);
		equal(
			"feedback: one vote per report",
			await page
				.locator("#feedback button:visible, #feedback a:visible")
				.count(),
			0,
		);
		await shots(page, "mock-feedback-yes");

		// Cancel pressed when the new report has arrived but is not on screen yet: it is shown.
		await page.selectOption("#result-stage-pick", { label: "Endgame" });
		await page.evaluate(() => {
			new MutationObserver((_, seen) => {
				seen.disconnect();
				document.getElementById("cancel").click();
			}).observe(document.getElementById("report"), {
				attributes: true,
				attributeFilter: ["srcdoc"],
			});
		});
		await run(page, "#stage-run");
		await page.waitForTimeout(1500);
		equal(
			"cancel after the report has arrived shows it",
			await page.evaluate(() => [
				!document.getElementById("result-view").hidden,
				document
					.getElementById("report")
					.parentElement.classList.contains("shown"),
				document.getElementById("stage-run").hidden,
			]),
			[true, true, true],
		);
		counted.length = 0;
		await page.dblclick('[data-answer="no"]');
		await page.waitForTimeout(300);
		equal(
			"feedback: a double click on No gives no reason",
			[await question(), await eventsAfter(1)],
			["What was wrong?", ["feedback-no"]],
		);

		await page.selectOption("#result-stage-pick", {
			label: "Early maps (author's default)",
		});
		await page.click("#stage-run");
		await page.click("#cancel");
		check(
			"cancel of a new stage goes back to the report",
			await visible(page, "#result-view"),
		);
		await run(page, "#stage-run");
		equal(
			"feedback: a new report asks again",
			await question(),
			"Was this useful?",
		);
		counted.length = 0;
		// by keyboard only: No, then the first reason
		await page.focus('[data-answer="no"]');
		await page.keyboard.press("Enter");
		equal("feedback: no asks why", await question(), "What was wrong?");
		await shots(page, "mock-feedback-why");
		await page.keyboard.press("Tab");
		await page.keyboard.press("Enter");
		equal("feedback: no and its reason", await eventsAfter(2), [
			"feedback-no",
			"feedback-no-numbers",
		]);
		await page.keyboard.press("Tab");
		equal(
			"feedback: thanks and the bug form",
			[
				await question(),
				await page.evaluate(() => document.activeElement.href),
			],
			[
				"Thanks!",
				"https://github.com/lurio84/poe2-guide-check/issues/new?template=bug.yml",
			],
		);
		await shots(page, "mock-feedback-told");
		check(
			"events carry a fixed name and nothing else",
			counted.every((q) =>
				[...q.keys()].every((k) => ["p", "rnd", "e", "r"].includes(k)),
			),
			counted.map(String).join(" "),
		);
		equal("mock flow: console errors", errors, []);
	} finally {
		await context.close();
	}
}

async function engineFlow(browser, url) {
	const { context, page, errors } = await newPage(browser, url);
	const heading = () =>
		page
			.frameLocator("#report")
			.locator("dl.basis div", { hasText: "Guide stage compared" })
			.textContent();
	const same = (what, got, want) => {
		const diffs = got
			? compareReports(sortBaseLines(want), sortBaseLines(got))
			: ["no report"];
		check(what, diffs.length === 0, diffs.slice(0, 5).join("; "));
	};
	try {
		await paste(page, F6);
		await page.waitForSelector("#form-stage:not([hidden])");
		equal(
			"F6: stages by the author's names",
			await optionsOf(page, "#form-stage-pick"),
			[
				"Level 1-6 (author's default)",
				"Pick each part myself",
				"(Level 6-14)",
				"(Level 14-31)",
				"(Level 31-45)",
				"(Level 45-68)",
				"(Endgame)",
			],
		);
		await shots(page, "f6-form", "#guide-slot");
		same("F6: default = CLI", await run(page, "#submit"), cliJson(F6, []));
		check(
			"F6: header names the stage",
			(await heading()).endsWith("Level 1-6"),
			await heading(),
		);
		await shots(page, "f6-report");

		await page.selectOption("#result-stage-pick", {
			label: "Pick each part myself",
		});
		for (const kind of ["skills", "items", "config"])
			await page.selectOption(`#result-stage select[data-kind="${kind}"]`, {
				label: "Endgame",
			});
		await shots(page, "f6-report-pick-each");
		const mix = [
			"--guide-skills",
			"Endgame",
			"--guide-items",
			"Endgame",
			"--guide-config",
			"Endgame",
		];
		same(
			"F6: parts picked above the report = CLI",
			await run(page, "#stage-run"),
			cliJson(F6, mix),
		);
		check(
			"F6: header names the mix",
			(await heading()).includes(
				'a mix of passive tree "Level 1-6", skill set "Endgame"',
			),
			await heading(),
		);
		check("F6: nothing left to compare", !(await visible(page, "#stage-run")));
		await shots(page, "f6-report-mix");

		await page.click("#again");
		await paste(page, MULTI);
		await page.waitForSelector("#form-stage:not([hidden])");
		equal(
			"a new guide starts on its own active sets",
			await optionsOf(page, "#form-stage-pick"),
			["Act1", "Act2", "Act3 (author's default)", "Act4", "Act5"],
		);
		equal(
			"a new guide drops the old choice",
			await page.inputValue("#form-stage-pick"),
			"saved",
		);
		await page.selectOption("#form-stage-pick", { label: "Act5" });
		await shots(page, "multiset-form", "#guide-slot");
		const act5 = ["tree", "skills", "items", "config"].flatMap((k) => [
			`--guide-${k}`,
			"Act5",
		]);
		same(
			"multi-set guide: Act5 = CLI",
			await run(page, "#submit"),
			cliJson(MULTI, act5),
		);
		check(
			"multi-set guide: header names the stage",
			(await heading()).endsWith("Act5"),
			await heading(),
		);
		await shots(page, "multiset-report");

		await page.click("#again");
		await paste(page, { guide: WEAPON_SET_3, user: F4.user });
		await page.waitForSelector("#form-stage:not([hidden])");
		equal(
			"a stage saved with weapon set 3 active is greyed out, with its reason",
			await page.$$eval("#form-stage-pick optgroup", (all) =>
				all.map((g) => [g.label, g.textContent]),
			),
			[["Weapon set 3 active, can't be compared", "Act4"]],
		);
		await shots(page, "weapon-set-3-form", "#guide-slot");

		await paste(page, { guide: SAVED_EARLY, user: F4.user }, { ready: false });
		await page.waitForSelector("#form-stage-note.warn");
		equal(
			"a guide saved on an Early Access stage waits for a stage",
			[
				await page.locator("#submit").isDisabled(),
				await page.textContent("#submit-why"),
				(await optionsOf(page, "#form-stage-pick"))[0],
			],
			[true, "Pick a guide stage to compare.", "Pick a stage"],
		);
		await shots(page, "saved-early-access-form", "#guide-slot");
		await page.selectOption("#form-stage-pick", { label: "Act5" });
		check(
			"and can be compared once one is picked",
			await page.locator("#submit").isEnabled(),
		);
		await paste(page, { guide: EARLY_ACCESS, user: F4.user }, { ready: false });
		await page.waitForSelector("#guide-slot.warn");
		equal(
			"a guide with Early Access trees only is refused under its box",
			[
				await page.locator("#submit").isDisabled(),
				/^This guide was made in Early Access/.test(
					await page.textContent("#guide-msg"),
				),
				await visible(page, "#form-stage"),
			],
			[true, true, false],
		);
		await shots(page, "early-access-guide-form", "#guide-slot");

		await paste(page, F4);
		same("one-stage guide = CLI", await run(page, "#submit"), cliJson(F4, []));
		check(
			"one-stage guide: no picker",
			!(await visible(page, "#result-stage")),
		);
		await shots(page, "f4-report");

		await page.click("#again");
		await paste(page, { guide: F6.guide, user: EARLY_ACCESS });
		await run(page, "#submit");
		equal(
			"a refused build shows its card",
			await page.textContent("#error-kind"),
			"Early Access build not supported",
		);
		await shots(page, "error", "#error");

		const refused = await page.evaluate(
			({ guide, user, src }) =>
				Promise.all(
					[{ items: "99" }, { gear: "1" }, null].map(
						(guideSets) =>
							new Promise((done) => {
								const w = new Worker(src);
								w.onmessage = (ev) => {
									w.terminate();
									done([ev.data.type, ev.data.code]);
								};
								w.postMessage({
									type: "run",
									guide,
									user,
									preset: "none",
									guideSets,
								});
							}),
					),
				),
			{ ...F6, src: `${url}engine-worker.js` },
		);
		equal(
			"unknown sets are refused before any download",
			refused,
			Array(3).fill(["error", "bad_set"]),
		);
		equal("engine flow: console errors", errors, []);
	} finally {
		await context.close();
	}
}

const { server, url } = await startStaticServer(appDir);
const browser = await chromium.launch({ headless: true });
try {
	if (only !== "engine") await mockFlow(browser);
	if (only !== "mock") await engineFlow(browser, url);
} finally {
	await browser.close();
	await new Promise((r) => server.close(r));
}
console.log(failures === 0 ? "app-flow: PASS" : `app-flow: ${failures} FAILED`);
if (failures > 0) process.exit(1);
