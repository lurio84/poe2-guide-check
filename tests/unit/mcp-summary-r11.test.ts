import { describe, expect, test } from "vitest";
import { type SummarizableReport, summarize } from "../../src/mcp/summary.ts";
import { GGG_NOTICE } from "../../src/report/render.ts";

const sampleReport: SummarizableReport = {
	basis: {
		config: "each build's own active set",
		preset: "none",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: {
		guide: {
			group: 1,
			gem: "Frostbolt",
			CombinedDPS: 10000,
			FullDPS: 0,
			TotalDPS: 10000,
		},
		user: {
			group: 1,
			gem: "Frostbolt",
			CombinedDPS: 8000,
			FullDPS: 0,
			TotalDPS: 8000,
		},
	},
	dpsComparable: true,
	config: [],
	units: [],
	rows: [
		{
			key: "node:1",
			category: "Tree",
			name: "Notable A",
			dps: 500,
			dpsPercent: 5,
			ehp: 100,
			ehpPercent: 1,
			perPoint: 500,
			ehpPerPoint: 100,
			zero: false,
		},
	],
	unmappedRows: [],
};

describe("MCP summary R-11b fields", () => {
	test("[R-11] summarize includes versionWarnings only when non-empty", () => {
		const warnings = ["Passive tree version differs: guide 0_4, yours 0_3"];
		const withWarnings = JSON.parse(
			summarize(sampleReport, "/tmp/poe2gc/abc.json", {
				mdPath: "/tmp/poe2gc/abc.md",
				notice: GGG_NOTICE,
				versionWarnings: warnings,
			}),
		) as Record<string, unknown>;

		expect(withWarnings.mdPath).toBe("/tmp/poe2gc/abc.md");
		expect(withWarnings.notice).toBe(GGG_NOTICE);
		expect(withWarnings.versionWarnings).toEqual(warnings);

		const withEmptyWarnings = JSON.parse(
			summarize(sampleReport, "/tmp/poe2gc/abc.json", {
				mdPath: "/tmp/poe2gc/abc.md",
				notice: GGG_NOTICE,
				versionWarnings: [],
			}),
		) as Record<string, unknown>;

		expect(withEmptyWarnings.mdPath).toBe("/tmp/poe2gc/abc.md");
		expect(withEmptyWarnings.notice).toBe(GGG_NOTICE);
		expect("versionWarnings" in withEmptyWarnings).toBe(false);

		const withoutWarnings = JSON.parse(
			summarize(sampleReport, "/tmp/poe2gc/abc.json", {
				mdPath: "/tmp/poe2gc/abc.md",
				notice: GGG_NOTICE,
			}),
		) as Record<string, unknown>;

		expect("versionWarnings" in withoutWarnings).toBe(false);
	});
});
