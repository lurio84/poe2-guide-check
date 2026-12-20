import { describe, expect, test } from "vitest";
import type { CompareReport, MainSkill } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	REPORT_LIMITS,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const EXPECTED_LIMIT =
	"Damage is measured for the main skill only, as Path of Building's sidebar shows it; other skills, including triggered and item-granted ones, are not counted, so a change that only affects them reads +0.0 %.";

const skill = (overrides: Partial<MainSkill> = {}): MainSkill => ({
	group: 1,
	gem: "Ice Shot",
	CombinedDPS: 1000,
	FullDPS: 0,
	TotalDPS: 1000,
	...overrides,
});

function makeCompare(overrides: Partial<CompareReport> = {}): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill(), user: skill() },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...overrides,
	} as CompareReport;
}

describe("[R-11-dps-side] per-side DPS not measured and main-skill Limits line", () => {
	test("[R-11] guide side with dpsNotMeasured and unmodeledMinion prints note while user side keeps stat", () => {
		const compare = makeCompare({
			dpsStat: "TotalDPS",
			dpsComparable: false,
			mainSkill: {
				guide: skill({
					gem: "Summon Demon Magus",
					CombinedDPS: 0,
					TotalDPS: 0,
					dpsNotMeasured: true,
					unmodeledMinion: true,
				}),
				user: skill({ gem: "Ice Shot", TotalDPS: 12345 }),
			},
		});
		const full = buildFullReport(compare, okVersion);
		const md = renderMarkdown(full);
		const html = renderHtml(full, NO_ART);

		expect(md).toContain(
			"- **Guide main skill:** Summon Demon Magus (group 1, DPS not measured: Path of Building does not model this minion's damage)",
		);
		expect(md).toContain(
			"- **User main skill:** Ice Shot (group 1, TotalDPS: 12,345)",
		);
		expect(html).toContain(
			"DPS not measured: Path of Building does not model this minion&#39;s damage",
		);
		expect(full.compare.mainSkill.guide.dpsNotMeasured).toBe(true);
		expect(full.compare.mainSkill.guide.unmodeledMinion).toBe(true);
		expect(full.compare.mainSkill.user.dpsNotMeasured).toBeUndefined();
	});

	test("[R-11] user side mirror case with dpsNotMeasured and no minion omits minion note", () => {
		const compare = makeCompare({
			dpsStat: "CombinedDPS",
			mainSkill: {
				guide: skill({ gem: "Ice Shot", CombinedDPS: 4000 }),
				user: skill({
					gem: "Tempest Bell",
					CombinedDPS: 0,
					TotalDPS: 0,
					dpsNotMeasured: true,
				}),
			},
		});
		const full = buildFullReport(compare, okVersion);
		const md = renderMarkdown(full);

		expect(md).toContain(
			"- **Guide main skill:** Ice Shot (group 1, CombinedDPS: 4,000)",
		);
		expect(md).toContain(
			"- **User main skill:** Tempest Bell (group 1, DPS not measured)",
		);
		expect(md).not.toContain(
			"Path of Building does not model this minion's damage",
		);
	});

	test("[R-11] REPORT_LIMITS, Markdown, HTML and JSON include the main-skill-only Limits line", () => {
		expect(REPORT_LIMITS).toContain(EXPECTED_LIMIT);
		const full = buildFullReport(makeCompare(), okVersion);
		const md = renderMarkdown(full);
		const html = renderHtml(full, NO_ART);

		expect(md).toContain(`- ${EXPECTED_LIMIT}`);
		expect(html).toContain(EXPECTED_LIMIT.replace(/'/g, "&#39;"));
		expect(full.limits).toContain(EXPECTED_LIMIT);
	});
});
