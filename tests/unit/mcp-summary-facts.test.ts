import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import {
	headlinesOf,
	reportFactsOf,
	SUMMARY_BUDGET,
	summarize,
} from "../../src/mcp/summary.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-12-facts (spec/R-12.md): what the report's page says and the MCP summary left out.

const VERSION: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};
const passives = (n: number) =>
	Array.from({ length: n }, (_, i) => ({ id: i, name: `Notable ${i}` }));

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
		units: [
			{
				kind: "skill-group",
				op: "remove",
				key: "ChargeRegulationPlayer",
				name: "Charge Regulation",
				occurrence: 1,
				guide: null,
				user: null,
				measuredBy: "none",
				reason: "other",
			},
			{
				kind: "gem-level",
				groupKey: "SparkPlayer",
				groupOccurrence: 1,
				occurrence: 1,
				name: "Spark",
				gemKey: "SparkPlayer",
				causes: ["level"],
				guide: { level: 20, corruptLevel: 0, effectiveLevel: 20, quality: 0 },
				user: { level: 7, corruptLevel: 0, effectiveLevel: 7, quality: 0 },
				measuredBy: "loop",
				dpsPct: 534.12,
				ehpPct: 0,
			},
		] as unknown as ClassifiedUnit[],
		rows: [],
		unmappedRows: [],
		...over,
	}) as unknown as CompareReport;

const mcp = (c: CompareReport) => {
	const full = buildFullReport(c, VERSION);
	const text = summarize(c, "report.json", {
		headlines: headlinesOf(full),
		...reportFactsOf(full),
	});
	return { full, text, out: JSON.parse(text) };
};

describe("R-12-facts: the summary says what the page says", () => {
	test("[R-12] a loop headline key has a row of its own, with numbers, verdict and unit ids", () => {
		const { out } = mcp(compare());
		expect(out.top).toEqual([expect.stringMatching(/^loop:/)]);
		expect(out.loopRows).toEqual([
			{
				key: out.top[0],
				name: "Gem level: Spark",
				dpsPct: 534.1,
				ehpPct: 0,
				verdict: "adopt",
				units: ["gem-level:Spark"],
			},
		]);
		expect(out.units.map((u: { id: string }) => u.id)).toContain(
			"gem-level:Spark",
		);
	});

	test("[R-12] the Spirit warning reads like the Markdown one, and is absent when nobody is over", () => {
		const warning =
			"User reserves 180 Spirit but has 100 (80 over). Path of Building still counts every skill that reserves Spirit as active.";
		const base = {
			rankedDifferences: [],
			spirit: { warnings: [warning] },
		};
		const text = (facts: Parameters<typeof reportFactsOf>[0]) =>
			JSON.parse(summarize(compare(), "r.json", reportFactsOf(facts)));
		expect(text(base).spiritWarnings).toEqual([warning]);
		expect(
			text({ rankedDifferences: [], spirit: { warnings: [] } }),
		).not.toHaveProperty("spiritWarnings");
		expect(text({ rankedDifferences: [] })).not.toHaveProperty(
			"spiritWarnings",
		);
	});

	test("[R-12] a Compare row carries the report's flags in words, once", () => {
		const row = {
			key: "group:8",
			category: "Skill gem",
			name: "Pounce",
			dps: 1,
			dpsPercent: 17,
			ehp: 0,
			ehpPercent: 0,
			perPoint: null,
			ehpPerPoint: null,
			zero: false,
			illegal: true,
			flags: ["kept"],
		};
		const c = compare({ rows: [row] });
		const raw = "loop unranked: gem-set-swap:10:SupportAPlayer#1";
		const out = JSON.parse(
			summarize(c, "r.json", {
				ranked: [
					{
						source: "compare",
						key: "group:8",
						name: "Pounce",
						dpsPercent: 17,
						ehpPercent: 0,
						flags: ["illegal", "kept", raw],
						flagLabels: { [raw]: "loop unranked: supports swapped together" },
					},
				],
			}),
		);
		expect(out.rows[0].illegal).toBe(true);
		expect(out.rows[0].flags).toEqual([
			"kept",
			"loop unranked: supports swapped together",
		]);
	});

	test("[R-12] [R-35] hundreds of unallocated passives are cut and counted, never thrown", () => {
		const many = {
			unallocatedPassives: { guide: passives(900), user: passives(3) },
		};
		const { text, out } = mcp(compare(many));
		expect(text.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
		expect(out.unallocatedPassives.guide).toHaveLength(20);
		expect(out.unallocatedPassives.user).toHaveLength(3);
		expect(out.dropped.unallocatedPassives).toBe(880);
		expect(out.unallocatedWarnings[0]).toContain(
			"did not allocate 900 of this build's passives: Notable 0, ",
		);
		expect(out.unallocatedWarnings[0]).toContain(
			"Notable 19 and 880 more. Its numbers are measured without them.",
		);
		// a list that fits is whole, however long
		const fits = mcp(
			compare({ unallocatedPassives: { guide: passives(60), user: [] } }),
		).out;
		expect(fits.unallocatedPassives.guide).toHaveLength(60);
		expect(fits.dropped).toEqual({ itemModSlots: 0 });
	});
});
