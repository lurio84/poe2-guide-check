#!/usr/bin/env node
// Fails unless every test of the named files ran and passed, read from a vitest JSON report. vitest itself stays green
// when tests skip, and the packaging tests all skip when there is no runtime.
// Usage: node scripts/check-no-skips.mjs <report.json> <test file>...
import { readFileSync } from "node:fs";

/** What is wrong with the report, one line each; an empty list means every test of `files` passed. Pure. */
export function reportProblems(report, files) {
	if (files.length === 0) return ["no test file was named"];
	if (!Array.isArray(report?.testResults))
		return ["the report has no testResults"];
	const problems = [];
	if (report.success !== true)
		problems.push("the report is not marked as a success");
	for (const file of files) {
		const entries = report.testResults.filter((r) =>
			String(r.name).replaceAll("\\", "/").endsWith(`/${file}`),
		);
		if (entries.length === 0) {
			problems.push(`${file}: not in the report`);
			continue;
		}
		if (entries.some((r) => r.status !== "passed"))
			problems.push(`${file}: the file is not marked as passed`);
		const tests = entries.flatMap((r) => r.assertionResults ?? []);
		if (tests.length === 0) problems.push(`${file}: no test ran`);
		for (const t of tests)
			if (t.status !== "passed")
				problems.push(`${file}: ${t.status}: ${t.fullName}`);
	}
	return problems;
}

function main() {
	const [reportPath, ...files] = process.argv.slice(2);
	if (!reportPath)
		throw new Error("usage: check-no-skips.mjs <report.json> <test file>...");
	const report = JSON.parse(readFileSync(reportPath, "utf8"));
	const problems = reportProblems(report, files);
	if (problems.length > 0) throw new Error(problems.join("\n  "));
	console.log(
		`check-no-skips: every test passed, none skipped (${report.numPassedTests} tests; ${files.join(", ")})`,
	);
}

// `!== false`, not a plain truth test: a Node without import.meta.main must run the check, not exit 0 having done nothing.
if (import.meta.main !== false) {
	try {
		main();
	} catch (err) {
		console.error(`check-no-skips: FAIL\n  ${err.message}`);
		process.exitCode = 1;
	}
}
