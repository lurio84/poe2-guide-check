#!/usr/bin/env node
// The only writer of features-status.json. Downloads CI's vitest JSON report (or runs the full
// suite locally with --local / when no artifact exists) and marks an ID as passing when it has at
// least one test, none todo/skipped/expected-fail, and all of them pass.
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// No trigger-level paths list (engine.yml runs on every push/PR): returns [], so every commit counts
// as an engine-path commit (empty pathspec = whole tree: dirty check covers everything, HEAD is newest).
export function parseEnginePaths(
	yml = readFileSync(".github/workflows/engine.yml", "utf8"),
) {
	const block = yml.match(/paths:\r?\n((?:[ \t]+- .*\r?\n)+)/);
	if (!block) return [];
	const paths = [...block[1].matchAll(/- "([^"]+)"/g)].map((m) => m[1]);
	if (paths.length !== block[1].trim().split(/\r?\n/).length)
		throw new Error("flip-status: unquoted entry in engine.yml paths");
	return paths;
}

// Gate: flip only when the Windows engine suite (engine.yml, CI only) is green on main for the newest
// local commit that touches its paths. H1 audit 2026-11-29: R-03/R-04b were flipped while engine.yml
// was red, and a flip commit never triggers engine.yml. `--check-ci` runs only this gate.
function engineGate() {
	const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
	const paths = parseEnginePaths();
	// Uncommitted engine-path edits would be flipped without ever running in engine.yml.
	const dirty = git("status", "--porcelain", "--", ...paths);
	if (dirty)
		return { error: `uncommitted changes under engine paths:\n${dirty}` };
	git("fetch", "-q", "origin", "main");
	const last = git("log", "-1", "--format=%H", "HEAD", "--", ...paths);
	const isAncestor = (a, b) => {
		try {
			git("merge-base", "--is-ancestor", a, b);
			return true;
		} catch {
			return false;
		}
	};
	if (!isAncestor(last, "origin/main"))
		return {
			error: `engine-path commit ${last.slice(0, 7)} is not on origin/main: push it and wait for engine.yml`,
		};
	const runs = JSON.parse(
		execFileSync(
			"gh",
			[
				"run",
				"list",
				"--workflow",
				"engine.yml",
				"--branch",
				"main",
				"--limit",
				"30",
				"--json",
				"headSha,status,conclusion,databaseId",
			],
			{ encoding: "utf8" },
		),
	);
	const run = runs.find(
		(r) => r.status === "completed" && isAncestor(last, r.headSha),
	);
	if (!run)
		return {
			error: `no completed engine.yml run on main covers ${last.slice(0, 7)} yet`,
		};
	if (run.conclusion !== "success")
		return {
			error: `engine.yml run ${run.databaseId} on ${run.headSha.slice(0, 7)} is ${run.conclusion}`,
		};
	console.log(
		`flip-status: engine.yml run ${run.databaseId} green on ${run.headSha.slice(0, 7)}`,
	);
	return { run, paths };
}

function downloadCiResults(databaseId) {
	const dir = mkdtempSync(join(tmpdir(), "flip-status-"));
	try {
		execFileSync(
			"gh",
			[
				"run",
				"download",
				String(databaseId),
				"-n",
				"vitest-results",
				"-D",
				dir,
			],
			{ stdio: "pipe" },
		);
		const file = join(dir, "vitest-results.json");
		if (!existsSync(file)) return null;
		return JSON.parse(readFileSync(file, "utf8"));
	} catch {
		return null;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

function runLocalVitest(files = []) {
	const out = ".vitest-results.json";
	try {
		execFileSync(
			"npx",
			["vitest", "run", ...files, "--reporter=json", `--outputFile=${out}`],
			// SPEC R-06 asks for 100 cycles; set here, not in package.json, so only a protected change can lower it.
			// The flip gate also runs the weekly-only sweeps (POE2GC_WEEKLY), same as the weekly CI run.
			{
				stdio: "inherit",
				shell: true,
				env: { ...process.env, POE2GC_R06_CYCLES: "100", POE2GC_WEEKLY: "1" },
			},
		);
	} catch {
		// failing tests still produce the report; handled below
	}
	const results = JSON.parse(readFileSync(out, "utf8"));
	rmSync(out);
	return results;
}

// Vitest reports an expected failure (test.fails) as "passed", so IDs still marked .fails stay failing.
function walk(dir) {
	return readdirSync(dir).flatMap((n) => {
		const p = join(dir, n);
		return statSync(p).isDirectory()
			? walk(p)
			: p.endsWith(".test.ts")
				? [p]
				: [];
	});
}

// Titles of every test.fails / it.fails in the sources. The ID may sit anywhere in the title or
// only in an enclosing describe, so the match is by title and the IDs come from fullName.
export function collectFailsTitles(testsDir = "tests") {
	const failsTitles = new Set();
	for (const f of walk(testsDir)) {
		for (const m of readFileSync(f, "utf8").matchAll(
			/\.fails\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g,
		))
			failsTitles.add(m[2]);
	}
	return failsTitles;
}

export function isEngineTestPath(filePath, enginePaths) {
	if (!filePath) return false;
	// No path filter: engine.yml runs the whole suite, so every test file is covered by the CI artifact.
	if (enginePaths.length === 0) return true;
	const norm = filePath.replaceAll("\\", "/");
	for (const p of enginePaths) {
		if (!p.startsWith("tests/")) continue;
		if (p.endsWith("/**")) {
			const prefix = p.slice(0, -2);
			if (norm.startsWith(prefix) || norm.includes(`/${prefix}`)) return true;
		} else if (norm === p || norm.endsWith(`/${p}`)) {
			return true;
		}
	}
	return false;
}

export function collectNonEngineTests(testsDir = "tests", enginePaths = []) {
	return walk(testsDir)
		.map((f) => f.replaceAll("\\", "/"))
		.filter((f) => !isEngineTestPath(f, enginePaths));
}

// Keep only engine.yml-covered test files from CI's artifact and replace everything outside
// engine.yml's path filter (e.g. tests/unit/**) with fresh local results so stale CI artifacts
// can never hide newly added or edited non-engine tests.
export function mergeTestResults(ciResults, localResults, enginePaths) {
	const ciEngineOnly = ciResults.testResults.filter((r) =>
		isEngineTestPath(r.name, enginePaths),
	);
	return {
		testResults: [...ciEngineOnly, ...localResults.testResults],
	};
}

function summarizeAssertions(results, ids, failsTitles) {
	const byId = new Map(ids.map((id) => [id, []]));
	const pendingFails = new Set();
	// SPEC R-06 asks for 100 cycles: the restore test titles carry the count, so a lowered count in the
	// (unprotected) test file can't flip R-06.
	let r06Full = false;
	let r06Reduced = false;
	for (const t of results.testResults.flatMap((f) => f.assertionResults)) {
		// A "[weekly]" test is skipped on push runs (POE2GC_WEEKLY unset): ignore that skip so the rule's
		// per-push tests decide; on weekly runs it counts like any other test.
		if (
			/\[weekly\]/.test(t.title) &&
			(t.status === "pending" || t.status === "skipped")
		)
			continue;
		for (const m of t.fullName.matchAll(/\[(R-\d{2}[a-z]?)\]/g)) {
			const id = m[1];
			byId.get(id)?.push(t.status);
			if (id === "R-06") {
				r06Full ||= /\b100x\b/.test(t.title);
				r06Reduced ||= /\b\d+x\b/.test(t.title) && !/\b100x\b/.test(t.title);
			}
			if (failsTitles.has(t.title)) pendingFails.add(id);
		}
	}
	return { byId, pendingFails, r06Full, r06Reduced };
}

function preservedReason(id, statuses, { hasFails, r06Full, r06Reduced }) {
	if (hasFails || statuses.length === 0) return null;
	if (statuses.every((x) => x === "pending" || x === "skipped"))
		return "all tests skipped in CI";
	if (
		id === "R-06" &&
		!r06Full &&
		r06Reduced &&
		statuses.every((x) => x === "passed")
	)
		return "reduced cycles in CI (not 100x)";
	return null;
}

export function computeStatus(
	results,
	ids,
	failsTitles = new Set(),
	{ previousStatus, onKeep } = {},
) {
	const { byId, pendingFails, r06Full, r06Reduced } = summarizeAssertions(
		results,
		ids,
		failsTitles,
	);
	const status = {};
	for (const [id, s] of byId) {
		const hasFails = pendingFails.has(id);
		const prev = previousStatus?.[id];
		const keepReason = prev
			? preservedReason(id, s, { hasFails, r06Full, r06Reduced })
			: null;
		if (keepReason) {
			status[id] = { passes: Boolean(prev.passes) };
			onKeep?.(id, status[id].passes, keepReason);
			continue;
		}
		const passed = !hasFails && s.length > 0 && s.every((x) => x === "passed");
		status[id] = { passes: passed && (id !== "R-06" || r06Full) };
	}
	return status;
}

export function computeStatusFromFile(
	resultsPath,
	{ ids, testsDir = "tests", failsTitles, previousStatus, onKeep } = {},
) {
	const results = JSON.parse(readFileSync(resultsPath, "utf8"));
	const featureIds =
		ids ?? JSON.parse(readFileSync("features.json", "utf8")).ids;
	const fails = failsTitles ?? collectFailsTitles(testsDir);
	return computeStatus(results, featureIds, fails, { previousStatus, onKeep });
}

function main() {
	const gate = engineGate();
	if (gate.error) {
		console.error(`flip-status: refused, ${gate.error}`);
		process.exit(1);
	}
	if (process.argv.includes("--check-ci")) process.exit(0);

	let results = null;
	let fromArtifact = false;
	if (!process.argv.includes("--local")) {
		const ciResults = downloadCiResults(gate.run.databaseId);
		if (ciResults) {
			fromArtifact = true;
			const localTests = collectNonEngineTests("tests", gate.paths);
			const localResults =
				localTests.length > 0
					? runLocalVitest(localTests)
					: { testResults: [] };
			results = mergeTestResults(ciResults, localResults, gate.paths);
		} else {
			console.warn(
				`flip-status: warning: no vitest-results artifact for run ${gate.run.databaseId}; falling back to local vitest run`,
			);
		}
	}
	if (!results) results = runLocalVitest();

	const ids = JSON.parse(readFileSync("features.json", "utf8")).ids;
	const previousStatus =
		fromArtifact && existsSync("features-status.json")
			? JSON.parse(readFileSync("features-status.json", "utf8"))
			: undefined;
	const status = computeStatus(results, ids, collectFailsTitles("tests"), {
		previousStatus,
		onKeep: (id, passes, reason) =>
			console.log(`flip-status: keeping ${id}=${passes} (${reason})`),
	});
	writeFileSync(
		"features-status.json",
		`${JSON.stringify(status, null, "\t")}\n`,
	);
	const failing = Object.entries(status)
		.filter(([, v]) => !v.passes)
		.map(([k]) => k);
	console.log(
		`flip-status: ${ids.length - failing.length}/${ids.length} passing; failing: ${failing.join(", ") || "none"}`,
	);
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
	main();
}
