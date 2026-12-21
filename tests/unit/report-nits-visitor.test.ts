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

const full = buildFullReport(
	compareWith(gemUnit(side(20, 0), side(18, 0), 12.5, 0)),
	okVersion,
);

describe("first-visitor report nits", () => {
	test("[R-11] ranked gem-level row is named like its card, JSON and Markdown agree", () => {
		const entry = full.rankedDifferences[0];
		expect(entry?.name).toBe("Gem level: Frostbolt");
		expect(entry?.key).toBe("loop:gem-level: Frostbolt (corruption)");
		const md = renderMarkdown(full);
		expect(md).toContain("| loop | Gem level: Frostbolt | gem-level |");
		expect(md).not.toContain("| loop | gem-level: Frostbolt (corruption) |");
	});

	test("[R-11] narrow screens compact the report header, content untouched", () => {
		const html = renderHtml(full);
		expect(html).toMatch(
			/@media \(max-width:640px\)\{[\s\S]*\.who \.who-skill \.gi\{width:44px/,
		);
		expect(html).toContain(
			"This product isn&#39;t affiliated with or endorsed by Grinding Gear Games in any way.",
		);
	});

	test("[R-11] the Profiles block carries no extra hint line (the rows-profile sentence already says it)", () => {
		const stats = { CombinedDPS: 1, TotalEHP: 1 } as never;
		const pair = { guide: stats, user: stats };
		const withProfiles = {
			...compareWith(gemUnit(side(20, 0), side(18, 0), 12.5, 0)),
			profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
		} as CompareReport;
		const html = renderHtml(buildFullReport(withProfiles, okVersion));
		expect(html).not.toContain('class="profiles-hint"');
		expect(html).toContain('<h4 class="profiles-cap">Profiles</h4>');
	});
});
