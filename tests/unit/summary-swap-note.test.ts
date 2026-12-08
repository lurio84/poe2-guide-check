import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { SUMMARY_BUDGET, summarize } from "../../src/mcp/summary.ts";
import {
	buildFullReport,
	buildRankedDifferences,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// Contract B+C: summary ignores swap-slot rows in ranking; swapped mapping stated once (R-07).
// Order stays R-12's signed max(dpsPct, ehpPct) (spec/R-12.md part 2), so only the
// exclusion set is compared with buildRankedDifferences.

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const NOTE_RE = /numbered the other way round from the guide's/gi;

function row(key: string, dps: number, ehp: number): Row {
	return {
		key,
		category: "Item",
		name: `Name ${key}`,
		dps: dps * 100,
		dpsPercent: dps,
		ehp: ehp * 100,
		ehpPercent: ehp,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
	};
}

function makeCompare(mapping: "identity" | "swapped"): CompareReport {
	const skill = {
		group: 1,
		gem: "Comet",
		CombinedDPS: 1000,
		FullDPS: 0,
		TotalDPS: 1000,
	};
	return {
		basis: {
			config: "each build's own active set",
			preset: "none",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: mapping,
		mainSkill: { guide: skill, user: skill },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [
			row("slot:Weapon 1", -86.7, -15.9),
			row("slot:Belt", -3.9, -35.7),
			row("slot:Ring 1", 12.5, 1.0),
			row("node:5", 2.2, 8.1),
		],
		unmappedRows: [],
	} as CompareReport;
}

describe("summary swap-slot exclusion and weapon-set note", () => {
	test("swapped mapping: Weapon row not ranked in summary, listed as swap-slot", () => {
		const out = JSON.parse(summarize(makeCompare("swapped"), "/tmp/x.json"));
		const keys = out.rows.map((r: { key: string }) => r.key);
		expect(keys).not.toContain("slot:Weapon 1");
		expect(out.unrankedRows).toEqual([
			{ key: "slot:Weapon 1", reason: "swap-slot" },
		]);
	});

	test("summary ranks the same set of rows as the Markdown report, in R-12 order", () => {
		const compare = makeCompare("swapped");
		const out = JSON.parse(summarize(compare, "/tmp/x.json"));
		const summaryKeys: string[] = out.rows.map((r: { key: string }) => r.key);
		const reportKeys = buildRankedDifferences(compare).map((r) => r.key);
		expect([...summaryKeys].sort()).toEqual([...reportKeys].sort());
		// R-12 part 2: descending max(dpsPct, ehpPct), ties by key.
		expect(summaryKeys).toEqual(["slot:Ring 1", "node:5", "slot:Belt"]);
	});

	test("identity mapping: no note, no unrankedRows, Weapon row ranked", () => {
		const compare = makeCompare("identity");
		const out = JSON.parse(summarize(compare, "/tmp/x.json"));
		expect(out.weaponSetNote).toBeUndefined();
		expect(out.unrankedRows).toBeUndefined();
		expect(out.rows.map((r: { key: string }) => r.key)).toContain(
			"slot:Weapon 1",
		);
		const md = renderMarkdown(buildFullReport(compare, okVersion));
		expect(md.match(NOTE_RE)).toBeNull();
	});

	test("swapped sentence appears exactly once in Markdown and in summary JSON", () => {
		const compare = makeCompare("swapped");
		const md = renderMarkdown(buildFullReport(compare, okVersion));
		expect(md.match(NOTE_RE)).toHaveLength(1);
		const text = summarize(compare, "/tmp/x.json");
		expect(text.match(NOTE_RE)).toHaveLength(1);
		expect(JSON.parse(text).weaponSetNote).toMatch(NOTE_RE);
	});

	test("summary fits the 32,000-character cap", () => {
		expect(
			summarize(makeCompare("swapped"), "/tmp/x.json").length,
		).toBeLessThanOrEqual(SUMMARY_BUDGET);
	});
});
