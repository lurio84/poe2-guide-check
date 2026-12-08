import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { buildEntryDetail } from "../../src/report/top-detail.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function side(level: number, corruptLevel: number, quality = 20) {
	return {
		level,
		corruptLevel,
		effectiveLevel: Math.max(level + corruptLevel, 1),
		quality,
	};
}

function gemUnit(
	guide: ReturnType<typeof side>,
	user: ReturnType<typeof side>,
	dpsPct: number,
	ehpPct: number,
): ClassifiedUnit {
	return {
		kind: "gem-level",
		groupKey: "Frostbolt",
		groupOccurrence: 1,
		gemKey: "Frostbolt",
		name: "Frostbolt",
		occurrence: 1,
		causes: ["corruption"],
		guide,
		user,
		measuredBy: "loop",
		dpsPct,
		ehpPct,
	} as ClassifiedUnit;
}

function compareWith(unit: ClassifiedUnit): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Frostbolt",
				CombinedDPS: 1,
				FullDPS: 0,
				TotalDPS: 1,
			},
			user: {
				group: 1,
				gem: "Frostbolt",
				CombinedDPS: 1,
				FullDPS: 0,
				TotalDPS: 1,
			},
		},
		dpsComparable: true,
		config: [],
		units: [unit],
		rows: [],
		unmappedRows: [],
	};
}

function detailLines(
	guide: ReturnType<typeof side>,
	user: ReturnType<typeof side>,
) {
	const full = buildFullReport(
		compareWith(gemUnit(guide, user, -11.3, 0)),
		okVersion,
	);
	const entry = full.rankedDifferences[0];
	expect(entry).toBeDefined();
	return {
		full,
		detail: buildEntryDetail(entry as never, full.compare, full.compare.units),
	};
}

describe("gem-level detail shows the effective level", () => {
	test("[R-11] positive corruption: effective level first, base and corruption in brackets", () => {
		const { detail } = detailLines(side(20, 0), side(20, 1));
		expect(detail.guide).toEqual(["Frostbolt level 20, quality 20"]);
		expect(detail.user).toEqual([
			"Frostbolt level 21 (20 +1 corruption), quality 20",
		]);
	});

	test("[R-11] negative corruption: level 19 (20 -1 corruption)", () => {
		const { detail } = detailLines(side(20, -1), side(20, 0));
		expect(detail.guide).toEqual([
			"Frostbolt level 19 (20 -1 corruption), quality 20",
		]);
	});

	test("[R-11] no corruption: text unchanged", () => {
		const { detail } = detailLines(side(20, 0), side(18, 0));
		expect(detail.user).toEqual(["Frostbolt level 18, quality 20"]);
	});
});

describe("keep-yours entries say what adopting the guide's version costs", () => {
	test("[R-11-verdict] the keep-yours row carries the note, in the HTML data only", () => {
		const { full } = detailLines(side(20, 0), side(20, 1));
		expect((full.keepYours ?? []).map((r) => r.key)).toHaveLength(1);
		const html = renderHtml(full);
		expect(html).toContain("Keep yours. With the guide's version instead");
		expect(html).toContain("instead: DPS");
		expect(html).toContain("-11.3 %");
		expect(renderMarkdown(full)).not.toContain(
			"Keep yours. With the guide's version instead",
		);
	});

	test("[R-11-verdict] mixed signs: positive DPS and negative EHP are shown as is", () => {
		const full = buildFullReport(
			compareWith(gemUnit(side(20, 0), side(20, 1), 1.0, -40.0)),
			okVersion,
		);
		expect((full.keepYours ?? []).length).toBe(1);
		const html = renderHtml(full);
		expect(html).toMatch(/instead: DPS \+1\.0 %, EHP -40\.0 %/);
		expect(html).not.toContain("would cost you");
	});

	test("[R-11-verdict] an adopt entry has no keep-yours note", () => {
		const full = buildFullReport(
			compareWith(gemUnit(side(21, 0), side(20, 0), 8.0, 0)),
			okVersion,
		);
		expect(full.topDifferences).toHaveLength(1);
		expect(renderHtml(full)).not.toContain("instead: DPS");
	});
});
