import { afterAll, describe, expect, test } from "vitest";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17l (spec/R-17.md). Target test written by Claude: `test.fails` until the integrator removes it.
// F1 facts: probes 2026-12-08 (guide saved main group = Sorcery Ward; guide also runs Frostbolt,
// the user's main skill). The exact gem strings are read from the report, not assumed.

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};
type Main = {
	gem: string;
	group: number;
	switchedFrom?: { gem: string; group: number };
};

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-17l: guide main skill alignment", () => {
	test("[R-17] F1: guide computed with the user's main skill, comparable", async () => {
		const report = await fixtureReport("F1");
		const m = report.mainSkill as unknown as { guide: Main; user: Main };
		expect(m.guide.gem).toBe(m.user.gem);
		// assumed: PoB names the saved guide skill "Sorcery Ward" (probe read mainSocketGroup=1)
		expect(m.guide.switchedFrom?.gem).toBe("Sorcery Ward");
		expect(m.guide.switchedFrom?.group).not.toBe(m.guide.group);
		expect(report.dpsComparable).toBe(true);
		const md = renderMarkdown(buildFullReport(report, version));
		expect(md).toContain(
			`Guide main skill: ${m.user.gem} (the skill your build uses; the guide's PoB is saved with Sorcery Ward).`,
		);
		expect(md).not.toContain("this may not be the same build");
	});

	test("[R-17] F2/F3: a switch only ever makes the gems equal; a mismatch warns", async () => {
		for (const id of ["F2", "F3"] as const) {
			const report = await fixtureReport(id);
			const m = report.mainSkill as unknown as { guide: Main; user: Main };
			const md = renderMarkdown(buildFullReport(report, version));
			if (m.guide.switchedFrom) expect(m.guide.gem, id).toBe(m.user.gem);
			expect(report.dpsComparable, id).toBe(
				m.guide.gem !== "" && m.guide.gem === m.user.gem,
			);
			expect(md.includes("this may not be the same build"), id).toBe(
				!report.dpsComparable,
			);
		}
	});
});
