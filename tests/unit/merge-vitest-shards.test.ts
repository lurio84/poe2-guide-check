import { spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import config from "../../vitest.config.ts";

const SCRIPT = join(process.cwd(), "scripts", "merge-vitest-shards.mjs");
const { TEST_FILES } = (await import(pathToFileURL(SCRIPT).href)) as {
	TEST_FILES: string;
};

const A = "tests/engine/a.test.ts";
const B = "tests/unit/b.test.ts";
const PACKAGING = "tests/package-release.test.ts";

/** The report of a shard that ran these files, one passed test each, on a GitHub runner. */
const shard = (...files: string[]) => ({
	numTotalTests: files.length,
	numPassedTests: files.length,
	numFailedTests: 0,
	success: true,
	startTime: 5,
	testResults: files.map((file) => ({
		name: `D:/a/repo/repo/${file}`,
		status: "passed",
		assertionResults: [{ status: "passed", title: "t" }],
	})),
});

describe("merge-vitest-shards", () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "poe2gc-merge-"));
		for (const file of [A, B, PACKAGING]) {
			mkdirSync(join(dir, file, ".."), { recursive: true });
			writeFileSync(join(dir, file), "");
		}
		writeFileSync(join(dir, "tests/engine/_helper.ts"), "");
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	/** Merges the shards in a repository with the three files above. */
	function merge(shards: object[], ...args: string[]) {
		const inputs = shards.map((report, i) => {
			writeFileSync(join(dir, `shard-${i + 1}.json`), JSON.stringify(report));
			return `shard-${i + 1}.json`;
		});
		const r = spawnSync(
			process.execPath,
			[SCRIPT, "--out", "merged.json", ...args, ...inputs],
			{ cwd: dir, encoding: "utf8" },
		);
		return { status: r.status, stdout: r.stdout, stderr: r.stderr };
	}
	const exclude = ["--exclude", PACKAGING];

	test("every file in one shard: one report with all of them", () => {
		const r = merge([shard(A), shard(B, PACKAGING)], "--expect", "2");
		expect(r.stderr).toBe("");
		expect(r.status).toBe(0);
		expect(r.stdout).toContain("3 files, 3 passed, 0 failed");
		const merged = JSON.parse(readFileSync(join(dir, "merged.json"), "utf8"));
		expect(merged.success).toBe(true);
		expect(merged.numPassedTests).toBe(3);
		expect(merged.testResults).toHaveLength(3);
	});

	test("a file of the repository in no shard fails and is named", () => {
		const r = merge([shard(A), shard(PACKAGING)]);
		expect(r.status).toBe(1);
		expect(r.stderr).toContain(`${B}: ran in no shard`);
		expect(r.stderr).not.toContain(A);
	});

	test("a name that only ends alike does not stand for the missing file", () => {
		const r = merge([shard(A, PACKAGING, "tests/unit/other-b.test.ts")]);
		expect(r.status).toBe(1);
		expect(r.stderr).toContain(`${B}: ran in no shard`);
	});

	test("the packaging files may be missing only when they were excluded", () => {
		expect(merge([shard(A), shard(B)], ...exclude).status).toBe(0);
		const r = merge([shard(A), shard(B)]);
		expect(r.status).toBe(1);
		expect(r.stderr).toContain(`${PACKAGING}: ran in no shard`);
	});

	test("excluding one file does not excuse another", () => {
		const r = merge([shard(A)], ...exclude);
		expect(r.status).toBe(1);
		expect(r.stderr).toContain(`${B}: ran in no shard`);
	});

	test("an excluded file that does not exist fails", () => {
		const r = merge(
			[shard(A), shard(B, PACKAGING)],
			"--exclude",
			"tests/gone.test.ts",
		);
		expect(r.status).toBe(1);
		expect(r.stderr).toContain("tests/gone.test.ts: excluded, but");
	});

	test("a file in two shards fails", () => {
		const r = merge([shard(A, B), shard(B, PACKAGING)]);
		expect(r.status).toBe(1);
		expect(r.stderr).toContain(`${B}: ran in 2 shards`);
	});

	test("a failed test or a missing shard report still fails", () => {
		const failed = { ...shard(A), numFailedTests: 1, success: false };
		expect(merge([failed, shard(B, PACKAGING)]).status).toBe(1);
		const r = merge([shard(A, B, PACKAGING)], "--expect", "2");
		expect(r.status).toBe(1);
		expect(r.stderr).toContain("Expected 2 shard JSON file(s), found 1");
	});

	test("it looks for the test files where Vitest does", () => {
		expect(config.test?.include).toEqual([TEST_FILES]);
	});
});
