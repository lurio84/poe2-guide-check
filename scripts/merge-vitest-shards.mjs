// Merges the JSON reports of the `engine` shards into one, and fails when a test failed or a test file did not run.
// Usage: node scripts/merge-vitest-shards.mjs --out <file> [--expect <shards>] [--exclude <test file>]... <shard.json>...
import { existsSync, globSync, readFileSync, writeFileSync } from "node:fs";

/** Same as `include` in vitest.config.ts (tests/unit/merge-vitest-shards.test.ts compares them). */
export const TEST_FILES = "tests/**/*.test.ts";

const NUMERIC_FIELDS = [
	"numTotalTestSuites",
	"numPassedTestSuites",
	"numFailedTestSuites",
	"numPendingTestSuites",
	"numTotalTests",
	"numPassedTests",
	"numFailedTests",
	"numPendingTests",
	"numTodoTests",
];

function parseArgs(argv) {
	let out = null;
	let expect = null;
	const excluded = [];
	const inputs = [];
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--out") {
			out = argv[++i];
		} else if (arg.startsWith("--out=")) {
			out = arg.slice("--out=".length);
		} else if (arg === "--expect") {
			expect = argv[++i];
		} else if (arg.startsWith("--expect=")) {
			expect = arg.slice("--expect=".length);
		} else if (arg === "--exclude") {
			excluded.push(argv[++i]);
		} else {
			inputs.push(arg);
		}
	}
	if (!out) {
		throw new Error("Missing required --out <file> argument");
	}
	let expectedCount = null;
	if (expect !== null) {
		if (!/^\d+$/.test(expect) || Number(expect) < 1) {
			throw new Error(
				`Invalid --expect value "${expect}": expected a positive integer`,
			);
		}
		expectedCount = Number(expect);
	}
	if (expectedCount !== null && inputs.length !== expectedCount) {
		throw new Error(
			`Expected ${expectedCount} shard JSON file(s), found ${inputs.length}`,
		);
	}
	if (inputs.length === 0) {
		throw new Error("Provide at least one shard JSON file");
	}
	return { out, inputs, excluded };
}

/** Every test file of the repository in the current folder, with `/`. */
export function repoTestFiles() {
	return globSync(TEST_FILES)
		.map((file) => file.replaceAll("\\", "/"))
		.sort();
}

/** Whether an entry of a Vitest report is about this test file: the report has the absolute path on its machine. */
export function isReportOf(result, file) {
	return String(result.name).replaceAll("\\", "/").endsWith(`/${file}`);
}

/**
 * What is wrong with where the test files ran, one line each: every file of the repository in exactly one shard,
 * except the ones excluded on purpose, which may be missing. Pure.
 */
export function placementProblems(testResults, files, excluded = []) {
	if (files.length === 0) return [`no test file found by ${TEST_FILES}`];
	const problems = excluded
		.filter((file) => !files.includes(file))
		.map((file) => `${file}: excluded, but there is no such test file`);
	for (const file of files) {
		const times = testResults.filter((r) => isReportOf(r, file)).length;
		if (times > 1) problems.push(`${file}: ran in ${times} shards`);
		if (times === 0 && !excluded.includes(file))
			problems.push(`${file}: ran in no shard`);
	}
	return problems;
}

function loadShard(filePath) {
	if (!existsSync(filePath)) {
		throw new Error(`Shard file not found: ${filePath}`);
	}
	let data;
	try {
		data = JSON.parse(readFileSync(filePath, "utf8"));
	} catch (err) {
		throw new Error(`Failed to parse shard JSON ${filePath}: ${err.message}`);
	}
	if (!data || typeof data !== "object" || !Array.isArray(data.testResults)) {
		throw new Error(
			`Invalid shard JSON ${filePath}: expected object with testResults array`,
		);
	}
	return data;
}

function mergeShards(shards) {
	const merged = {};
	for (const field of NUMERIC_FIELDS) {
		merged[field] = 0;
	}
	merged.startTime = Number.POSITIVE_INFINITY;
	merged.success = true;
	merged.testResults = [];

	for (const shard of shards) {
		for (const field of NUMERIC_FIELDS) {
			const val = shard[field];
			if (typeof val === "number" && Number.isFinite(val)) {
				merged[field] += val;
			}
		}
		if (
			typeof shard.startTime === "number" &&
			shard.startTime < merged.startTime
		) {
			merged.startTime = shard.startTime;
		}
		if (shard.success !== true) {
			merged.success = false;
		}
		merged.testResults.push(...shard.testResults);
	}

	if (!Number.isFinite(merged.startTime)) {
		merged.startTime = 0;
	}
	if (merged.numFailedTests > 0 || merged.numFailedTestSuites > 0) {
		merged.success = false;
	}
	return merged;
}

function main() {
	const { out, inputs, excluded } = parseArgs(process.argv.slice(2));
	const shards = inputs.map(loadShard);
	const merged = mergeShards(shards);

	writeFileSync(out, JSON.stringify(merged), "utf8");

	const skipped = merged.numPendingTests + merged.numTodoTests;
	console.log(
		`Merged ${inputs.length} shards into ${out}: ${merged.testResults.length} files, ${merged.numPassedTests} passed, ${merged.numFailedTests} failed, ${skipped} skipped (${merged.numTotalTests} total)`,
	);

	if (!merged.success) {
		console.error(
			`Merged report indicates failure (numFailedTests=${merged.numFailedTests}, numFailedTestSuites=${merged.numFailedTestSuites})`,
		);
		process.exitCode = 1;
	}
	const problems = placementProblems(
		merged.testResults,
		repoTestFiles(),
		excluded,
	);
	if (problems.length > 0)
		throw new Error(
			`not every test file ran in exactly one shard\n  ${problems.join("\n  ")}`,
		);
}

// `!== false`, not a plain truth test: a Node without import.meta.main must merge, not exit 0 having done nothing.
if (import.meta.main !== false) {
	try {
		main();
	} catch (err) {
		console.error(`merge-vitest-shards: ${err.message}`);
		process.exitCode = 1;
	}
}
