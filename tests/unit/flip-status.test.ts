import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

type StatusMap = Record<string, { passes: boolean }>;
type TestResultsReport = {
	testResults: Array<{
		name?: string;
		assertionResults: Array<{
			fullName: string;
			title: string;
			status: string;
		}>;
	}>;
};
type FlipStatusMod = {
	parseEnginePaths: (yml?: string) => string[];
	collectFailsTitles: (testsDir?: string) => Set<string>;
	isEngineTestPath: (
		filePath: string | undefined,
		enginePaths: string[],
	) => boolean;
	collectNonEngineTests: (
		testsDir?: string,
		enginePaths?: string[],
	) => string[];
	mergeTestResults: (
		ciResults: TestResultsReport,
		localResults: TestResultsReport,
		enginePaths: string[],
	) => TestResultsReport;
	computeStatus: (
		results: TestResultsReport,
		ids: string[],
		failsTitles?: Set<string>,
		opts?: {
			previousStatus?: StatusMap;
			onKeep?: (id: string, passes: boolean, reason: string) => void;
		},
	) => StatusMap;
	computeStatusFromFile: (
		resultsPath: string,
		opts?: {
			ids?: string[];
			testsDir?: string;
			failsTitles?: Set<string>;
			previousStatus?: StatusMap;
			onKeep?: (id: string, passes: boolean, reason: string) => void;
		},
	) => StatusMap;
};

let root: string;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "flip-status-test-"));
	mkdirSync(join(root, "tests"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

async function loadFlipStatus(): Promise<FlipStatusMod> {
	const url = pathToFileURL(
		join(process.cwd(), "scripts/flip-status.mjs"),
	).href;
	return (await import(url)) as FlipStatusMod;
}

describe("flip-status parsing", () => {
	test("computes requirement statuses from a vitest JSON file", async () => {
		const { computeStatusFromFile } = await loadFlipStatus();
		writeFileSync(
			join(root, "tests", "sample.test.ts"),
			`${"test"}.${"fails"}("[R-93] expected failure", () => {});\n`,
		);
		const reportPath = join(root, "vitest-results.json");
		writeFileSync(
			reportPath,
			JSON.stringify({
				testResults: [
					{
						assertionResults: [
							{
								fullName: "suite [R-91] passes",
								title: "[R-91] passes",
								status: "passed",
							},
							{
								fullName: "suite [R-92] one passes",
								title: "[R-92] one passes",
								status: "passed",
							},
							{
								fullName: "suite [R-92] one skipped",
								title: "[R-92] one skipped",
								status: "pending",
							},
							{
								fullName: "suite [R-96] passes",
								title: "[R-96] passes",
								status: "passed",
							},
							{
								fullName: "suite [R-96] [weekly] sweep",
								title: "[R-96] [weekly] sweep",
								status: "pending",
							},
							{
								fullName: "suite [R-97] [weekly] sweep",
								title: "[R-97] [weekly] sweep",
								status: "failed",
							},
							{
								fullName: "suite [R-93] expected failure",
								title: "[R-93] expected failure",
								status: "passed",
							},
							{
								fullName: "suite [R-94] todo test",
								title: "[R-94] todo test",
								status: "todo",
							},
							{
								fullName: "suite [R-06] restores 100x cleanly",
								title: "[R-06] restores 100x cleanly",
								status: "passed",
							},
						],
					},
				],
			}),
		);

		const status = computeStatusFromFile(reportPath, {
			ids: ["R-91", "R-92", "R-93", "R-94", "R-95", "R-96", "R-97", "R-06"],
			testsDir: join(root, "tests"),
		});

		expect(status).toEqual({
			"R-91": { passes: true },
			"R-92": { passes: false },
			"R-93": { passes: false },
			"R-94": { passes: false },
			"R-95": { passes: false },
			"R-96": { passes: true },
			"R-97": { passes: false },
			"R-06": { passes: true },
		});
	});

	test("keeps R-06 failing when report only has 10x cycles", async () => {
		const { computeStatusFromFile } = await loadFlipStatus();
		const reportPath = join(root, "vitest-results.json");
		writeFileSync(
			reportPath,
			JSON.stringify({
				testResults: [
					{
						assertionResults: [
							{
								fullName: "suite [R-06] restores 10x cleanly",
								title: "[R-06] restores 10x cleanly",
								status: "passed",
							},
						],
					},
				],
			}),
		);

		const status = computeStatusFromFile(reportPath, {
			ids: ["R-06"],
			testsDir: join(root, "tests"),
		});

		expect(status).toEqual({ "R-06": { passes: false } });
	});

	test("merges fresh local non-engine results over stale CI artifact unit results", async () => {
		const {
			collectFailsTitles,
			collectNonEngineTests,
			computeStatus,
			mergeTestResults,
		} = await loadFlipStatus();
		mkdirSync(join(root, "tests", "engine"), { recursive: true });
		mkdirSync(join(root, "tests", "unit"), { recursive: true });
		writeFileSync(
			join(root, "tests", "engine", "host.test.ts"),
			'test("[R-01] engine passes", () => {});\n',
		);
		writeFileSync(
			join(root, "tests", "unit", "new-check.test.ts"),
			`${"test"}.${"fails"}("[R-18] new local unit test", () => {});\n`,
		);

		const enginePaths = ["lua/**", "src/**", "tests/engine/**"];
		const nonEngine = collectNonEngineTests(join(root, "tests"), enginePaths);
		expect(nonEngine).toHaveLength(1);
		expect(nonEngine[0]).toMatch(/tests\/unit\/new-check\.test\.ts$/);

		const ciArtifact: TestResultsReport = {
			testResults: [
				{
					name: "D:/a/repo/tests/engine/host.test.ts",
					assertionResults: [
						{
							fullName: "[R-01] engine passes",
							title: "[R-01] engine passes",
							status: "passed",
						},
					],
				},
				{
					name: "D:/a/repo/tests/unit/old-check.test.ts",
					assertionResults: [
						{
							fullName: "[R-18] stale unit pass",
							title: "[R-18] stale unit pass",
							status: "passed",
						},
					],
				},
			],
		};
		const localUnit: TestResultsReport = {
			testResults: [
				{
					name: "C:/work/tests/unit/new-check.test.ts",
					assertionResults: [
						{
							fullName: "[R-18] new local unit test",
							title: "[R-18] new local unit test",
							status: "passed",
						},
					],
				},
			],
		};

		const merged = mergeTestResults(ciArtifact, localUnit, enginePaths);
		const status = computeStatus(
			merged,
			["R-01", "R-18"],
			collectFailsTitles(join(root, "tests")),
		);

		expect(status).toEqual({
			"R-01": { passes: true },
			"R-18": { passes: false },
		});
	});

	test("artifact path keeps R-06 and all-skipped requirements from regressing, without masking failures", async () => {
		const { computeStatus } = await loadFlipStatus();
		const kept: Array<{ id: string; passes: boolean; reason: string }> = [];
		const onKeep = (id: string, passes: boolean, reason: string) =>
			kept.push({ id, passes, reason });

		const reducedAndSkipped: TestResultsReport = {
			testResults: [
				{
					assertionResults: [
						{
							fullName: "restore [R-06] F1: 10x mutate/calc/restore",
							title: "[R-06] F1: 10x mutate/calc/restore",
							status: "passed",
						},
						{
							fullName: "suite [R-91] skipped in ci",
							title: "[R-91] skipped in ci",
							status: "pending",
						},
						{
							fullName: "suite [R-92] one passed",
							title: "[R-92] one passed",
							status: "passed",
						},
						{
							fullName: "suite [R-92] one skipped",
							title: "[R-92] one skipped",
							status: "pending",
						},
					],
				},
			],
		};

		const preserved = computeStatus(
			reducedAndSkipped,
			["R-06", "R-91", "R-92"],
			new Set(),
			{
				previousStatus: {
					"R-06": { passes: true },
					"R-91": { passes: true },
					"R-92": { passes: true },
				},
				onKeep,
			},
		);

		expect(preserved).toEqual({
			"R-06": { passes: true },
			"R-91": { passes: true },
			"R-92": { passes: false },
		});
		expect(kept.map((k) => k.id)).toEqual(["R-06", "R-91"]);

		// 10x in CI must still NOT flip R-06 from false to true.
		const stillFalse = computeStatus(reducedAndSkipped, ["R-06"], new Set(), {
			previousStatus: { "R-06": { passes: false } },
		});
		expect(stillFalse).toEqual({ "R-06": { passes: false } });

		// A failing R-06 test at 10x MUST regress R-06 to false.
		const failedR06: TestResultsReport = {
			testResults: [
				{
					assertionResults: [
						{
							fullName: "restore [R-06] F1: 10x mutate/calc/restore",
							title: "[R-06] F1: 10x mutate/calc/restore",
							status: "failed",
						},
					],
				},
			],
		};
		const regressed = computeStatus(failedR06, ["R-06"], new Set(), {
			previousStatus: { "R-06": { passes: true } },
		});
		expect(regressed).toEqual({ "R-06": { passes: false } });
	});
});

describe("flip-status engine paths", () => {
	test("engine.yml without a paths list yields no path filter (HEAD is the newest engine commit)", async () => {
		const { parseEnginePaths } = await loadFlipStatus();
		expect(
			parseEnginePaths("on:\n  push:\n    branches: [main]\n  schedule: []\n"),
		).toEqual([]);
	});

	test("a paths list, if it comes back, is still parsed", async () => {
		const { parseEnginePaths } = await loadFlipStatus();
		expect(
			parseEnginePaths(
				'on:\n  push:\n    paths:\n      - "src/**"\n      - "pins.json"\n',
			),
		).toEqual(["src/**", "pins.json"]);
		expect(() =>
			parseEnginePaths("on:\n  push:\n    paths:\n      - src/**\n"),
		).toThrow(/unquoted/);
	});
});

describe("flip-status with no engine path filter", () => {
	test("every test file counts as CI-covered", async () => {
		const { isEngineTestPath, collectNonEngineTests } = await loadFlipStatus();
		expect(isEngineTestPath("tests/unit/x.test.ts", [])).toBe(true);
		expect(isEngineTestPath(undefined, [])).toBe(false);
		mkdirSync(join(root, "tests", "unit"));
		writeFileSync(join(root, "tests", "unit", "a.test.ts"), "");
		expect(collectNonEngineTests(join(root, "tests"), [])).toEqual([]);
	});
});
