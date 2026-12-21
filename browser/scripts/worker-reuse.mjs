// Acceptance test for worker reuse: one page (= one Web Worker) runs F4 -> F5 -> F6 -> F7 -> F4
// and every report must equal the report a fresh worker produces for the same fixture,
// under the same comparator browser-parity.mjs uses. Logs wasm memory after each run.
// Optional: WORKER_REUSE_EXTRA=n appends n more runs (cycling F5..F7, F4) to watch memory growth.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { compareReports, startStaticServer } from "./parity-lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const browserRoot = resolve(here, "..");
const repoRoot = resolve(browserRoot, "..");
const appDir = join(browserRoot, "dist", "app");

const PRESET = "pinnacle-boss";
const RUN_TIMEOUT_MS = 240_000;
const SEQUENCE = ["F4", "F5", "F6", "F7", "F4"];
const extra = Number(process.env.WORKER_REUSE_EXTRA ?? "0");
for (let i = 0; i < extra; i++) SEQUENCE.push(["F5", "F6", "F7", "F4"][i % 4]);

const MIB = 1024 * 1024;
const mib = (b) => (b / MIB).toFixed(1);

function codes(fixture) {
	const dir = join(repoRoot, "tests", "fixtures", fixture);
	return {
		guide: readFileSync(join(dir, "guide.txt"), "utf8").trim(),
		user: readFileSync(join(dir, "user.txt"), "utf8").trim(),
	};
}

async function runOnPage(page, fixture) {
	const { guide, user } = codes(fixture);
	await page.fill("#guide", guide);
	await page.fill("#mine", user);
	await page.check(`input[name="preset"][value="${PRESET}"]`, { force: true });
	const t0 = performance.now();
	await page.click("#submit");
	await page.waitForFunction(
		() => {
			const res = document.getElementById("result-view");
			const err = document.getElementById("error");
			return Boolean((res && !res.hidden) || (err && !err.hidden));
		},
		undefined,
		{ timeout: RUN_TIMEOUT_MS },
	);
	const ms = performance.now() - t0;
	const out = await page.evaluate(() => {
		const err = document.getElementById("error");
		if (err && !err.hidden) {
			return {
				ok: false,
				error: document.getElementById("error-text")?.textContent,
			};
		}
		return { ok: true, last: window.__poe2gcLastResult };
	});
	if (!out.ok || !out.last?.json) {
		throw new Error(`run failed for ${fixture}: ${out.error ?? "no json"}`);
	}
	return { ms, ...out.last };
}

if (!existsSync(join(appDir, "engine-worker.js"))) {
	execFileSync(process.execPath, [join(here, "build-app.mjs")], {
		stdio: "inherit",
	});
}

const { server, url } = await startStaticServer(appDir);
let failed = false;
const browser = await chromium.launch({ headless: true });
try {
	// Reference: a fresh worker (new context, first run) per fixture.
	const fresh = new Map();
	for (const fixture of new Set(SEQUENCE)) {
		const ctx = await browser.newContext({
			viewport: { width: 1280, height: 900 },
		});
		try {
			const page = await ctx.newPage();
			await page.goto(url, { waitUntil: "domcontentloaded" });
			const r = await runOnPage(page, fixture);
			fresh.set(fixture, r.json);
			console.log(
				`[fresh] ${fixture}: ${(r.ms / 1000).toFixed(1)}s | wasm ${mib(r.memoryBytes)} MiB | runsServed ${r.runsServed}`,
			);
		} finally {
			await ctx.close();
		}
	}

	// One worker serving the whole sequence (the page keeps it between runs).
	const ctx = await browser.newContext({
		viewport: { width: 1280, height: 900 },
	});
	try {
		const page = await ctx.newPage();
		await page.goto(url, { waitUntil: "domcontentloaded" });
		let n = 0;
		for (const fixture of SEQUENCE) {
			n += 1;
			if (n > 1) await page.click("#again");
			const r = await runOnPage(page, fixture);
			const diffs = compareReports(fresh.get(fixture), r.json);
			if (diffs.length > 0) failed = true;
			console.log(
				`[reused] run ${n} ${fixture}: ${diffs.length === 0 ? "PASS" : "FAIL"} | differences ${diffs.length} | ${(r.ms / 1000).toFixed(1)}s | wasm ${mib(r.memoryBytes)} MiB (peak ${mib(r.peakMemoryBytes)}) | runsServed ${r.runsServed}${r.recycled ? " | recycled" : ""}${diffs.length ? ` | ${diffs.slice(0, 5).join("; ")}` : ""}`,
			);
			if (r.runsServed !== n && !SEQUENCE.slice(0, n - 1).includes("recycle")) {
				// runsServed restarts at 1 after a recycle; anything else means a new worker.
				if (r.runsServed !== 1) failed = true;
			}
		}
	} finally {
		await ctx.close();
	}
} finally {
	await browser.close();
	await new Promise((r) => server.close(r));
}
if (failed) process.exit(1);
