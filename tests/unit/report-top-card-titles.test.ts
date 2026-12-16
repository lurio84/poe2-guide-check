import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const row = (key: string, name: string, dpsPercent: number): Row => ({
	key,
	category: "Tree",
	name,
	dps: 0,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

// One multi-node tree unit measured by three Compare rows: the unit label is the same for all of them.
const unit = {
	kind: "tree",
	op: "add",
	target: null,
	name: "",
	nodes: [1, 2, 3, 4],
	shared: [],
	orphans: [],
	measuredBy: "compare",
	rowKeys: ["node:1", "node:2", "node:3"],
} as unknown as ClassifiedUnit;

function makeCompare(rows: Row[]): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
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
		units: [unit],
		rows,
		unmappedRows: [],
	} as unknown as CompareReport;
}

function topTitles(md: string): string[] {
	const start = md.indexOf("### Top differences");
	const end = md.indexOf("\n###", start + 5);
	return md
		.slice(start, end < 0 ? undefined : end)
		.split("\n")
		.filter((l) => /^\d+\. /.test(l))
		.map((l) => l.replace(/^\d+\. /, ""));
}

describe("[R-11-top] cards with the same unit are told apart", () => {
	test("rows of one tree unit show their own node, ranked as before", () => {
		const rows = [
			row("node:1", "Mana (near Genius)", 9),
			row("node:2", "Mana (near Genius)", 8),
			row("node:3", "Spell Damage (near Genius)", 7),
		];
		const md = renderMarkdown(buildFullReport(makeCompare(rows), okVersion));
		const titles = topTitles(md);
		expect(titles).toHaveLength(3);
		expect(new Set(titles).size).toBe(3);
		expect(titles[0]).toBe("Passives: Mana (near Genius) (node 1)");
		expect(titles[1]).toBe("Passives: Mana (near Genius) (node 2)");
		expect(titles[2]).toBe("Passives: Spell Damage (near Genius)");
		expect(md).toContain("DPS +9.0 %");
	});
});
