import { afterAll, describe, expect, test } from "vitest";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17p (spec/R-17.md). Target test written by Claude. F4 under pinnacle-boss, data 2026-12-21 at pin fe64d19:
// mainSkill.guide TotalDPS 102,301.57, CombinedDPS 113,765.06 = the own-settings guide profile's CombinedDPS (so
// profile and main-skill line are read in the same build state). dpsStat CombinedDPS since R-17x: the guide poisons.

const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-17p: profiles use the ranking's DPS stat", () => {
	test("[R-17p] F4: profile DPS figures and the headline use dpsStat (CombinedDPS)", async () => {
		const report = await fixtureReport("F4", "pinnacle-boss");
		expect(report.dpsStat).toBe("CombinedDPS");
		const p = report.profiles;
		expect(p).toBeDefined();
		if (!p) return;
		const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
		expect(
			rel(p.guideConfig.guide.CombinedDPS, report.mainSkill.guide.CombinedDPS),
		).toBeLessThan(1e-6);
		expect(
			rel(p.guideConfig.user.CombinedDPS, report.mainSkill.user.CombinedDPS),
		).toBeLessThan(1e-6);
		const full = buildFullReport(report, version);
		const ratio = full.plainSummary?.dpsRatio;
		expect(ratio).toBeCloseTo(
			p.realistic.user.CombinedDPS / p.realistic.guide.CombinedDPS,
			3,
		);
		const md = renderMarkdown(full);
		expect(md).toContain("DPS is Path of Building's CombinedDPS");
		expect(md).not.toContain("DPS is Path of Building's TotalDPS");
		expect(md).not.toContain("Ranked rows use CombinedDPS");
	}, 600_000);
});
