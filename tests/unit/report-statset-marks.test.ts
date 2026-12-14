import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const pair = {
	guide: { CombinedDPS: 1000, TotalEHP: 1000 },
	user: { CombinedDPS: 170, TotalEHP: 690 },
};

function compare(topWarning: boolean | null): CompareReport {
	const skill = (dps: number) => ({
		group: 1,
		gem: "Falling Thunder",
		CombinedDPS: dps,
		FullDPS: 0,
		TotalDPS: dps,
	});
	return {
		basis: {
			config: "each build's own active set",
			preset: "mapping",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill(1000), user: skill(170) },
		dpsComparable: true,
		config: [],
		profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
		units: [],
		rows: [],
		unmappedRows: [],
		...(topWarning === null
			? {}
			: {
					statSetReview: {
						key: "statSet:Falling Thunder",
						status: "review",
						gem: "Falling Thunder",
						guide: { saved: 2, effective: 2, label: "Projectile" },
						user: { saved: null, effective: 1, label: "Melee" },
						dpsStat: "TotalDPS",
						dps: 13230,
						dpsPercent: 1323,
						topWarning,
					},
				}),
	} as unknown as CompareReport;
}

const NOTE =
	'DPS columns: different stat sets of Falling Thunder (guide "Projectile", yours "Melee"), not comparable.';
const MARK = "(different stat set)";

describe("[R-31] rule 9: DPS marked when stat sets differ", () => {
	test("[R-31] topWarning: Markdown has the profiles note and both main-skill suffixes", () => {
		const md = renderMarkdown(buildFullReport(compare(true), version));
		expect(md).toContain(NOTE);
		expect(md).toMatch(
			/\*\*Guide main skill:\*\* .*TotalDPS: 1,000.*\(different stat set\)\n/,
		);
		expect(md).toMatch(
			/\*\*User main skill:\*\* .*TotalDPS: 170.*\(different stat set\)\n/,
		);
		expect(md.split(MARK).length - 1).toBe(2);
		expect(md).toContain("| Realistic | 1,000");
	});

	test("[R-31] topWarning: HTML carries the same marks", () => {
		const html = renderHtml(buildFullReport(compare(true), version));
		expect(html).toContain(NOTE.replace(/"/g, "&quot;"));
		expect(html.split(MARK).length - 1).toBe(2);
	});

	test("[R-31] no topWarning or no review: no marks anywhere", () => {
		for (const t of [false, null] as const) {
			const full = buildFullReport(compare(t), version);
			for (const out of [renderMarkdown(full), renderHtml(full)]) {
				expect(out).not.toContain(MARK);
				expect(out).not.toContain("DPS columns:");
			}
		}
	});

	test("[R-31] JSON report is the same shape with and without the marks", () => {
		const json = JSON.stringify(buildFullReport(compare(true), version));
		expect(json).not.toContain(MARK);
		expect(json).not.toContain("DPS columns:");
	});
});

describe("[R-31] app page limits line", () => {
	test("[R-31] page states the limits once, next to the Compare button", () => {
		const html = readFileSync("browser/page/index.html", "utf8");
		const line =
			"Desktop browser · about 1 minute · about 1.5 GB of memory · Path of Exile 2 1.0 and Early Access (0.5) builds";
		expect(html.split(line).length - 1).toBe(1);
		expect(html.split('class="ea-note"').length - 1).toBe(1);
	});
});
