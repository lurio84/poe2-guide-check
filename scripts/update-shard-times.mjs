#!/usr/bin/env node
// Rebuilds tests/shard-times.json, the seconds per test file by which tests/shard-sequencer.ts splits the shards.
// Worth doing when the shards drift apart; old times only make the split uneven.
// Usage: node scripts/update-shard-times.mjs <vitest-results.json>...
// The input is the `vitest-results` artifact of an `engine` run: gh run download <run id> -n vitest-results
// With several reports, the last one that has a file wins. A file in none of them keeps the time it had (the packaging
// tests are not in most runs), and a file that is gone from the repository is dropped.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isReportOf, repoTestFiles } from "./merge-vitest-shards.mjs";

const OUT = "tests/shard-times.json";

/** Whole seconds, at least 1 per file: starting a file is not free, and 0 would put every quick file in one shard. */
export function shardTimes(files, reports, previous = {}) {
	const times = {};
	for (const file of files) {
		const entry = reports
			.flatMap((report) => report.testResults)
			.findLast((result) => isReportOf(result, file));
		const seconds = entry
			? Math.max(1, Math.ceil((entry.endTime - entry.startTime) / 1000))
			: previous[file];
		if (seconds !== undefined) times[file] = seconds;
	}
	return times;
}

function main() {
	const inputs = process.argv.slice(2);
	if (inputs.length === 0)
		throw new Error("usage: update-shard-times.mjs <vitest-results.json>...");
	const read = (path) => JSON.parse(readFileSync(path, "utf8"));
	const files = repoTestFiles();
	const previous = existsSync(OUT) ? read(OUT) : {};
	const times = shardTimes(files, inputs.map(read), previous);
	writeFileSync(OUT, `${JSON.stringify(times, null, "\t")}\n`);
	const unknown = files.filter((file) => times[file] === undefined);
	console.log(
		`${OUT}: ${Object.keys(times).length} files${unknown.length > 0 ? `; no time for ${unknown.join(", ")}` : ""}`,
	);
}

if (import.meta.main !== false) main();
