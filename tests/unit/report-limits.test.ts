import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const badVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_3", same: false },
	target: { guide: "0_4", user: "0_3", same: false },
	ok: false,
	warnings: ["Passive tree version differs: guide 0_4, yours 0_3"],
};

const emptyCompare = {
	basis: {
		config: "each build's own active set",
		preset: "pinnacle-boss",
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
} as unknown as CompareReport;

describe("report limits block (G5)", () => {
	test("markdown lists all four limit items before the GGG notice", () => {
		const md = renderMarkdown(buildFullReport(emptyCompare, okVersion));
		const start = md.indexOf("## Limits");
		expect(start).toBeGreaterThanOrEqual(0);
		const block = md.slice(start);
		expect(block).toMatch(/leech/i);
		expect(block).toMatch(/regeneration/i);
		expect(block).toMatch(/movement speed/i);
		expect(block).toMatch(/does not model, or evaluates as 0/);
		expect(md.indexOf(GGG_NOTICE)).toBeGreaterThan(start);
	});

	test("json carries the same items as the markdown block", () => {
		const full = buildFullReport(emptyCompare, okVersion);
		const json = JSON.parse(JSON.stringify(full));
		expect(json.limits).toHaveLength(4);
		const md = renderMarkdown(full);
		for (const item of json.limits as string[]) {
			expect(md).toContain(`- ${item}`);
		}
	});

	test("block appears with zero differences; notice and tree warning remain", () => {
		const md = renderMarkdown(buildFullReport(emptyCompare, badVersion));
		expect(md).toContain("## Limits");
		expect(md).toContain(
			"> ⚠ Passive tree version differs: guide 0_4, yours 0_3",
		);
		expect(md.trimEnd().endsWith(GGG_NOTICE)).toBe(true);
	});
});
