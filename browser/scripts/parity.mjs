import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compareOptionsFor, compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { guideVersionCheck } from "../../src/guide-sets.ts";
import { buildFullReport, reportJson } from "../../src/report/render.ts";
import { WasmEngineHost } from "../src/wasm-host.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..");
const outBase = resolve(here, "..", "dist", "parity-out");

const FIXTURES = ["F4", "F5", "F6", "F7"];
const PRESET = "pinnacle-boss";
const REL_TOL = 0.001; // 0.1%
const ABS_TOL = 1e-9;
// The engine keeps its heap near 610 MiB on these pairs (spec/R-38.md, Memory); 1,509 without its limit
const MAX_PEAK_MIB = 800;

function decodeFile(filePath) {
	const raw = readFileSync(filePath, "utf8");
	const trimmed = raw.trim();
	if (trimmed.startsWith("<") && trimmed.includes("<PathOfBuilding2")) {
		return trimmed;
	}
	return decodeShareCode(raw);
}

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

	// 1. Ordered list of ranked row keys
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

	// 2. Flags/status per row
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

	// 3. Full recursive comparison (every numeric field within 0.1% rel / 1e-9 abs, plus flags/structure)
	compareValues(nativeReport, wasmReport, "report", diffs);

	return diffs;
}

async function runFixture(fixture) {
	const guidePath = join(repoRoot, "tests", "fixtures", fixture, "guide.txt");
	const userPath = join(repoRoot, "tests", "fixtures", fixture, "user.txt");
	const nativeDir = join(outBase, `${fixture}-native`);
	const wasmDir = join(outBase, `${fixture}-wasm`);
	mkdirSync(nativeDir, { recursive: true });
	mkdirSync(wasmDir, { recursive: true });

	// Run native CLI first (one engine process at a time)
	const tNative0 = performance.now();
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
	const nativeMs = performance.now() - tNative0;
	const nativeReport = JSON.parse(
		readFileSync(join(nativeDir, "report.json"), "utf8"),
	);

	// Run WASM host second (after native process has exited)
	const tWasm0 = performance.now();
	const guideXml = decodeFile(guidePath);
	const userXml = decodeFile(userPath);
	const wasmHost = new WasmEngineHost();
	let wasmReport;
	let peakBytes = 0;
	try {
		const report = await compareReport(
			wasmHost,
			guideXml,
			userXml,
			compareOptionsFor(PRESET),
		);
		const version = guideVersionCheck(guideXml, userXml);
		const full = buildFullReport(report, version);
		wasmReport = JSON.parse(JSON.stringify(reportJson(report, full)));
		writeFileSync(
			join(wasmDir, "report.json"),
			JSON.stringify(wasmReport),
			"utf8",
		);
		peakBytes = wasmHost.peakMemoryBytes;
	} finally {
		await wasmHost.shutdown().catch(() => {});
	}
	const wasmMs = performance.now() - tWasm0;

	const diffs = compareReports(nativeReport, wasmReport);
	if (peakBytes > MAX_PEAK_MIB * 1024 * 1024)
		diffs.push(`the heap passed ${MAX_PEAK_MIB} MiB`);
	const status = diffs.length === 0 ? "PASS" : "FAIL";
	const peakMiB = (peakBytes / (1024 * 1024)).toFixed(1);
	const summary = `${fixture}: ${status} | native ${(nativeMs / 1000).toFixed(2)}s vs wasm ${(wasmMs / 1000).toFixed(2)}s | wasm peak ${peakMiB} MiB`;
	if (diffs.length === 0) {
		console.log(summary);
	} else {
		console.log(`${summary} | diffs: ${diffs.slice(0, 5).join("; ")}`);
	}
	return diffs.length === 0;
}

rmSync(outBase, { recursive: true, force: true });
let allPassed = true;
try {
	for (const fixture of FIXTURES) {
		const ok = await runFixture(fixture);
		if (!ok) allPassed = false;
	}
} finally {
	rmSync(outBase, { recursive: true, force: true });
}

if (!allPassed) {
	process.exit(1);
}
