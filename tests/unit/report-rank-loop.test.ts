import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	type RankedDifference,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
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
				gem: "Ice Shot",
				CombinedDPS: 120000,
				FullDPS: 0,
				TotalDPS: 120000,
			},
			user: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 95000,
				FullDPS: 0,
				TotalDPS: 95000,
			},
		},
		dpsComparable: true,
		config: [],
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

function topDifferencesSection(
	md: string,
	heading = "### Top differences",
): string {
	const summary = section(md, "Summary");
	const start = summary.indexOf(heading);
	expect(start, heading).toBeGreaterThanOrEqual(0);
	// R-11-verdict: the Summary now holds up to three entry lists; read only this one.
	const next = summary.indexOf("\n### ", start + heading.length);
	return summary.slice(start, next < 0 ? undefined : next);
}

/** One string per Top differences entry: its numbered header line plus its indented detail lines. */
function topBlocks(md: string, heading = "### Top differences"): string[] {
	const blocks: string[] = [];
	for (const l of topDifferencesSection(md, heading).split("\n")) {
		if (/^\d+\.\s/.test(l)) blocks.push(l);
		else if (l.startsWith("   ") && blocks.length > 0)
			blocks[blocks.length - 1] += `\n${l}`;
	}
	return blocks;
}

function rankedTableDataLines(md: string): string[] {
	const ranked = section(md, "Ranked differences");
	return ranked
		.split("\n")
		.filter(
			(l) =>
				l.startsWith("| ") &&
				!l.startsWith("| Key |") &&
				!l.startsWith("| ---"),
		);
}

function expectLinesMatchOrder(
	lines: readonly string[],
	entries: readonly RankedDifference[],
): void {
	expect(lines).toHaveLength(entries.length);
	for (let i = 0; i < entries.length; i++) {
		const entry = entries[i] as RankedDifference;
		const line = lines[i] as string;
		const token = entry.source === "compare" ? `\`${entry.key}\`` : entry.name;
		expect(line).toContain(token);
	}
}

function expectBlocksMatchOrder(
	blocks: readonly string[],
	entries: readonly RankedDifference[],
): void {
	expect(blocks).toHaveLength(entries.length);
	for (let i = 0; i < entries.length; i++) {
		const entry = entries[i] as RankedDifference;
		expect(entry.detail, `entry ${i + 1} detail`).toBeDefined();
		expect(blocks[i]).toContain(`${i + 1}. ${entry.detail?.label}`);
		expect(blocks[i]).toContain(
			`DPS ${entry.dpsPercent >= 0 ? "+" : ""}${entry.dpsPercent.toFixed(1)} %, EHP ${entry.ehpPercent >= 0 ? "+" : ""}${entry.ehpPercent.toFixed(1)} %`,
		);
	}
}

describe("report ranking with loop-measured units (R-11c)", () => {
	test("[R-11] loop unit outranks Compare row in Top differences and Ranked differences", () => {
		const units: ClassifiedUnit[] = [
			{
				kind: "skill-group",
				op: "remove",
				key: "WindDancer",
				name: "Wind Dancer",
				occurrence: 1,
				guide: null,
				user: null,
				measuredBy: "loop",
				dpsPct: 0,
				ehpPct: -22.7,
			},
			{
				kind: "anoint",
				slot: "Amulet",
				notable: "Deep Trance",
				user: {
					name: "Solar Amulet",
					rarity: "RARE",
					text: "Rarity: RARE\nSolar Amulet\n",
				},
				guideAnoints: ["Deep Trance"],
				measuredBy: "loop",
				dpsPct: 6.0,
				ehpPct: 0,
			},
		];
		const rows: Row[] = [
			makeRow({
				key: "node:100",
				name: "Heartseeker",
				category: "Tree",
				dpsPercent: 10.0,
				ehpPercent: 0,
			}),
			makeRow({
				key: "node:200",
				name: "Small Node",
				category: "Tree",
				dpsPercent: 2.0,
				ehpPercent: 0,
			}),
		];

		const full = buildFullReport(makeCompare({ rows, units }), okVersion);
		const md = renderMarkdown(full);

		// R-11-verdict: Wind Dancer (-22.7% EHP) is a keep-yours entry; Top differences holds the
		// adopt entries in rank order: node:100 (+10.0% DPS) > anoint (+6.0% DPS) > node:200 (+2.0% DPS).
		const topLines = topBlocks(md);
		expect(topLines).toHaveLength(3);
		expect(topLines[0]).toContain("Passive: Heartseeker");
		expect(topLines[0]).toContain("DPS +10.0 %");
		expect(topLines[1]).toContain("Anoint on Amulet");
		expect(topLines[1]).toContain("Deep Trance");
		expect(topLines[1]).toContain("On your build: DPS +6.0 %, EHP +0.0 %");
		expect(topLines[2]).toContain("Passive: Small Node");
		expect(topDifferencesSection(md)).not.toContain("Wind Dancer");
		const keepLines = topBlocks(md, "### Yours is better (keep it)");
		expect(keepLines).toHaveLength(1);
		expect(keepLines[0]).toContain("Skill group: Wind Dancer");
		expect(keepLines[0]).toContain("On your build: DPS +0.0 %, EHP -22.7 %");

		// Ranked differences: all 4 in impact order
		const tableLines = rankedTableDataLines(md);
		expect(tableLines).toHaveLength(4);
		expect(tableLines[0]).toContain("skill-group (remove): Wind Dancer");
		expect(tableLines[0]).toContain("loop (DPS +0.0 %, EHP -22.7 %)");
		expect(tableLines[0]).toContain("-22.7 %");
		expect(tableLines[1]).toContain("`node:100`");
		expect(tableLines[2]).toContain("anoint (Amulet): Deep Trance");
		expect(tableLines[2]).toContain("loop (DPS +6.0 %, EHP +0.0 %)");
		expect(tableLines[3]).toContain("`node:200`");

		// GGG notice unchanged at end
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
	});

	test("[R-11] support swap (remove + add with same swap note and deltas) ranks as one entry", () => {
		const units: ClassifiedUnit[] = [
			{
				kind: "support",
				op: "remove",
				groupKey: "Ice Shot",
				groupOccurrence: 1,
				gemKey: "Cold Attunement",
				name: "Cold Attunement",
				occurrence: 1,
				guide: null,
				user: null,
				measuredBy: "loop",
				dpsPct: -14.3,
				ehpPct: 0,
				note: "swap Cold Attunement for Fork",
			},
			{
				kind: "support",
				op: "add",
				groupKey: "Ice Shot",
				groupOccurrence: 1,
				gemKey: "Fork",
				name: "Fork",
				occurrence: 1,
				guide: null,
				user: null,
				measuredBy: "loop",
				dpsPct: -14.3,
				ehpPct: 0,
				note: "swap Cold Attunement for Fork",
			},
		];
		const rows: Row[] = [
			makeRow({
				key: "node:50",
				name: "Foresight",
				category: "Tree",
				dpsPercent: 5.0,
				ehpPercent: 0,
			}),
		];

		const full = buildFullReport(makeCompare({ rows, units }), okVersion);
		const md = renderMarkdown(full);

		expect(full.rankedDifferences).toHaveLength(2);
		// R-11-verdict: the swap (DPS -14.3 %) is keep-yours, node:50 (+5.0 %) is the only adopt.
		expect(full.topDifferences.map((e) => e.key)).toEqual(["node:50"]);
		expect(full.keepYours).toHaveLength(1);
		expect(full.keepYours?.[0]).toBe(full.rankedDifferences[0]);
		expect(full.rankedDifferences[0]?.source).toBe("loop");
		expect(full.rankedDifferences[0]?.name).toContain(
			"swap Cold Attunement for Fork",
		);
		expect(full.rankedDifferences[0]?.dpsPercent).toBe(-14.3);
		expect(full.rankedDifferences[1]?.source).toBe("compare");
		expect(full.rankedDifferences[1]?.key).toBe("node:50");

		const tableLines = rankedTableDataLines(md);
		expect(tableLines).toHaveLength(2);
		expect(tableLines[0]).toContain("swap Cold Attunement for Fork");
		expect(tableLines[0]).toContain(
			"loop (DPS -14.3 %, EHP +0.0 %, swap Cold Attunement for Fork)",
		);
		expect(tableLines[1]).toContain("`node:50`");

		const topLines = topBlocks(md);
		expect(topLines).toHaveLength(1);
		expect(topLines[0]).toContain("Passive: Foresight");
		expect(topLines[0]).toContain("DPS +5.0 %");
		const keepLines = topBlocks(md, "### Yours is better (keep it)");
		expect(keepLines).toHaveLength(1);
		expect(keepLines[0]).toContain("Support gems in Ice Shot");
		expect(keepLines[0]).toContain("On your build: DPS -14.3 %, EHP +0.0 %");
		expect(keepLines[0]).toMatch(/^ {3}- Guide: .*Fork/m);
		expect(keepLines[0]).toMatch(/^ {3}- You: .*Cold Attunement/m);

		// Both underlying units remain listed in Checklist
		const checklist = section(md, "Checklist");
		expect(checklist).toContain("support (remove): Cold Attunement");
		expect(checklist).toContain("support (add): Fork");
	});

	test("[R-11] outside-metric and 0.0 % loop units stay out of ranking but remain in Checklist", () => {
		const units: ClassifiedUnit[] = [
			{
				kind: "skill-group",
				op: "remove",
				key: "Blink",
				name: "Blink",
				occurrence: 1,
				guide: null,
				user: null,
				measuredBy: "loop",
				dpsPct: 18.0,
				ehpPct: 0,
				outsideMetric: true,
			},
			{
				kind: "skill-group",
				op: "remove",
				key: "HeraldOfIce",
				name: "Herald of Ice",
				occurrence: 1,
				guide: null,
				user: null,
				measuredBy: "loop",
				dpsPct: 0,
				ehpPct: 0,
			},
			{
				kind: "item",
				slot: "Ring 2",
				user: null,
				guide: null,
				sameName: true,
				measuredBy: "loop",
				dpsPct: 0.04,
				ehpPct: -0.02,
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
		];
		const rows: Row[] = [
			makeRow({
				key: "node:1",
				name: "Only Ranked",
				dpsPercent: 3.5,
				ehpPercent: 0,
			}),
		];

		const full = buildFullReport(makeCompare({ rows, units }), okVersion);
		const md = renderMarkdown(full);

		expect(full.rankedDifferences).toHaveLength(1);
		expect(full.rankedDifferences[0]?.key).toBe("node:1");

		const tableLines = rankedTableDataLines(md);
		expect(tableLines).toHaveLength(1);
		expect(tableLines[0]).toContain("`node:1`");

		const topMd = topDifferencesSection(md);
		expect(topMd).toContain("Passive: Only Ranked");
		expect(topMd).toContain("On your build: DPS +3.5 %, EHP +0.0 %");
		expect(topMd).not.toContain("Blink");
		expect(topMd).not.toContain("Herald of Ice");
		expect(topMd).not.toContain("Ring 2");

		const checklist = section(md, "Checklist");
		expect(checklist).toContain("skill-group (remove): Blink");
		expect(checklist).toContain("outside metric");
		expect(checklist).toContain("skill-group (remove): Herald of Ice");
		expect(checklist).toContain("item (Ring 2)");
		expect(checklist).toContain("not measured (swap-slot)");
	});

	test("[R-11] Markdown and JSON rank the same entries in the same order and leave compare unchanged", () => {
		const compare = makeCompare({
			rows: [
				makeRow({
					key: "slot:Gloves",
					category: "Item",
					name: "Storm Grasp",
					dpsPercent: 12.0,
					ehpPercent: -2.0,
				}),
				makeRow({
					key: "node:10",
					category: "Tree",
					name: "Evasion Mastery",
					dpsPercent: 0,
					ehpPercent: 8.5,
				}),
				makeRow({
					key: "node:zero",
					zero: true,
				}),
			],
			units: [
				{
					kind: "skill-group",
					op: "remove",
					key: "WindDancer",
					name: "Wind Dancer",
					occurrence: 1,
					guide: null,
					user: null,
					measuredBy: "loop",
					dpsPct: 0,
					ehpPct: -22.7,
				},
				{
					kind: "support",
					op: "add",
					groupKey: "Ice Shot",
					groupOccurrence: 1,
					gemKey: "Fork",
					name: "Fork",
					occurrence: 1,
					guide: null,
					user: null,
					measuredBy: "loop",
					dpsPct: -14.3,
					ehpPct: 0,
					note: "swap Cold Attunement for Fork",
				},
				{
					kind: "support",
					op: "remove",
					groupKey: "Ice Shot",
					groupOccurrence: 1,
					gemKey: "Cold Attunement",
					name: "Cold Attunement",
					occurrence: 1,
					guide: null,
					user: null,
					measuredBy: "loop",
					dpsPct: -14.3,
					ehpPct: 0,
					note: "swap Cold Attunement for Fork",
				},
				{
					kind: "anoint",
					slot: "Amulet",
					notable: "Deep Trance",
					user: null,
					guideAnoints: ["Deep Trance"],
					measuredBy: "loop",
					dpsPct: 6.0,
					ehpPct: 0,
				},
			],
		});
		const snapshot = JSON.parse(JSON.stringify(compare));
		const full = buildFullReport(compare, okVersion);
		const json = JSON.parse(JSON.stringify(full)) as typeof full;
		const md = renderMarkdown(full);

		// compare unchanged
		expect(json.compare).toEqual(snapshot);

		// Expected order by max(|dps%|, |ehp%|):
		// 1. Wind Dancer (22.7)
		// 2. swap Cold Attunement for Fork (14.3)
		// 3. slot:Gloves (12.0)
		// 4. node:10 (8.5)
		// 5. Deep Trance anoint (6.0)
		expect(json.rankedDifferences.map((e) => e.source)).toEqual([
			"loop",
			"loop",
			"compare",
			"compare",
			"loop",
		]);
		// R-11-verdict: the lists are the verdict-selected entries of the ranked list, in its order.
		const byVerdict = (v: string, n: number) =>
			json.rankedDifferences.filter((e) => e.verdict === v).slice(0, n);
		expect(json.topDifferences).toEqual(byVerdict("adopt", 3));
		expect(json.keepYours).toEqual(byVerdict("keep-yours", 3));
		expect(json.configChecks).toEqual([]);

		const tableLines = rankedTableDataLines(md);
		expectLinesMatchOrder(tableLines, json.rankedDifferences);

		expectBlocksMatchOrder(topBlocks(md), json.topDifferences);
		expectBlocksMatchOrder(
			topBlocks(md, "### Yours is better (keep it)"),
			json.keepYours ?? [],
		);
	});
});
