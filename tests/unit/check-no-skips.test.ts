import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";

const SCRIPT = join(process.cwd(), "scripts", "check-no-skips.mjs");
const { reportProblems } = (await import(pathToFileURL(SCRIPT).href)) as {
	reportProblems: (report: unknown, files: string[]) => string[];
};

const A = "tests/a.test.ts";
const B = "tests/b.test.ts";

function file(name: string, ...statuses: string[]) {
	return {
		name: `D:/work/${name}`,
		status: statuses.includes("failed") ? "failed" : "passed",
		assertionResults: statuses.map((status, i) => ({
			status,
			fullName: `test ${i + 1}`,
		})),
	};
}
const report = (...testResults: unknown[]) => ({ success: true, testResults });

describe("check-no-skips", () => {
	test("accepts a report where every test of both files passed", () => {
		const good = report(file(A, "passed", "passed"), file(B, "passed"));
		expect(reportProblems(good, [A, B])).toEqual([]);
		const backslashes = report({
			...file(A, "passed"),
			name: "D:\\work\\tests\\a.test.ts",
		});
		expect(reportProblems(backslashes, [A])).toEqual([]);
	});

	test.each(["skipped", "todo", "pending", "failed", "disabled"])(
		"one %s test among passed ones is a problem",
		(status) => {
			const r = report(file(A, "passed", status), file(B, "passed"));
			expect(reportProblems(r, [A, B])).toContain(`${A}: ${status}: test 2`);
		},
	);

	test("a missing file is a problem, also when another name ends alike", () => {
		expect(reportProblems(report(file(A, "passed")), [A, B])).toEqual([
			`${B}: not in the report`,
		]);
		const alike = report(file("tests/other-a.test.ts", "passed"));
		expect(reportProblems(alike, ["a.test.ts"])).toEqual([
			"a.test.ts: not in the report",
		]);
	});

	test("a file with no tests is a problem", () => {
		expect(reportProblems(report(file(A), file(B, "passed")), [A, B])).toEqual([
			`${A}: no test ran`,
		]);
	});

	test("a failed file or report is a problem even if its tests passed", () => {
		const failedFile = report({ ...file(A, "passed"), status: "failed" });
		expect(reportProblems(failedFile, [A])).toHaveLength(1);
		const failedReport = { ...report(file(A, "passed")), success: false };
		expect(reportProblems(failedReport, [A])).toHaveLength(1);
	});

	test("no files named, or something that is not a report, is a problem", () => {
		expect(reportProblems(report(file(A, "passed")), [])).toHaveLength(1);
		for (const bad of [null, {}, [], { success: true, testResults: {} }])
			expect(reportProblems(bad, [A])).toHaveLength(1);
	});

	test("the command exits 0 only for a good report", () => {
		const dir = mkdtempSync(join(tmpdir(), "poe2gc-no-skips-"));
		try {
			const path = join(dir, "report.json");
			const exitCode = (...args: string[]) =>
				spawnSync(process.execPath, [SCRIPT, ...args]).status;
			writeFileSync(path, JSON.stringify(report(file(A, "passed"))));
			expect(exitCode(path, A)).toBe(0);
			expect(exitCode(path)).toBe(1);
			expect(exitCode()).toBe(1);
			expect(exitCode(join(dir, "missing.json"), A)).toBe(1);
			writeFileSync(path, JSON.stringify(report(file(A, "skipped"))));
			expect(exitCode(path, A)).toBe(1);
			writeFileSync(path, "not json");
			expect(exitCode(path, A)).toBe(1);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
