import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { ART_CSS } from "../../src/report/html-art-style.ts";
import { HTML_CSS } from "../../src/report/html-style.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const pair = {
	guide: { CombinedDPS: 100, TotalEHP: 1000 },
	user: { CombinedDPS: 250, TotalEHP: 1500 },
};

function makeFullReport() {
	const rows: Row[] = [
		{
			category: "Item",
			name: "Mageblood",
			dps: 5,
			dpsPercent: 5,
			ehp: 0,
			ehpPercent: 0,
			perPoint: null,
			ehpPerPoint: null,
			zero: false,
			key: "item:Belt",
		},
	];
	const compare = {
		basis: {
			config: "each build's own active set",
			preset: "mapping",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 100,
				FullDPS: 0,
				TotalDPS: 100,
			},
			user: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 250,
				FullDPS: 0,
				TotalDPS: 250,
			},
		},
		dpsComparable: true,
		config: [
			{
				key: "conditionEnemyArmourBroken",
				label: "Enemy Armour is Broken",
				guide: true,
				user: false,
				setBy: "guide",
				same: false,
			},
		],
		profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
		units: [],
		rows,
		unmappedRows: [],
	} as unknown as CompareReport;
	return buildFullReport(compare, version);
}

describe("HTML report cosmetic nits", () => {
	test("[R-11] top-difference item and gem plates prevent mid-word breaks", () => {
		expect(ART_CSS).toMatch(
			/\.iside>\.side-v\{[^}]*font-size:clamp\([^)]*\)[^}]*overflow-wrap:normal;word-break:normal;hyphens:none/,
		);
		expect(ART_CSS).toMatch(
			/\.gside>\.side-v\{[^}]*overflow-wrap:normal;word-break:normal;hyphens:none/,
		);
	});

	test("[R-11] config table keeps raw keys unbroken inside scrollable wrapper", () => {
		expect(HTML_CSS).toContain(
			".tbl-config td:nth-child(2) code{white-space:nowrap;word-break:normal}",
		);
		const html = renderHtml(makeFullReport());
		expect(html).toContain('<table class="tbl tbl-config">');
	});
});
