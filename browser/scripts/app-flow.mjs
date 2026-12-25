// Click-through of the built app (browser/dist/app, run build-app.mjs first) in headless Chromium:
// the guide stage picker (spec/R-19.md) and the feedback buttons (spec/R-31.md, rule 11).
// - Mock worker under the live host name, every request answered from disk or here: which events are
//   counted, one vote per report, a new report asks again, Cancel, a refused run.
//   The main skill picker (spec/R-17.md, R-17w rule 7): form, bar, by keyboard, a new player starts clean.
// - Real engine: the stage picked in the app gives the CLI's JSON for the same sets (F6 and the
//   synthetic multi-set guide), one-stage guides show no picker, unknown sets are refused.
// `mock` or `engine` as the only argument runs that half alone.
// APP_FLOW_SHOTS=<dir> also saves a screenshot of every state at 1440, 1024 and 390 px.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { multisetCode, multisetXml } from "../../tests/engine/_multiset.ts";
import {
	appDir,
	check,
	EARLY_ACCESS,
	equal,
	F4,
	F6,
	finish,
	LIVE,
	launch,
	liveSite,
	newPage,
	optionsOf,
	paste,
	repoRoot,
	run,
	shots,
	visible,
} from "./app-lib.mjs";
import { compareReports, startStaticServer } from "./parity-lib.mjs";

const only = process.argv[2];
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
		liveSite(counted),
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
			}).observe(document.getElementById("report-frame"), {
				childList: true,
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

/** The main skill picked in the form and above the report; `asked` = the runs the worker was sent. */
async function mockSkillFlow(browser) {
	const { context, page, errors } = await newPage(
		browser,
		`${LIVE}?mock=1`,
		liveSite([]),
	);
	const value = (sel) => page.inputValue(sel);
	const bar = () =>
		page.evaluate(() => [
			document.getElementById("stage-run").hidden
				? ""
				: document.getElementById("stage-run-t").textContent,
			document.getElementById("result-stage-note").textContent,
		]);
	const compared = () =>
		page.evaluate(
			() =>
				window.__poe2gcLastResult.json.playerSkills.find((s) => s.main).name,
		);
	const still = (what) =>
		`The report below is still for ${what}. A new one takes about a minute.`;
	try {
		await paste(page, F4);
		await page.waitForSelector("#form-skill:not([hidden])");
		equal(
			"skill: the saved one is marked and picked",
			[
				await optionsOf(page, "#form-skill-pick"),
				await value("#form-skill-pick"),
				await page.textContent("#form-skill-note"),
			],
			[
				["Sunder (saved)", "Earthshatter", "Seismic Cry"],
				"",
				"Your code was saved with Sunder selected. If you play another skill, pick it here.",
			],
		);
		await run(page, "#submit");
		equal("skill: the default is the saved one", await compared(), "Sunder");
		equal(
			"skill: the report brings the engine's list",
			await optionsOf(page, "#result-skill-pick"),
			["Sunder (saved)", "Earthshatter", "Magma Spray", "Seismic Cry"],
		);
		for (const [width, height] of [
			[390, 844],
			[320, 640],
		]) {
			await page.setViewportSize({ width, height });
			const [high, targets, wide, stacked] = await page.evaluate(() => {
				const note = document.getElementById("art-note"); // the mock's report has no icons
				note.hidden = true;
				const all = [
					...document.querySelectorAll(
						".result-top button, .result-top select",
					),
				].filter((el) => el.offsetHeight > 0);
				const out = [
					document.querySelector(".result-top").offsetHeight,
					all.map((el) => el.offsetHeight),
					all.some(
						(el) =>
							el.getBoundingClientRect().right > innerWidth ||
							el.firstElementChild?.offsetWidth > el.clientWidth,
					),
					all
						.filter((el) => el.tagName === "SELECT")
						.every(
							(el) =>
								el.offsetWidth >
								document.querySelector(".result-head").offsetWidth - 2,
						),
				];
				note.hidden = false;
				return out;
			});
			check(
				`skill: at ${width} px each list has its own row, and nothing is cut`,
				high <= 160 &&
					stacked &&
					targets.length === 4 &&
					targets.every((h) => h >= 40) &&
					!wide,
				JSON.stringify({ high, targets, wide, stacked }),
			);
		}
		await page.setViewportSize({ width: 1440, height: 900 });

		// by keyboard only, from the list to the next report
		await page.focus("#result-skill-pick");
		await page.keyboard.type("Ea");
		await page.keyboard.press("Tab");
		equal("skill: picked above the report", await bar(), [
			"Compare this skill",
			still("Sunder"),
		]);
		equal(
			"skill: Tab goes from the list to its button",
			await page.evaluate(() => document.activeElement.id),
			"stage-run",
		);
		await page.selectOption("#result-stage-pick", { label: "Endgame" });
		equal("skill: with another stage too", await bar(), [
			"Compare these choices",
			still('"Early maps" and Sunder'),
		]);
		await shots(page, "mock-skill-and-stage");
		await page.focus("#stage-run");
		await page.keyboard.press("Enter");
		await page.waitForSelector("#wait-view:not([hidden])");
		await page.setViewportSize({ width: 320, height: 640 });
		equal(
			"skill: at 320 px the waiting card shows its four steps and the time whole",
			await page.evaluate(() => {
				const all = [...document.querySelectorAll(".track b, #wait-eta")];
				const steps = all.slice(0, 4).map((el) => el.getBoundingClientRect());
				return [
					all.filter((el) => el.scrollWidth > el.clientWidth + 1).length,
					steps.every((r, i) => i === 0 || r.left - steps[i - 1].right >= 4),
				];
			}),
			[0, true],
		);
		await page.setViewportSize({ width: 1440, height: 900 });
		equal(
			"skill: the waiting screen names both",
			await page.textContent("#wait-stage"),
			"Guide stage: Endgame \u00b7 Main skill: Earthshatter",
		);
		await page.waitForSelector("#result-view:not([hidden])");
		equal(
			"skill: compared on the picked one, nothing left to compare",
			[await compared(), await bar(), await value("#result-skill-pick")],
			["Earthshatter", ["", ""], "Earthshatter"],
		);

		await page.click("#again");
		equal(
			"skill: the form keeps the choice for the same codes",
			await value("#form-skill-pick"),
			"Earthshatter",
		);
		await paste(page, { guide: F4.guide, user: F6.user });
		await page.waitForSelector("#form-skill:not([hidden])");
		equal(
			"skill: another player starts clean",
			[
				await value("#form-skill-pick"),
				(await optionsOf(page, "#form-skill-pick")).length,
			],
			["", 3],
		);
		await run(page, "#submit");
		equal(
			"skill: and is compared on the saved one",
			await compared(),
			"Sunder",
		);
		await page.goBack();
		await page.fill("#mine", F4.user);
		await page.goForward();
		await page.waitForSelector("#result-view:not([hidden])");
		check(
			"skill: the list above a report is gone once the form has another player",
			!(await visible(page, "#result-skill")),
		);
		await page.selectOption("#result-stage-pick", {
			label: "Early maps (author's default)",
		});
		await run(page, "#stage-run");
		equal(
			"skill: and that report's own player is still the one compared",
			[await compared(), await visible(page, "#error")],
			["Sunder", false],
		);
		equal("mock skill flow: console errors", errors, []);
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
			(await heading()).endsWith(
				"Level 1-6 (the other 5 are on an Early Access passive tree, which can't be compared)",
			),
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
		for (const [width, height] of [
			[1920, 1080],
			[1440, 900],
			[768, 1024],
			[390, 844],
		]) {
			await page.setViewportSize({ width, height });
			const [lists, left] = await page.evaluate(() => [
				[...document.querySelectorAll("#result-stage select")].map(
					(el) => el.offsetHeight,
				),
				document.querySelector(".frame").offsetHeight / innerHeight,
			]);
			check(
				`F6: at ${width} px the part lists are one line high and leave room for the report`,
				lists.length === 5 && lists.every((h) => h === 44) && left > 0.5,
				`${lists.join(" ")}, ${left.toFixed(2)} of the window`,
			);
		}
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

		// F6's Rend is bound to weapon set 2, and not the skill the code is saved with
		await page.selectOption("#result-stage-pick", {
			label: "Level 1-6 (author's default)",
		});
		await page.selectOption("#result-skill-pick", { label: "Rend" });
		same(
			"F6: main skill picked above the report = CLI",
			await run(page, "#stage-run"),
			cliJson(F6, ["--main-skill", "Rend"]),
		);
		await shots(page, "f6-report-skill");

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
const { browser } = await launch();
try {
	if (only !== "engine") {
		await mockFlow(browser);
		await mockSkillFlow(browser);
	}
	if (only !== "mock") await engineFlow(browser, url);
} finally {
	await browser.close();
	await new Promise((r) => server.close(r));
}
finish("app-flow");
