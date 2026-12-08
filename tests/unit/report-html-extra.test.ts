import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { embedJson, renderHtml, storageKey } from "../../src/report/html.ts";
import { HTML_JS } from "../../src/report/html-script.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function compare(userGem: string, guideDps = 120000): CompareReport {
	const skill = (gem: string, dps: number) => ({
		group: 1,
		gem,
		CombinedDPS: dps,
		FullDPS: 0,
		TotalDPS: dps,
	});
	return {
		basis: {
			config: "each build's own active set",
			preset: "none",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill("Spark", guideDps), user: skill(userGem, 1000) },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
	} as unknown as CompareReport;
}

describe("R-11-html extras", () => {
	test("[R-11-html] checklist storage key derives from guide and user identity", () => {
		const a = storageKey(buildFullReport(compare("Spark"), version));
		const b = storageKey(buildFullReport(compare("Comet"), version));
		const c = storageKey(buildFullReport(compare("Spark", 99), version));
		expect(a).toMatch(/^poe2gc:checklist:/);
		expect(new Set([a, b, c]).size).toBe(3);
		const html = renderHtml(buildFullReport(compare("Spark"), version));
		expect(html).toContain(JSON.stringify(a));
	});

	test("[R-11-html] embedded JSON has no raw '<'", () => {
		const out = embedJson({ name: "</script><b>" });
		expect(out).not.toContain("<");
		expect(JSON.parse(out)).toEqual({ name: "</script><b>" });
	});

	test("[R-11-html] Config, Spirit, Tree, Checklist and Limits folds start collapsed; empty report renders", () => {
		const html = renderHtml(buildFullReport(compare("Spark"), version));
		const folds = [
			...html.matchAll(
				/<details class="fold"( open)?>[\s\S]*?fold-title">([^<]+)</g,
			),
		].map((m) => [m[2], Boolean(m[1])]);
		for (const [name, open] of folds)
			if (
				["Config", "Spirit", "Tree", "Checklist", "Limits"].includes(
					name as string,
				)
			)
				expect(open, name as string).toBe(false);
		expect(folds.map((f) => f[0])).toContain("Limits");
		expect(html).toContain("No nonzero differences.");
	});

	test("[R-11-html] page script cannot close its own script tag and loads nothing", () => {
		expect(HTML_JS.toLowerCase()).not.toContain("<script");
		expect(HTML_JS.toLowerCase()).not.toContain("</script");
		expect(HTML_JS).not.toMatch(
			/fetch\(|XMLHttpRequest|import\(|new Image|eval\(/,
		);
	});
});
