import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox } from "playwright";
import { compareReports, startStaticServer } from "./parity-lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const browserRoot = resolve(here, "..");
const repoRoot = resolve(browserRoot, "..");
const appDir = join(browserRoot, "dist", "app");
const outBase = join(browserRoot, "dist", "browser-parity-out");

const FIXTURES = ["F4", "F5", "F6", "F7"];
const PRESET = "pinnacle-boss";
const RUN_TIMEOUT_MS = 240_000;

function runNativeFixtures() {
	const reports = new Map();
	for (const fixture of FIXTURES) {
		const guidePath = join(repoRoot, "tests", "fixtures", fixture, "guide.txt");
		const userPath = join(repoRoot, "tests", "fixtures", fixture, "user.txt");
		const nativeDir = join(outBase, `${fixture}-native`);
		mkdirSync(nativeDir, { recursive: true });
		execFileSync(
			process.execPath,
			[
				join(repoRoot, "src", "cli.ts"),
				guidePath,
				userPath,
				"--preset",
				PRESET,
				"--out",
				nativeDir,
			],
			{ cwd: repoRoot, stdio: "pipe" },
		);
		reports.set(
			fixture,
			JSON.parse(readFileSync(join(nativeDir, "report.json"), "utf8")),
		);
	}
	return reports;
}

async function runSinglePageComparison(page) {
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
	const elapsedMs = performance.now() - t0;

	const outcome = await page.evaluate(() => {
		const err = document.getElementById("error");
		if (err && !err.hidden) {
			return {
				ok: false,
				error: `${document.getElementById("error-kind")?.textContent}: ${document.getElementById("error-text")?.textContent} (${document.getElementById("error-notice")?.textContent})`,
			};
		}
		const iframe = document.getElementById("report");
		const last = window.__poe2gcLastResult ?? null;
		return {
			ok: true,
			hasHtml: Boolean(iframe && iframe.getAttribute("srcdoc")?.length > 100),
			json: last?.json ?? null,
			peakMemoryBytes: last?.peakMemoryBytes ?? 0,
		};
	});
	return { elapsedMs, ...outcome };
}

async function runBrowserFixture(browser, baseUrl, fixture, nativeReport) {
	const guideCode = readFileSync(
		join(repoRoot, "tests", "fixtures", fixture, "guide.txt"),
		"utf8",
	).trim();
	const userCode = readFileSync(
		join(repoRoot, "tests", "fixtures", fixture, "user.txt"),
		"utf8",
	).trim();

	const context = await browser.newContext({
		viewport: { width: 1280, height: 900 },
	});
	try {
		const page = await context.newPage();
		const pageErrors = [];
		page.on("pageerror", (e) => pageErrors.push(e.message));

		await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
		await page.fill("#guide", guideCode);
		await page.fill("#mine", userCode);
		await page.check(`input[name="preset"][value="${PRESET}"]`, {
			force: true,
		});

		// Cold run (empty Cache API -> downloads wasm + data pack)
		const cold = await runSinglePageComparison(page);
		if (!cold.ok || !cold.json || !cold.hasHtml) {
			return {
				passed: false,
				coldMs: cold.elapsedMs,
				warmMs: 0,
				peakBytes: cold.peakMemoryBytes ?? 0,
				diffs: [
					cold.error ??
						`missing result/html (pageErrors: ${pageErrors.join("; ")})`,
				],
			};
		}

		// Warm run (same browser context -> Cache API hit)
		await page.click("#again");
		const warm = await runSinglePageComparison(page);
		if (!warm.ok || !warm.json || !warm.hasHtml) {
			return {
				passed: false,
				coldMs: cold.elapsedMs,
				warmMs: warm.elapsedMs,
				peakBytes: Math.max(
					cold.peakMemoryBytes ?? 0,
					warm.peakMemoryBytes ?? 0,
				),
				diffs: [
					warm.error ??
						`warm run failed (pageErrors: ${pageErrors.join("; ")})`,
				],
			};
		}

		const diffs = compareReports(nativeReport, cold.json);
		const warmDiffs = compareReports(nativeReport, warm.json);
		if (diffs.length === 0 && warmDiffs.length > 0) {
			diffs.push(...warmDiffs.map((d) => `warm:${d}`));
		}

		return {
			passed: diffs.length === 0,
			coldMs: cold.elapsedMs,
			warmMs: warm.elapsedMs,
			peakBytes: Math.max(cold.peakMemoryBytes ?? 0, warm.peakMemoryBytes ?? 0),
			diffs,
		};
	} finally {
		await context.close();
	}
}

// Ensure browser/dist/app/ is built
if (!existsSync(join(appDir, "engine-worker.js"))) {
	execFileSync(process.execPath, [join(here, "build-app.mjs")], {
		stdio: "inherit",
	});
}

rmSync(outBase, { recursive: true, force: true });
mkdirSync(outBase, { recursive: true });

let allPassed = true;
const { server, url: baseUrl } = await startStaticServer(appDir);

try {
	const nativeReports = runNativeFixtures();

	const browsers = [
		["chromium", chromium],
		["firefox", firefox],
	];

	for (const [name, launcher] of browsers) {
		const browser = await launcher.launch({ headless: true });
		try {
			for (const fixture of FIXTURES) {
				const res = await runBrowserFixture(
					browser,
					baseUrl,
					fixture,
					nativeReports.get(fixture),
				);
				const status = res.passed ? "PASS" : "FAIL";
				const coldS = (res.coldMs / 1000).toFixed(2);
				const warmS = (res.warmMs / 1000).toFixed(2);
				const peakMiB = (res.peakBytes / (1024 * 1024)).toFixed(1);
				const line = `[${name}] ${fixture}: ${status} | cold ${coldS}s | warm ${warmS}s | peak ${peakMiB} MiB`;
				if (res.passed) {
					console.log(line);
				} else {
					allPassed = false;
					console.log(`${line} | diffs: ${res.diffs.slice(0, 5).join("; ")}`);
				}
			}
		} finally {
			await browser.close();
		}
	}
} finally {
	await new Promise((r) => server.close(r));
	rmSync(outBase, { recursive: true, force: true });
}

if (!allPassed) {
	process.exit(1);
}
