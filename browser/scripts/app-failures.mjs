// What the built app does when something goes wrong, and on the way back (spec/R-38.md), in headless
// Chromium: run build-app.mjs first.
// - `page`: no engine. Pasting over an old code, codes that are too big, Back and Forward, leaving
//   during a run, a failed run after a report, a guide saved on an Early Access stage, the time limit,
//   phones, a worker that does not load, no connection.
// - `downloads`: the real engine with damaged, cut and stalled downloads and an icon that never answers.
// - `builds`: the real engine with too little memory, an Early Access `.build` file and character.
// One of them as the only argument runs that part alone. APP_FLOW_SHOTS and APP_DIR: app-lib.mjs.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { devices } from "playwright";
import {
	appDir,
	check,
	EARLY_ACCESS,
	equal,
	F4,
	finish,
	LIVE,
	launch,
	liveSite,
	newPage,
	paste,
	run,
	shots,
	visible,
} from "./app-lib.mjs";

const only = process.argv[2];
const MOCK = `${LIVE}?mock=1`;

const KEEPS_OLD_TREE = deflateSync(
	inflateSync(Buffer.from(F4.user, "base64url"))
		.toString("utf8")
		.replace(
			"</Tree>",
			'<Spec title="Old" treeVersion="0_2" nodes=""></Spec></Tree>',
		),
).toString("base64url");

const failed = (counted) =>
	counted
		.map((q) => q.get("p"))
		.filter((p) => p.startsWith("report-failed"))
		.join(" ");
/** The error card: title, plain detail, whether there are technical details, and what was counted. */
async function card(page, counted) {
	await page.waitForTimeout(300); // the counter's request
	return {
		title: await page.textContent("#error-kind"),
		counted: failed(counted),
	};
}
const cachedFiles = (page) =>
	page.evaluate(async () => {
		const out = [];
		for (const name of await caches.keys())
			for (const req of await (await caches.open(name)).keys())
				out.push(new URL(req.url).pathname.split("/app/")[1]);
		return out.sort();
	});
const view = (page) =>
	page.evaluate(() =>
		["form", "wait", "result"].find(
			(v) => !document.getElementById(`${v}-view`).hidden,
		),
	);

async function withPage(browser, { url = LIVE, answer, options, name }, fn) {
	const counted = [];
	const { context, page, errors } = await newPage(
		browser,
		url,
		liveSite(counted, answer),
		options,
	);
	try {
		await fn({ page, context, counted, errors });
	} catch (err) {
		check(name, false, err.message.split("\n")[0]);
	} finally {
		await context.close();
	}
}

async function pasteText(page, id, text) {
	await page.evaluate((t) => navigator.clipboard.writeText(t), text);
	await page.focus(id);
	await page.keyboard.press("Control+v");
}

/** The page with the mock worker, changed by the code in `extra`. */
const mockWith = (extra) => ({
	url: MOCK,
	answer: async (file, route) => {
		if (file !== "mock-worker.js") return false;
		await route.fulfill({
			contentType: "text/javascript",
			body: `${readFileSync(join(appDir, file), "utf8")}\n${extra}`,
		});
		return true;
	},
});

/** A report is on screen and the next comparison fails: the report must not be lost. */
async function failedStageFlow(browser) {
	const breaksOnStages = mockWith(
		'{ const go = onmessage; onmessage = (e) => e.data.type === "run" && e.data.guideSets ? post({ type: "error", code: "internal", message: "it broke" }) : go(e); }',
	);
	await withPage(
		browser,
		{ ...breaksOnStages, name: "a failed stage after a report" },
		async ({ page, counted, errors }) => {
			const reportIs = () =>
				page.evaluate(() => [
					!document.getElementById("result-view").hidden,
					document.getElementById("error").hidden,
					document.getElementById("report").srcdoc.length > 10_000,
					document.getElementById("result-stage-note").textContent,
				]);
			const whole = [
				true,
				true,
				true,
				'The report below is still for "Early maps". A new one takes about a minute.',
			];
			const failStage = async () => {
				await page.selectOption("#result-stage-pick", { label: "Endgame" });
				await run(page, "#stage-run");
			};
			await paste(page, F4);
			await run(page, "#submit");
			await failStage();
			equal(
				"a stage that fails after a report: its card, with a way back",
				[
					await card(page, counted),
					await visible(page, "#error-back"),
					await page.inputValue("#guide"),
				],
				[
					{
						title: "Something broke",
						counted: "report-failed-internal",
					},
					true,
					F4.guide,
				],
			);
			await shots(page, "card-back-to-report", "#error");
			await page.click("#error-back");
			equal("the button shows the report again", await reportIs(), whole);
			check(
				"with its page in it",
				/Guide/.test(
					await page.frameLocator("#report").locator("body").textContent(),
				),
			);
			await failStage();
			await page.goBack();
			await page.waitForSelector("#result-view:not([hidden])");
			equal("so does Back from the card", await reportIs(), whole);
			await failStage();
			await page.fill("#mine", `${F4.user}A`);
			await page.goBack();
			await page.waitForSelector("#result-view:not([hidden])");
			equal(
				"and Back once the card is gone, with the text typed since",
				[...(await reportIs()), await page.inputValue("#mine")],
				[...whole, `${F4.user}A`],
			);
			await page.goBack();
			equal("then Back goes to the form", await view(page), "form");
			await page.goBack().catch(() => {});
			check(
				"and then out of the app",
				!page.url().startsWith(LIVE),
				page.url(),
			);
			equal("a failed stage after a report: console errors", errors, []);
		},
	);
	await withPage(
		browser,
		{
			...mockWith(
				'onmessage = (e) => e.data.type === "stages" ? post({ type: "stages", id: e.data.id, stages: STAGES }) : post({ type: "error", code: "internal", message: "it broke" });',
			),
			name: "a failed first run",
		},
		async ({ page }) => {
			await paste(page, F4);
			await run(page, "#submit");
			check(
				"a first run that fails has no report to go back to",
				!(await visible(page, "#error-back")),
			);
		},
	);
}

/** Compare is pressed before the guide's stages are listed, and its author saved an Early Access one. */
async function lateStagesFlow(browser) {
	for (const [what, change, picked, todo] of [
		[
			"two other stages",
			"",
			"",
			"Pick another guide stage under the guide's code, then compare again.",
		],
		[
			"one other stage",
			"STAGES.stages.pop();",
			"s0",
			"The only guide stage that can be compared is now selected under the guide's code: compare again.",
		],
	])
		await withPage(
			browser,
			{
				...mockWith(
					`STAGES.saved = same("2"); STAGES.stages.forEach((s, i) => { s.saved = i === 1; }); ${change}
onmessage = (e) => e.data.type === "stages" ? setTimeout(() => post({ type: "stages", id: e.data.id, stages: STAGES }), 1500)
	: e.data.type === "run" && post({ type: "error", code: "unsupported_tree", message: "tree 0_5", treeOld: "guide" });`,
				),
				name: `late stages, ${what}`,
			},
			async ({ page, counted, errors }) => {
				await paste(page, F4);
				await run(page, "#submit");
				equal(
					`refused before its stages are listed (${what}): the card`,
					[
						await page.textContent("#error-todo"),
						(await card(page, counted)).counted,
					],
					[
						"Use a version of the guide made for 1.0 and paste its code.",
						"report-failed-unsupported_tree_0_x",
					],
				);
				await page.waitForSelector("#form-stage:not([hidden])");
				equal(
					"and once they are, it says to use one of them",
					[
						await page.textContent("#error-todo"),
						await visible(page, "#error"),
						await page.inputValue("#form-stage-pick"),
					],
					[todo, true, picked],
				);
				await shots(
					page,
					`card-late-stages-${picked || "none"}`,
					"#form-stage",
				);
				if (!picked)
					await page.selectOption("#form-stage-pick", { label: "Endgame" });
				check(
					"and it can be compared",
					await page.locator("#submit").isEnabled(),
				);
				equal(`late stages, ${what}: console errors`, errors, []);
			},
		);
}

/** No link of the page takes its place, so the codes stay. */
async function linksFlow(browser) {
	await withPage(
		browser,
		{ url: MOCK, name: "links" },
		async ({ page, context }) => {
			await paste(page, F4);
			for (const sel of [".bar-link", "footer a >> nth=0", 'text="Licences"']) {
				const opened = context.waitForEvent("page");
				await page.click(sel);
				await (await opened).close();
			}
			equal(
				"links open in a new tab and the codes stay",
				[
					await view(page),
					await page.inputValue("#guide"),
					await page.inputValue("#mine"),
				],
				["form", F4.guide, F4.user],
			);
		},
	);
}

/** Path of Building does not know a name the form took from the code: its own card, and the right names. */
async function unknownSkillFlow(browser) {
	await withPage(
		browser,
		{
			...mockWith(
				'{ const go = onmessage; onmessage = (e) => e.data.mainSkill === "Seismic Cry" ? post({ type: "error", code: "bad_skill", message: \'Your build has no skill named "Seismic Cry". Its skills: Sunder, Earthshatter.\', reusable: true, skills: ["Sunder", "Earthshatter"] }) : go(e); }',
			),
			name: "an unknown main skill",
		},
		async ({ page, counted, errors }) => {
			await paste(page, F4);
			await page.waitForSelector("#form-skill:not([hidden])");
			await page.selectOption("#form-skill-pick", { label: "Seismic Cry" });
			await run(page, "#submit");
			equal(
				"an unknown main skill: its card, with the names there are",
				[
					await card(page, counted),
					await page.textContent("#error-notice"),
					await visible(page, "#error-more"),
				],
				[
					{
						title: "Main skill not recognised",
						counted: "report-failed-bad_skill",
					},
					'Your build has no skill named "Seismic Cry". Its skills: Sunder, Earthshatter.',
					false,
				],
			);
			equal(
				"and the list now has those names, on the saved one",
				[
					await page.$$eval("#form-skill-pick option", (all) =>
						all.map((o) => o.textContent),
					),
					await page.inputValue("#form-skill-pick"),
				],
				[["Sunder (saved)", "Earthshatter"], ""],
			);
			await shots(page, "card-skill", "#error");
			await page.selectOption("#form-skill-pick", { label: "Earthshatter" });
			check(
				"and a run on one of them works",
				(await run(page, "#submit"))?.mainSkillChoice.name === "Earthshatter",
			);
			equal("an unknown main skill: console errors", errors, []);
		},
	);
}

async function pageFlow(browser) {
	await failedStageFlow(browser);
	await unknownSkillFlow(browser);
	await lateStagesFlow(browser);
	await linksFlow(browser);
	const clipboard = { permissions: ["clipboard-read", "clipboard-write"] };
	await withPage(
		browser,
		{ url: MOCK, options: clipboard, name: "paste, back and forward" },
		async ({ page, counted, errors }) => {
			await pasteText(page, "#guide", F4.guide);
			await pasteText(page, "#mine", F4.user);
			await pasteText(page, "#guide", F4.user);
			equal(
				"a code pasted over an old one replaces it",
				await page.inputValue("#guide"),
				F4.user,
			);
			await page.keyboard.press("Control+z");
			equal(
				"and Undo brings it back",
				await page.inputValue("#guide"),
				F4.guide,
			);
			await page.focus("#mine");
			await page.keyboard.press("End");
			await page.evaluate(() => navigator.clipboard.writeText("abc"));
			await page.keyboard.press("Control+v");
			equal(
				"a piece is added to what is there",
				await page.inputValue("#mine"),
				`${F4.user}abc`,
			);

			const xml = (n) =>
				deflateSync(
					`<PathOfBuilding2>${" x".repeat(n)}</PathOfBuilding2>`,
				).toString("base64");
			for (const [what, code] of [
				["a code that unpacks to more than 2 MB", xml(1.1e6)],
				["a code longer than 512 KB", `eNrt${"a".repeat(600_000)}`],
			]) {
				await page.fill("#guide", code);
				await page.waitForTimeout(1200); // a refusal is counted once it has stayed a second
				await page.waitForFunction(
					() =>
						!/Checking/.test(document.getElementById("guide-msg").textContent),
				);
				check(
					`${what} is called too big, not damaged`,
					/too big \(the limit is 512 KB, or 2 MB unpacked\)/.test(
						await page.textContent("#guide-msg"),
					),
					await page.textContent("#guide-msg"),
				);
			}
			await shots(page, "code-too-big", "#guide-slot");

			await paste(page, F4);
			await run(page, "#submit");
			equal(
				"the tab says the report is ready",
				await page.title(),
				"Report ready - Guide Check",
			);
			await page.goBack();
			equal(
				"Back on a report: the form, with both codes",
				[
					await view(page),
					await page.inputValue("#guide"),
					await page.inputValue("#mine"),
					/Report ready/.test(await page.title()),
				],
				["form", F4.guide, F4.user, false],
			);
			await page.goForward();
			equal("Forward: the report again", await view(page), "result");
			check(
				"with its page in it",
				/Guide/.test(
					await page.frameLocator("#report").locator("body").textContent(),
				),
			);
			await page.selectOption("#result-stage-pick", { label: "Endgame" });
			await run(page, "#stage-run");
			await page.goBack();
			equal(
				"after a second report Back still takes one step",
				await view(page),
				"form",
			);
			await page.click("#submit");
			await page.waitForSelector("#wait-view:not([hidden])");
			await page.waitForTimeout(500);
			await page.goBack();
			equal(
				"Back during a run cancels it and keeps the codes",
				[await view(page), await page.inputValue("#guide")],
				["form", F4.guide],
			);
			await page.waitForTimeout(300);
			equal(
				"what was refused and cancelled is counted, once and by name",
				counted.map((q) => q.get("p")).filter((p) => /refused|cancel/.test(p)),
				["form-refused-too-big", "form-refused-cut", "report-cancelled-builds"],
			);
			await page.click(".brand");
			equal(
				"the logo on the form keeps the codes",
				await page.inputValue("#guide"),
				F4.guide,
			);

			let asked = 0;
			let leave = false;
			page.on("dialog", async (d) => {
				asked += d.type() === "beforeunload" ? 1 : 0;
				await (leave ? d.accept() : d.dismiss());
			});
			await page.click("#submit");
			await page.waitForSelector("#wait-view:not([hidden])");
			await page.click(".brand").catch(() => {});
			await page.waitForTimeout(300);
			equal(
				"leaving during a run asks first, and the run goes on",
				[asked, await view(page)],
				[1, "wait"],
			);
			leave = true;
			await page.evaluate(() => {
				const send = navigator.sendBeacon.bind(navigator);
				navigator.sendBeacon = (url) => {
					localStorage.beacon = url;
					return send(url);
				};
			});
			beacons.length = 0;
			await page.reload();
			for (let i = 0; i < 100 && beacons.length === 0; i++)
				await page.waitForTimeout(100);
			const beacon = new URL(await page.evaluate(() => localStorage.beacon));
			equal(
				"leaving all the same is counted, with the step, as a beacon that does go out",
				[
					beacon.searchParams.get("p"),
					[...beacon.searchParams.keys()],
					beacons[0],
				],
				["report-left-engine", ["p", "rnd", "e"], true],
			);
			await paste(page, F4);
			await page.click("#submit");
			await page.waitForSelector("#result-view:not([hidden])");
			await page.reload();
			equal("leaving a finished report does not ask", asked, 2);
			equal("paste, back and forward: console errors", errors, []);
		},
	);

	await withPage(
		browser,
		{
			url: MOCK,
			name: "time limit",
			// a worker that starts measuring and never ends
			answer: (file, route) => {
				if (file !== "mock-worker.js") return false;
				return route
					.fulfill({
						contentType: "text/javascript",
						body: 'onmessage = (e) => e.data.type === "stages" ? postMessage({type:"stages",id:e.data.id,stages:null}) : e.data.type === "run" && postMessage({type:"progress",stage:"boot",done:0,total:3});',
					})
					.then(() => true);
			},
		},
		async ({ page, counted }) => {
			await page.clock.install();
			await page.reload();
			await paste(page, F4);
			await page.click("#submit");
			await page.waitForTimeout(500);
			for (let i = 0; i < 5; i++) await page.clock.fastForward(89_000);
			equal("a run goes on for minutes", await view(page), "wait");
			for (let i = 0; i < 3; i++) await page.clock.fastForward(89_000);
			equal("and is stopped after ten", await card(page, counted), {
				title: "Took too long",
				counted: "report-failed-timeout",
			});
			await shots(page, "card-timeout", "#error");
		},
	);

	for (const [what, status, title, kind] of [
		["does not exist", 404, "Download failed", "download"],
		["is a filter's page", 200, "Download failed", "download"],
	]) {
		const asked = [];
		await withPage(
			browser,
			{
				name: `a worker file that ${what}`,
				answer: (file, route) => {
					if (file !== "engine-worker.js") return false;
					asked.push(route.request().url());
					return route
						.fulfill({
							status,
							contentType: "text/javascript",
							body: "<html>blocked</html>",
						})
						.then(() => true);
				},
			},
			async ({ page, counted }) => {
				await paste(page, F4);
				asked.length = 0;
				await run(page, "#submit");
				equal(
					`a worker file that ${what} is a failed download`,
					await card(page, counted),
					{ title, counted: `report-failed-${kind}` },
				);
				check(
					"and it was asked for again, past the browser's cache",
					asked.length >= 2 && /retry=/.test(asked[1]),
					asked.join(" "),
				);
			},
		);
	}

	await withPage(
		browser,
		{ name: "offline" },
		async ({ page, context, counted }) => {
			await paste(page, F4);
			await page.waitForTimeout(500);
			await context.unrouteAll();
			await context.route("**/*", (route) =>
				route.abort("internetdisconnected"),
			);
			await context.setOffline(true);
			await run(page, "#submit");
			equal(
				"no connection has its own card",
				[await page.textContent("#error-kind"), failed(counted)],
				["No connection", ""],
			);
			await shots(page, "card-offline", "#error");
			await context.unrouteAll();
			await context.route("**/*", liveSite(counted));
			await context.setOffline(false);
			await page.waitForTimeout(500);
			equal(
				"and is counted once there is one",
				failed(counted),
				"report-failed-offline",
			);
		},
	);

	await withPage(
		browser,
		{ name: "phone", options: devices["iPhone 14"] },
		async ({ page, counted }) => {
			await page.waitForTimeout(500);
			equal(
				"a phone is counted once",
				counted.map((q) => q.get("p")),
				["/app/", "app-phone"],
			);
			equal(
				"a phone gets a card with somewhere to go",
				[
					await page.textContent("#error-kind"),
					await page.getAttribute("#error-todo a", "href"),
					await page.textContent("#submit-why"),
				],
				[
					"Desktop browser required",
					"https://lurio84.github.io/poe2-guide-check/report-sample.html",
					"Open this page on a PC to compare.",
				],
			);
		},
	);
}

/** Answers `file` with `reply(route)` while `on()`; counts the requests. */
function broken(file, reply) {
	const state = { on: true, asked: 0 };
	const answer = async (f, route) => {
		if (!state.on || !(file instanceof RegExp ? file.test(f) : f === file))
			return false;
		state.asked += 1;
		await reply(route, state);
		return true;
	};
	return { state, answer };
}

async function downloadFlow(browser) {
	const pack = readFileSync(join(appDir, "pob2-data.pack.gz"));
	const html = (route) =>
		route.fulfill({ contentType: "text/html", body: "<html>portal</html>" });
	for (const [what, file, reply] of [
		["a filter's page instead of the data", "pob2-data.pack.gz", html],
		[
			"half of the data",
			"pob2-data.pack.gz",
			(r) => r.fulfill({ body: pack.subarray(0, 3e6) }),
		],
		["a filter's page instead of the engine", "lua_engine.wasm", html],
	]) {
		const { state, answer } = broken(file, reply);
		await withPage(browser, { name: what, answer }, async (p) => {
			const { page, counted } = p;
			await paste(page, F4);
			await run(page, "#submit");
			equal(`${what}: its own card`, await card(page, counted), {
				title: "Download damaged",
				counted: "report-failed-download_damaged",
			});
			equal(`${what}: tried twice`, state.asked, 2);
			check(
				`${what}: not kept`,
				!(await cachedFiles(page)).includes(file),
				String(await cachedFiles(page)),
			);
			check(`${what}: internals folded`, await visible(page, "#error-more"));
			await shots(page, "card-damaged", "#error");
		});
	}

	await withPage(
		browser,
		{
			name: "connection lost",
			...broken("pob2-data.pack.gz", (r) => r.abort("connectionreset")),
		},
		async ({ page, counted }) => {
			await paste(page, F4);
			await run(page, "#submit");
			equal("connection lost: its card", await card(page, counted), {
				title: "Download failed",
				counted: "report-failed-download",
			});
			await shots(page, "card-download", "#error");
		},
	);

	// the data never answers: two tries of 20 s, then the card; the bar does not move meanwhile
	{
		const { state, answer } = broken("pob2-data.pack.gz", () => {});
		await withPage(
			browser,
			{ name: "a download that hangs", answer },
			async ({ page, counted }) => {
				await paste(page, F4);
				const start = Date.now();
				const ended = run(page, "#submit");
				await page.waitForTimeout(15_000);
				const bar = await page.evaluate(() => window.__poe2gcProgress);
				check(
					"a download that hangs: the bar waits for the bytes",
					bar < 15,
					`${bar} %`,
				);
				await ended;
				const took = (Date.now() - start) / 1000;
				equal("a download that hangs: its card", await card(page, counted), {
					title: "Download failed",
					counted: "report-failed-download",
				});
				check(
					"a download that hangs: given up after two tries of 20 s",
					took > 38 && took < 75 && state.asked === 2,
					`${took} s, ${state.asked} requests`,
				);
			},
		);
	}

	// one icon never answers, and a damaged manifest is already in the cache of a first visit
	{
		const { answer } = broken(/^art\/.*\.webp$/, async (route, state) => {
			if (state.asked === 1) return; // hangs
			state.asked = 2;
			const file = decodeURIComponent(
				new URL(route.request().url()).pathname.split("/app/")[1],
			);
			await route.fulfill({ body: readFileSync(join(appDir, file)) });
		});
		await withPage(
			browser,
			{ name: "an icon that hangs", answer },
			async ({ page, errors }) => {
				await paste(page, F4);
				check(
					"an icon that hangs: the report comes",
					await run(page, "#submit"),
				);
				const art = await page.evaluate(() => window.__poe2gcLastResult.art);
				check(
					"an icon that hangs: within the limit, with the other icons",
					art.ms < 13_000 && art.files - art.failed > art.files / 2,
					JSON.stringify(art),
				);
				equal("an icon that hangs: console errors", errors, []);
			},
		);
	}
}

async function buildFlow(browser) {
	const lowMemory = (mib) => ({
		answer: async (file, route) => {
			if (file !== "engine-worker.js") return false;
			await route.fulfill({
				contentType: "text/javascript",
				body: `{const g=WebAssembly.Memory.prototype.grow;WebAssembly.Memory.prototype.grow=function(d){if(this.buffer.byteLength+d*65536>${mib}*1048576)throw new RangeError("WebAssembly.Memory.grow(): Maximum memory size exceeded");return g.call(this,d)}}\n${readFileSync(join(appDir, "engine-worker.js"), "utf8")}`,
			});
			return true;
		},
	});
	for (const mib of [120, 190]) // before the engine starts, and after
		await withPage(
			browser,
			{ name: `memory ends at ${mib} MiB`, ...lowMemory(mib) },
			async ({ page, counted }) => {
				await paste(page, F4);
				await run(page, "#submit");
				equal(
					`memory ends at ${mib} MiB: its card`,
					await card(page, counted),
					{
						title: "Not enough memory",
						counted: "report-failed-too_heavy",
					},
				);
				await shots(page, "card-memory", "#error");
			},
		);

	await withPage(browser, { name: "Early Access" }, async (p) => {
		const { page, counted } = p;
		await page.setInputFiles("#guide-file", {
			name: "old.build",
			mimeType: "application/json",
			buffer: Buffer.from(
				JSON.stringify({
					name: "Old",
					ascendancy: "Mercenary3",
					passives: [{ id: "slow_mitigation1" }],
					skills: [],
					inventory_slots: [],
				}),
			),
		});
		await page.fill("#mine", F4.user);
		await page.waitForFunction(
			() => !document.getElementById("submit").disabled,
		);
		await run(page, "#submit");
		equal("an Early Access .build file: its card", await card(page, counted), {
			title: "Build file not supported",
			counted: "report-failed-unsupported_build_file",
		});
		await shots(page, "card-build-file", "#error");

		// an Early Access character: refused at once, by name, before the engine is asked for anything
		counted.length = 0;
		await page.click("#guide-clear");
		await paste(page, { guide: F4.guide, user: EARLY_ACCESS });
		const start = Date.now();
		await run(page, "#submit");
		equal("an Early Access character: its card", await card(page, counted), {
			title: "Early Access build not supported",
			counted: "report-failed-unsupported_tree_0_x",
		});
		check(
			"an Early Access character: named, and what to do is about the character",
			/^Your build uses/.test(await page.textContent("#error-text")) &&
				/^Import your character again/.test(
					await page.textContent("#error-todo"),
				),
		);
		check(
			"an Early Access character: refused without the engine",
			Date.now() - start < 5000,
			`${Date.now() - start} ms`,
		);

		// a 1.0 character that also keeps a tree of an early version, which the app does not ship
		counted.length = 0;
		await paste(page, { guide: F4.guide, user: KEEPS_OLD_TREE });
		await run(page, "#submit");
		equal("an old extra tree: its card", await card(page, counted), {
			title: "Old passive tree in a code",
			counted: "report-failed-unsupported_tree",
		});
		check(
			"an old extra tree: whose code it is, and to delete that tree",
			/^(User build|Your character).*0[._]2/.test(
				await page.textContent("#error-detail"),
			) && /delete the old trees/.test(await page.textContent("#error-todo")),
			await page.textContent("#error-detail"),
		);
		await shots(page, "card-old-tree", "#error");
	});
}

const { browser, beacons } = await launch();
try {
	for (const [part, flow] of [
		["page", pageFlow],
		["downloads", downloadFlow],
		["builds", buildFlow],
	])
		if (only === undefined || only === part) await flow(browser);
} finally {
	await browser.close();
}
finish("app-failures");
