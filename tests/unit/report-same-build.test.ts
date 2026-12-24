import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-same (spec/R-11.md): the same code pasted twice gave a report full of zeros that never said so.

const VERSION: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const NOTICE =
	"The two builds are the same, so there is nothing to change. If you expected differences, check that you didn't paste the same code twice.";

const skill = (dps: number) => ({
	group: 1,
	gem: "Spark",
	CombinedDPS: dps,
	FullDPS: 0,
	TotalDPS: dps,
	AverageDamage: dps,
});

const compare = (over: Record<string, unknown> = {}) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "none",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill(5), user: skill(5) },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...over,
	}) as unknown as CompareReport;

const outputs = (c: CompareReport) => {
	const full = buildFullReport(c, VERSION);
	return {
		md: renderMarkdown(full),
		html: renderHtml(full, NO_ART),
		json: reportJson(c, full) as { warnings?: string[] },
		mcp: JSON.parse(summarize(c, "r.json")) as { sameBuild?: string },
	};
};

describe("R-11-same: both codes hold the same build", () => {
	test("[R-11] every output says it", () => {
		const { md, html, json, mcp } = outputs(compare());
		expect(md).toContain(`> ⚠ ${NOTICE}`);
		expect(html).toContain("Same build</span>");
		expect(html).toContain(NOTICE.replace("'", "&#39;"));
		expect(json.warnings).toEqual([NOTICE]);
		expect(mcp.sameBuild).toBe(NOTICE);
	});

	test("[R-11] not when something differs, or when both measure differently without a listed difference", () => {
		const pair = (guide: number, user: number) => ({
			guide: { CombinedDPS: 5, TotalEHP: guide },
			user: { CombinedDPS: 5, TotalEHP: user },
		});
		for (const over of [
			{ mainSkill: { guide: skill(6), user: skill(5) } },
			{
				config: [
					{
						key: "conditionLowLife",
						label: "Low Life?",
						guide: true,
						user: null,
						same: false,
						setBy: "guide",
					},
				],
			},
			{
				profiles: {
					guideConfig: pair(9, 9),
					realistic: pair(9, 8),
					pobDefault: pair(9, 9),
				},
			},
		]) {
			const { md, json, mcp } = outputs(compare(over));
			expect(md).not.toContain("The two builds are the same");
			expect(json.warnings).toBeUndefined();
			expect(mcp.sameBuild).toBeUndefined();
		}
	});
});
