// Shared by the click-through scripts of the built app (app-flow.mjs, app-failures.mjs): the app
// served from browser/dist/app under the live host name, so that the counter works, with every other
// request answered here.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = resolve(here, "..", "..");
export const appDir =
	process.env.APP_DIR ?? join(repoRoot, "browser", "dist", "app");
export const LIVE = "https://lurio84.github.io/poe2-guide-check/app/";
const shotsDir = process.env.APP_FLOW_SHOTS;
const RUN_TIMEOUT_MS = 240_000;
const TYPES = {
	".html": "text/html",
	".js": "text/javascript",
	".wasm": "application/wasm",
	".json": "application/json",
	".webp": "image/webp",
	".png": "image/png",
	".txt": "text/plain",
};

if (!existsSync(join(appDir, "engine-worker.js")))
	throw new Error("Build the app first: node browser/scripts/build-app.mjs");
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

export const fixture = (rel) =>
	readFileSync(join(repoRoot, "tests", "fixtures", rel), "utf8").trim();
export const F6 = {
	guide: fixture("F6/guide.txt"),
	user: fixture("F6/user.txt"),
};
export const F4 = {
	guide: fixture("F4/guide.txt"),
	user: fixture("F4/user.txt"),
};
export const EARLY_ACCESS = fixture("unit/tree04-shaman.txt");

/**
 * Answers every request of a page on the live address from disk. `answer(file, route)` may take one
 * over (return true). Counted events go to `counted`.
 */
export function liveSite(counted, answer = () => false) {
	return async (route) => {
		const url = new URL(route.request().url());
		if (url.hostname === "poe2gc.goatcounter.com") {
			counted.push(url.searchParams);
			return route.fulfill({ status: 200, contentType: "image/gif" });
		}
		if (!url.href.startsWith(LIVE)) return route.abort();
		const file = decodeURIComponent(
			url.pathname.split("/app/")[1] || "index.html",
		);
		if (await answer(file, route)) return;
		if (!existsSync(join(appDir, file))) return route.fulfill({ status: 404 });
		return route.fulfill({
			contentType: TYPES[extname(file)] ?? "application/octet-stream",
			body: readFileSync(join(appDir, file)),
		});
	};
}

let failures = 0;
export function check(what, ok, detail = "") {
	if (!ok) failures++;
	console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `: ${detail}`}`);
}
export const equal = (what, got, want) =>
	check(
		what,
		JSON.stringify(got) === JSON.stringify(want),
		`got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`,
	);

/** `top`: the element to bring to the top of the window, for the long form view. */
export async function shots(page, name, top) {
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

export async function newPage(browser, url, routes, options) {
	const context = await browser.newContext({
		viewport: { width: 1440, height: 900 },
		...options,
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

export const visible = (page, sel) => page.locator(sel).isVisible();
export const optionsOf = (page, sel) =>
	page.$$eval(`${sel} option`, (all) =>
		all.map((o) =>
			(o.closest("optgroup") || o).disabled || o.disabled
				? `(${o.textContent})`
				: o.textContent,
		),
	);

export async function paste(page, { guide, user }, { ready = true } = {}) {
	await page.fill("#guide", guide);
	await page.fill("#mine", user);
	if (!ready) return;
	await page.waitForFunction(() => !document.getElementById("submit").disabled);
}

/** Presses `button` and waits for the report or the error card; returns the report's JSON. */
export async function run(page, button) {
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

/** Prints the result and ends the process with it. */
export function finish(name) {
	console.log(failures === 0 ? `${name}: PASS` : `${name}: ${failures} FAILED`);
	if (failures > 0) process.exit(1);
}
