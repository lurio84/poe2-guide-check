import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-zero (spec/R-11.md): a difference without an effect or without a number never disappears silently.

const VERSION: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const compare = (over: Record<string, unknown> = {}) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "none",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
			user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...over,
	}) as unknown as CompareReport;

const toggled = (name: string) =>
	({
		kind: "support",
		op: "toggle",
		name,
		occurrence: 1,
		groupKey: "XPlayer",
		guide: { name, level: 1, quality: 0, corruptLevel: 0, enabled: false },
		user: { name, level: 1, quality: 0, corruptLevel: 0, enabled: true },
		measuredBy: "none",
		reason: "group-merged",
	}) as unknown as ClassifiedUnit;

const out = (c: CompareReport) => {
	const full = buildFullReport(c, VERSION);
	return { full, md: renderMarkdown(full), html: renderHtml(full, NO_ART) };
};

describe("R-11-zero: nothing ranked", () => {
	test('[R-11] unmeasured differences are announced where the ranking would be, not hidden behind "No nonzero differences"', () => {
		const { md, html } = out(
			compare({ units: [toggled("Rage"), toggled("Heft")] }),
		);
		const line =
			"Nothing that differs has a measured effect on your main skill's DPS or EHP. The Checklist below lists the 2 differences and says what was not measured.";
		expect(md.split(line)).toHaveLength(3); // Top differences and Ranked differences
		expect(md).not.toContain("No nonzero differences");
		expect(html).toContain(line.replace("'", "&#39;"));
	});

	test("[R-11] one difference, an average-hit build and a build without DPS read right", () => {
		const units = [toggled("Rage")];
		expect(out(compare({ units })).md).toContain(
			"lists the one difference and",
		);
		expect(out(compare({ units, dpsStat: "AverageDamage" })).md).toContain(
			"your main skill's average hit or EHP.",
		);
		expect(out(compare({ units, dpsStat: "none" })).md).toContain(
			"your main skill's EHP.",
		);
	});

	test('[R-11] without any difference the line stays "No nonzero differences."', () => {
		const { md, html } = out(compare());
		expect(md).toContain("No nonzero differences.");
		expect(html).toContain("No nonzero differences.");
	});
});
