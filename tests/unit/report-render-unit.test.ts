import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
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
	warnings: [
		"Passive tree version differs: guide 0_4, yours 0_3",
		"Target game version differs: guide 0_4, yours 0_3",
	],
};

function makeRow(overrides: Partial<Row> & { key: string }): Row {
	return {
		category: "Tree",
		name: `Name ${overrides.key}`,
		dps: 0,
		dpsPercent: 0,
		ehp: 0,
		ehpPercent: 0,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
		...overrides,
	};
}

function makeCompare(overrides: Partial<CompareReport> = {}): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 120000,
				FullDPS: 0,
				TotalDPS: 120000,
			},
			user: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 95000,
				FullDPS: 0,
				TotalDPS: 95000,
			},
		},
		dpsComparable: true,
		config: [
			{
				key: "conditionEnemyChilled",
				label: "Enemy is Chilled",
				guide: true,
				user: true,
				setBy: "both",
				same: true,
			},
			{
				key: "conditionEnemyShocked",
				label: "Enemy is Shocked",
				guide: true,
				user: null,
				setBy: "guide",
				same: false,
			},
		],
		units: [],
		rows: [],
		unmappedRows: [],
		...overrides,
	};
}

function section(md: string, title: string): string {
	const start = md.indexOf(`\n## ${title}`);
	expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
	const next = md.indexOf("\n## ", start + 1);
	return md.slice(start, next < 0 ? undefined : next);
}

describe("report renderer unit tests (R-11a + R-14)", () => {
	test("[R-11] header reflects realistic rowsConfig when present", () => {
		const compare = makeCompare();
		(compare.basis as { rowsConfig?: string }).rowsConfig = "realistic";
		const md = renderMarkdown(buildFullReport(compare, badVersion));
		const head = md.slice(0, md.indexOf("\n## Summary"));
		expect(head).toContain("# PoE2 Guide Check");
		// R-11-first-screen: the config the rows don't use left the header
		expect(section(md, "How this was measured")).toContain(
			"Config: each build's own active set",
		);
		expect(head).toContain("Preset: Pinnacle boss");
		expect(head).toContain(
			"Rows measured under: realistic profile (both builds)",
		);
		expect(head).toContain(
			"> ⚠ Passive tree version differs: guide 0_4, yours 0_3",
		);
		expect(head).toContain(
			"> ⚠ Target game version differs: guide 0_4, yours 0_3",
		);
	});

	test("[R-11] summary renders profiles table and top 3 sorted by max(|dps%|, |ehp%|) with key tie-break", () => {
		const compare = makeCompare({
			profiles: {
				guideConfig: {
					guide: { CombinedDPS: 150000, TotalEHP: 42000 },
					user: { CombinedDPS: 110000, TotalEHP: 38000 },
				},
				realistic: {
					guide: { CombinedDPS: 120000, TotalEHP: 40000 },
					user: { CombinedDPS: 95000, TotalEHP: 36000 },
				},
				pobDefault: {
					guide: { CombinedDPS: 80000, TotalEHP: 35000 },
					user: { CombinedDPS: 70000, TotalEHP: 34000 },
				},
			},
			rows: [
				makeRow({ key: "node:zero", zero: true }),
				makeRow({ key: "node:small", dpsPercent: 2.0, ehpPercent: 1.0 }),
				makeRow({ key: "node:tie_b", dpsPercent: -10.0, ehpPercent: 1.0 }),
				makeRow({ key: "node:tie_a", dpsPercent: 3.0, ehpPercent: 10.0 }),
				makeRow({ key: "node:neg_big", dpsPercent: -25.5, ehpPercent: 0.5 }),
			],
		});

		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const summary = section(md, "Summary");
		const measured = section(md, "How this was measured"); // R-11-first-screen: the profiles moved here
		expect(measured).toContain("Guide's own settings");
		expect(measured).toContain("150,000");
		expect(measured).toContain("Realistic");
		expect(measured).toContain("Path of Building defaults");

		// R-11-verdict: ranking is still by max(|dps%|, |ehp%|) with key tie-break; the Summary lists
		// split by verdict: adopt -> Top differences, keep-yours -> "Yours is better (keep it)".
		const full = buildFullReport(compare, okVersion);
		expect(full.rankedDifferences.map((r) => r.key)).toEqual([
			"node:neg_big",
			"node:tie_a",
			"node:tie_b",
			"node:small",
		]);
		expect(full.topDifferences.map((r) => r.key)).toEqual([
			"node:tie_a",
			"node:small",
		]);
		expect((full.keepYours ?? []).map((r) => r.key)).toEqual([
			"node:neg_big",
			"node:tie_b",
		]);
		const topAt = summary.indexOf("### Top differences");
		const keepAt = summary.indexOf("### Yours is better (keep it)");
		expect(topAt).toBeGreaterThan(-1);
		expect(keepAt).toBeGreaterThan(topAt);
		const topPart = summary.slice(topAt, keepAt);
		const keepPart = summary.slice(keepAt);
		expect(topPart.indexOf("Passive: Name node:tie_a")).toBeGreaterThan(-1);
		expect(topPart.indexOf("Passive: Name node:small")).toBeGreaterThan(
			topPart.indexOf("Passive: Name node:tie_a"),
		);
		const negIdx = keepPart.indexOf("Passive: Name node:neg_big");
		expect(negIdx).toBeGreaterThan(-1);
		expect(keepPart.indexOf("Passive: Name node:tie_b")).toBeGreaterThan(
			negIdx,
		);
		expect(summary).not.toContain("Name node:zero");
	});

	test("[R-11] config section lists differing config entries and realisticConfig rule rows including not evaluated", () => {
		const compare = makeCompare({
			realisticConfig: {
				guide: {
					values: { conditionEnemyShocked: true },
					rows: [
						{
							key: "conditionEnemyShocked",
							class: 1,
							status: "enabled",
							source: "Shock via Spark",
						},
						{
							key: "multiplierPowerCharges",
							class: 3,
							status: "review",
							source: "Needs manual check",
						},
					],
				},
				user: {
					values: {},
					rows: [
						{
							key: "conditionEnemyIgnited",
							class: 1,
							status: "not evaluated",
							source: "Rule threw: missing signal",
						},
					],
				},
			},
		});

		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const cfg = section(md, "Config");
		expect(cfg).toContain("`conditionEnemyShocked`");
		expect(cfg).not.toContain("`conditionEnemyChilled`");
		expect(cfg).toContain("enabled");
		expect(cfg).toContain("review");
		expect(cfg).toContain("not evaluated");
		expect(cfg).toContain("Rule threw: missing signal");
	});

	test("[R-11] ranked differences shows illegal and ambiguous flags and excludes zero rows", () => {
		const compare = makeCompare({
			rows: [
				makeRow({
					key: "support:1:Added Fire",
					category: "Support gem",
					name: "Added Fire",
					dpsPercent: 12.34,
					ehpPercent: -4.54,
					illegal: true,
				}),
				makeRow({
					key: "node:ambig",
					category: "Tree",
					name: "Ambiguous Node",
					dpsPercent: 0,
					ehpPercent: 8.2,
					ambiguous: true,
				}),
				makeRow({
					key: "ambiguous:dps:Tree:Duplicate",
					category: "Tree",
					name: "Duplicate",
					dpsPercent: 5.0,
					ehpPercent: 0,
					ambiguousKeys: ["node:1", "node:2"],
				}),
				makeRow({ key: "node:zero", zero: true }),
			],
		});

		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const ranked = section(md, "Ranked differences");
		expect(ranked).toMatch(/positive.*gain.*guide/i);

		const lines = ranked.split("\n").filter((l) => l.startsWith("| `"));
		expect(lines).toHaveLength(3);
		expect(lines[0]).toContain("`support:1:Added Fire`");
		expect(lines[0]).toContain("+12.3 %");
		expect(lines[0]).toContain("-4.5 %");
		expect(lines[0]).toContain("illegal");

		expect(lines[1]).toContain("`node:ambig`");
		expect(lines[1]).toContain("ambiguous");

		expect(lines[2]).toContain("`ambiguous:dps:Tree:Duplicate`");
		expect(lines[2]).toContain("ambiguous");
	});

	test("[R-11] checklist renders compare, loop, and not-measured units with reasons", () => {
		const units: ClassifiedUnit[] = [
			{
				kind: "tree",
				op: "add",
				target: 100,
				name: "Power",
				nodes: [100],
				shared: [],
				orphans: [],
				measuredBy: "compare",
				rowKeys: ["node:100"],
			},
			{
				kind: "item",
				slot: "Ring 1",
				user: null,
				guide: null,
				sameName: false,
				measuredBy: "loop",
				dpsPct: 6.4,
				ehpPct: 2.1,
			},
			{
				kind: "item",
				slot: "Weapon 1 Swap",
				user: null,
				guide: null,
				sameName: false,
				measuredBy: "none",
				reason: "swap-slot",
			},
			{
				kind: "custom-mods",
				guide: [],
				user: [],
				measuredBy: "none",
				reason: "other",
				note: "manual review",
			},
		];
		const compare = makeCompare({ units });
		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const checklist = section(md, "Checklist");
		const flagged = checklist
			.split("\n")
			.filter((l) => l.includes("not measured"));
		expect(flagged).toHaveLength(2);
		expect(checklist).toContain("swap-slot");
		expect(checklist).toContain("other: manual review");
		expect(checklist).toContain("compare (node:100)");
		expect(checklist).toContain("loop (DPS +6.4 %, EHP +2.1 %)");
	});

	test("[R-11] [R-14] LLM notes section appears only when provided and GGG_NOTICE is always last", () => {
		const compare = makeCompare();
		const withoutNotes = renderMarkdown(buildFullReport(compare, okVersion));
		expect(withoutNotes).not.toContain("## LLM notes");
		expect(withoutNotes.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);

		const withNotes = renderMarkdown(
			buildFullReport(compare, okVersion, "Focus on weapon upgrade first."),
		);
		const notes = section(withNotes, "LLM notes");
		expect(notes).toContain("Focus on weapon upgrade first.");
		expect(withNotes.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
	});
});
