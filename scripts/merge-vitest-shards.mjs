import { existsSync, readFileSync, writeFileSync } from "node:fs";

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
	return { out, inputs };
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
	const { out, inputs } = parseArgs(process.argv.slice(2));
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
		process.exit(1);
	}
}

try {
	main();
} catch (err) {
	console.error(`merge-vitest-shards: ${err.message}`);
	process.exit(1);
}
