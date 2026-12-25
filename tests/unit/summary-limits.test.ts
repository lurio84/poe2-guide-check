import { describe, expect, test } from "vitest";
import { LIMITS_NOTE, limitsBlock } from "../../src/mcp/limits-note.ts";
import type { SummarizableReport } from "../../src/mcp/summary.ts";
import { SUMMARY_BUDGET, summarize } from "../../src/mcp/summary.ts";
import { GGG_NOTICE, REPORT_LIMITS } from "../../src/report/render.ts";

const report: SummarizableReport = {
	basis: {
		config: "each build's own active set",
		preset: "none",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: {
		guide: { group: 1, gem: "Spark", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		user: { group: 1, gem: "Spark", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
	},
	dpsComparable: true,
	config: [],
	units: [],
	rows: [],
	unmappedRows: [],
};

describe("compare_builds summary limits (G5)", () => {
	test("the summary says where the limits are, and their block has every one of REPORT_LIMITS", () => {
		const text = summarize(report, "/tmp/poe2gc/x.json", {
			mdPath: "/tmp/poe2gc/x.md",
			notice: GGG_NOTICE,
			limitsNote: LIMITS_NOTE,
		});
		expect(text.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
		const parsed = JSON.parse(text) as Record<string, unknown>;
		expect(parsed.limitsNote).toBe(LIMITS_NOTE);
		expect(parsed).not.toHaveProperty("limits");
		expect(limitsBlock(REPORT_LIMITS).split("\n").slice(1)).toEqual(
			REPORT_LIMITS.map((l) => `- ${l}`),
		);
		expect(parsed.notice).toBe(GGG_NOTICE);
	});
});
