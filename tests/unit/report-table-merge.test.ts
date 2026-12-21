import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const row = (
	key: string,
	dpsPercent: number,
	extra: Partial<Row> = {},
): Row => ({
	key,
	category: "Support gem",
	name: "Elemental Focus",
	dps: 0,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
	...extra,
});

const loopSupport = (group: number, dpsPct: number, ehpPct = 0) =>
	({
		kind: "support",
		op: "add",
		name: "Elemental Focus",
		groupKey: "MountedChargePlayer",
		groupOccurrence: group,
		measuredBy: "loop",
		dpsPct,
		ehpPct,
		rowKeys: [`support:${group}:Elemental Focus`, `group:${group}`],
	}) as unknown as ClassifiedUnit;

function makeCompare(overrides: Partial<CompareReport> = {}): CompareReport {
	const skill = (dps: number) => ({
		group: 1,
		gem: "Ice Shot",
		CombinedDPS: dps,
		FullDPS: 0,
		TotalDPS: dps,
	});
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill(4000), user: skill(1000) },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...overrides,
	} as CompareReport;
}

function rankedSection(md: string): string {
	const start = md.indexOf("## Ranked differences");
	const rest = md.slice(start);
	const next = rest.indexOf("\n## ", 1);
	return next === -1 ? rest : rest.slice(0, next);
}

describe("[R-11-table-merge] ranked table dedupe for same-group loop + Compare support", () => {
	test("merges loop + Compare duplicate within 0.1 pp and keeps mergedFrom trace (loop higher)", () => {
		const compare = makeCompare({
			units: [loopSupport(2, 24.3, 0)],
			rows: [row("support:2:Elemental Focus", 24.2, { ehpPercent: 0 })],
		});
		const full = buildFullReport(compare, okVersion);
		const matches = full.rankedDifferences.filter((e) =>
			/Elemental Focus/.test(e.name),
		);
		expect(matches).toHaveLength(1);
		expect(matches[0]?.source).toBe("loop");
		expect(matches[0]?.mergedFrom).toBe("support:2:Elemental Focus");

		const md = renderMarkdown(full);
		const table = rankedSection(md);
		expect(table.match(/Elemental Focus/g)?.length).toBeGreaterThanOrEqual(1);
		expect(table).not.toContain("`support:2:Elemental Focus`");
		expect(table).toContain("(also the Compare row)");

		const html = renderHtml(full, NO_ART);
		expect(html).toContain("(also the Compare row)");
		expect(html).not.toContain('data-row="support:2:Elemental Focus"');
	});

	test("merges Compare + loop duplicate within 0.1 pp and keeps mergedFrom trace (Compare higher)", () => {
		const compare = makeCompare({
			units: [loopSupport(2, 24.2, 0)],
			rows: [row("support:2:Elemental Focus", 24.3, { ehpPercent: 0 })],
		});
		const full = buildFullReport(compare, okVersion);
		const matches = full.rankedDifferences.filter((e) =>
			/Elemental Focus/.test(e.name),
		);
		expect(matches).toHaveLength(1);
		expect(matches[0]?.source).toBe("compare");
		expect(matches[0]?.key).toBe("support:2:Elemental Focus");
		expect(matches[0]?.mergedFrom).toMatch(/^loop:.*Elemental Focus/);

		const md = renderMarkdown(full);
		expect(rankedSection(md)).toContain("(also the loop row)");
		expect(renderHtml(full, NO_ART)).toContain("(also the loop row)");
	});

	test("does not merge when DPS or EHP differs by more than 0.1 pp", () => {
		const compare = makeCompare({
			units: [loopSupport(2, 24.3, 0)],
			rows: [row("support:2:Elemental Focus", 24.0, { ehpPercent: 0 })],
		});
		const full = buildFullReport(compare, okVersion);
		const matches = full.rankedDifferences.filter((e) =>
			/Elemental Focus/.test(e.name),
		);
		expect(matches).toHaveLength(2);
		expect(matches.every((e) => e.mergedFrom === undefined)).toBe(true);

		const table = rankedSection(renderMarkdown(full));
		expect(table).toContain("`support:2:Elemental Focus`");
		expect(table).not.toContain("(also the Compare row)");
		expect(table).not.toContain("(also the loop row)");
	});
});

describe("[R-11-table-merge] warning prefix consistency across formats", () => {
	test("Markdown prefixes every warning with '> ⚠ ', HTML attention banner has no '⚠', JSON has plain warnings", () => {
		const version: VersionCheck = {
			...okVersion,
			ok: false,
			warnings: ["Passive tree version differs: guide 0_4, yours 0_3"],
		};
		const compare = makeCompare({
			mainSkill: {
				guide: {
					group: 1,
					gem: "Ice Shot",
					CombinedDPS: 4000,
					FullDPS: 0,
					TotalDPS: 4000,
				},
				user: {
					group: 1,
					gem: "Ice Shot",
					CombinedDPS: 1000,
					FullDPS: 0,
					TotalDPS: 1000,
					dealsNo: ["Elemental"],
				},
			},
			dpsComparable: false,
		});
		const full = buildFullReport(compare, version);

		const md = renderMarkdown(full);
		const quoteLines = md.split("\n").filter((l) => l.startsWith("> "));
		expect(quoteLines.length).toBeGreaterThanOrEqual(3);
		for (const l of quoteLines) {
			expect(l).toMatch(/^> ⚠ /);
		}

		const html = renderHtml(full, NO_ART);
		const attMatch = /<div class="attention"[^>]*>([\s\S]*?)<\/div>/.exec(html);
		expect(attMatch).not.toBeNull();
		expect(attMatch?.[1]).not.toContain("⚠");
		expect(attMatch?.[1]).toContain("deals no Elemental damage");
		expect(attMatch?.[1]).toContain("Passive tree version differs");

		const json = reportJson(compare, full) as { warnings?: string[] };
		// The R-09q quest-tree line is gone with the 0.x trees (R-34 item 7): only the deals-no line.
		expect(json.warnings).toHaveLength(1);
		for (const w of json.warnings ?? []) expect(w).not.toContain("⚠");
	});
});
