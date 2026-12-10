import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const browserRoot = resolve(here, "..");
const repoRoot = resolve(browserRoot, "..");
const appDir = join(browserRoot, "dist", "app");
const outBase = join(browserRoot, "dist", "browser-parity-out");

const FIXTURES = ["F1", "F2", "F3"];
const PRESET = "pinnacle-boss";
const REL_TOL = 0.001; // 0.1%
const ABS_TOL = 1e-9;
const RUN_TIMEOUT_MS = 240_000;

const MIME = {
	".html": "text/html; charset=utf-8",
	".js": "application/javascript; charset=utf-8",
	".mjs": "application/javascript; charset=utf-8",
	".wasm": "application/wasm",
	".gz": "application/octet-stream",
	".json": "application/json; charset=utf-8",
};

function numbersMatch(a, b) {
	if (a === b) return true;
	const diff = Math.abs(a - b);
	if (diff <= ABS_TOL) return true;
	const denom = Math.max(Math.abs(a), Math.abs(b));
	return denom > 0 && diff <= REL_TOL * denom;
}

function compareValues(nativeVal, wasmVal, path, diffs) {
	if (diffs.length >= 20) return;

	if (typeof nativeVal === "number" && typeof wasmVal === "number") {
		if (!numbersMatch(nativeVal, wasmVal)) {
			const rel =
				Math.max(Math.abs(nativeVal), Math.abs(wasmVal)) > 0
					? (
							(Math.abs(nativeVal - wasmVal) /
								Math.max(Math.abs(nativeVal), Math.abs(wasmVal))) *
							100
						).toFixed(4)
					: "inf";
			diffs.push(`${path}: native=${nativeVal} wasm=${wasmVal} (${rel}%)`);
		}
		return;
	}

	if (nativeVal === wasmVal) return;

	if (
		nativeVal === null ||
		wasmVal === null ||
		typeof nativeVal !== typeof wasmVal
	) {
		diffs.push(
			`${path}: native=${JSON.stringify(nativeVal)} wasm=${JSON.stringify(wasmVal)}`,
		);
		return;
	}

	if (Array.isArray(nativeVal) || Array.isArray(wasmVal)) {
		if (!Array.isArray(nativeVal) || !Array.isArray(wasmVal)) {
			diffs.push(`${path}: array mismatch`);
			return;
		}
		if (nativeVal.length !== wasmVal.length) {
			diffs.push(
				`${path}.length: native=${nativeVal.length} wasm=${wasmVal.length}`,
			);
		}
		const n = Math.min(nativeVal.length, wasmVal.length);
		for (let i = 0; i < n; i++) {
			compareValues(nativeVal[i], wasmVal[i], `${path}[${i}]`, diffs);
		}
		return;
	}

	if (typeof nativeVal === "object") {
		const keys = new Set([...Object.keys(nativeVal), ...Object.keys(wasmVal)]);
		for (const key of keys) {
			compareValues(nativeVal[key], wasmVal[key], `${path}.${key}`, diffs);
		}
		return;
	}

	diffs.push(
		`${path}: native=${JSON.stringify(nativeVal)} wasm=${JSON.stringify(wasmVal)}`,
	);
}

function compareReports(nativeReport, wasmReport) {
	const diffs = [];

	const nativeKeys = (nativeReport.rows ?? []).map((r) => r.key);
	const wasmKeys = (wasmReport.rows ?? []).map((r) => r.key);
	if (nativeKeys.length !== wasmKeys.length) {
		diffs.push(
			`rows.length: native=${nativeKeys.length} wasm=${wasmKeys.length}`,
		);
	} else {
		for (let i = 0; i < nativeKeys.length; i++) {
			if (nativeKeys[i] !== wasmKeys[i]) {
				diffs.push(
					`rows[${i}].key: native=${nativeKeys[i]} wasm=${wasmKeys[i]}`,
				);
			}
		}
	}

	const rowCount = Math.min(
		(nativeReport.rows ?? []).length,
		(wasmReport.rows ?? []).length,
	);
	for (let i = 0; i < rowCount; i++) {
		const nr = nativeReport.rows[i];
		const wr = wasmReport.rows[i];
		for (const field of ["category", "name", "zero", "ambiguous", "illegal"]) {
			if (nr[field] !== wr[field]) {
				diffs.push(
					`rows[${i}](${nr.key}).${field}: native=${JSON.stringify(nr[field])} wasm=${JSON.stringify(wr[field])}`,
				);
			}
		}
		if (
			JSON.stringify(nr.ambiguousKeys ?? null) !==
			JSON.stringify(wr.ambiguousKeys ?? null)
		) {
			diffs.push(
				`rows[${i}](${nr.key}).ambiguousKeys: native=${JSON.stringify(nr.ambiguousKeys)} wasm=${JSON.stringify(wr.ambiguousKeys)}`,
			);
		}
	}

	compareValues(nativeReport, wasmReport, "report", diffs);
	return diffs;
}

function startStaticServer(rootDir) {
	return new Promise((resolveServer, rejectServer) => {
		const server = createServer((req, res) => {
			const urlPath = (req.url ?? "/").split("?")[0];
			const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
			const filePath = resolve(rootDir, rel);
			if (
				!filePath.startsWith(rootDir) ||
				!existsSync(filePath) ||
				!statSync(filePath).isFile()
			) {
				res.writeHead(404);
				res.end("Not found");
				return;
			}
			const body = readFileSync(filePath);
			res.writeHead(200, {
				"content-type":
					MIME[extname(filePath).toLowerCase()] ?? "application/octet-stream",
				"content-length": String(body.byteLength),
				"cache-control": "no-store",
			});
			res.end(body);
		});
		server.on("error", rejectServer);
		server.listen(0, "127.0.0.1", () => {
			const addr = server.address();
			if (!addr || typeof addr === "string") {
				rejectServer(new Error("Failed to bind static server"));
				return;
			}
			resolveServer({ server, url: `http://127.0.0.1:${addr.port}/` });
		});
	});
}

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
		await page.selectOption("#preset", PRESET);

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
