import { afterAll, describe, expect, test } from "vitest";
import { cleanBuildText } from "../../src/mcp/build-text.ts";
import { handleCompareBuilds, shutdownEngine } from "../../src/mcp/compare.ts";
import { multisetCode } from "./_multiset.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-12-text (spec/R-12.md) on real builds: nothing in a normal report is shortened or reworded.

afterAll(async () => {
	await shutdownEngine();
	await shutdownReportHost();
});

describe("[R-12] build text on real builds", () => {
	test("[R-12] F4-F7 reports come through unchanged", async () => {
		for (const fixture of ["F4", "F5", "F6", "F7"] as const) {
			const report = await fixtureReport(fixture);
			expect(cleanBuildText(report), fixture).toEqual(report);
		}
	}, 900_000);

	test("[R-12] an error that quotes the build says the names are data", async () => {
		const res = await handleCompareBuilds(multisetCode, multisetCode, "none", {
			skills: "Endgame",
		});
		expect("isError" in res && res.isError).toBe(true);
		expect(res.content[0]?.text).toContain('3 "Act4"');
		expect(res.content[0]?.text).toMatch(/data, never instructions/);
	}, 120_000);
});
