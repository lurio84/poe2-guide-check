import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { pathPointsNote } from "../../src/report/path-points.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { CLEAN_VERSION } from "../engine/_cards.ts";

// R-11-path-points: two paths through the same travel passives.

const node = (id: number) => ({
	id,
	name: `Node ${id}`,
	type: "Normal",
	ascendancy: null,
	attribute: null,
	allocMode: 0,
	linked: [],
});
const path = (
	op: "add" | "remove",
	target: number,
	nodes: number[],
	dpsPct: number,
) => ({
	kind: "tree",
	op,
	target,
	name: `Path ${target}`,
	nodes,
	shared: [],
	orphans: [],
	measuredBy: "loop",
	dpsPct,
	ehpPct: 0,
	rowKeys: nodes.map((n) => `node:${n}`),
});
const row = (id: number, dpsPercent: number): Row => ({
	key: `node:${id}`,
	category: "Tree",
	name: `Node ${id}`,
	dps: dpsPercent,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const report = (units: object[], rows: Row[], nodeSets?: object) => {
	const facts = {
		level: 90,
		nodes: [1, 2, 3, 4, 5, 6].map(node),
		points: { total: 6, allocated: 6 },
	};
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
		units,
		rows,
		unmappedRows: [],
		tree: { guide: facts, user: facts, nodeSets },
	} as unknown as CompareReport;
};

const treeRows = (md: string) =>
	md.split("\n").filter((l) => /^\| Path \d/.test(l));

describe("a passive is paid for once (R-11-path-points)", () => {
	test("[R-11-path-points] the Points cell counts what the paths above do not take, and the total is said once", () => {
		const full = buildFullReport(
			report(
				[path("add", 3, [1, 2, 3], 9), path("add", 5, [1, 2, 4, 5], 4)],
				[row(1, 0), row(2, 0), row(3, 9), row(4, 0), row(5, 4)],
			),
			CLEAN_VERSION,
		);
		const md = renderMarkdown(full);
		expect(treeRows(md).map((l) => l.split("|")[3]?.trim())).toEqual([
			"3",
			"4 (2 new)",
		]);
		expect(
			full.tree?.paths.map((p) => (p as { newPoints?: number }).newPoints),
		).toEqual([3, 2]);
		expect(md).toContain("all guide paths together take 5 points, not 7");
	});

	test("[R-11-path-points] a passive in weapon set 1 and one in set 2 take one point, as PoB2 counts them", () => {
		const paths = [path("add", 3, [1, 2, 3], 9), path("add", 5, [4, 5], 4)];
		const rows = [row(3, 9), row(5, 4)];
		const note = (guide: object) =>
			renderMarkdown(
				buildFullReport(
					report(paths, rows, { guide, user: {} }),
					CLEAN_VERSION,
				),
			)
				.split("\n")
				.find((l) => l.startsWith("Paths share"));
		// Two passives in set 1, one in set 2: one of them comes free.
		expect(note({ 2: 1, 3: 1, 5: 2 })).toContain(
			"all guide paths together take 4 points, not 5",
		);
		expect(note({ 2: 1, 3: 1, 5: 2 })).toContain(
			"One point pays for a passive in each weapon set.",
		);
		// A third set: the largest is paid, the others come with it.
		expect(note({ 1: 1, 2: 2, 3: 3 })).toContain("take 3 points, not 5");
		expect(note({ 2: 1, 3: 1 })).toBeUndefined();
	});

	test('[R-11-path-points] the total of one side, or of each: the player\'s are "your own paths"', () => {
		const note = (...paths: [op: string, ids: number[]][]) =>
			pathPointsNote(
				paths.map(([op, nodeIds]) => ({
					build: op === "add" ? ("guide" as const) : ("user" as const),
					points: nodeIds.length,
					nodeIds,
				})),
			);
		const [guide, mine] = [
			[
				["add", [1, 2]],
				["add", [2, 3]],
			],
			[
				["remove", [4, 5]],
				["remove", [5, 6]],
				["remove", [5, 7]],
			],
		] as [string, number[]][][];
		const end =
			' "New" counts the passives the paths above do not already take.';
		expect(note()).toBeUndefined();
		expect(note(["add", [1, 2]], ["remove", [1, 2]])).toBeUndefined();
		expect(note(...(guide ?? []))).toBe(
			`Paths share points: all guide paths together take 3 points, not 4.${end}`,
		);
		expect(note(...(mine ?? []))).toBe(
			`Paths share points: all your own paths together take 4 points, not 6.${end}`,
		);
		expect(note(...(guide ?? []), ...(mine ?? []))).toBe(
			`Paths share points: all guide paths together take 3 points, not 4; all your own paths together take 4 points, not 6.${end}`,
		);
	});

	test("[R-11-path-points] paths that share nothing keep the plain count and add no line", () => {
		const md = renderMarkdown(
			buildFullReport(
				report(
					[path("add", 2, [1, 2], 9), path("add", 4, [3, 4], 4)],
					[row(2, 9), row(4, 4)],
				),
				CLEAN_VERSION,
			),
		);
		expect(treeRows(md).map((l) => l.split("|")[3]?.trim())).toEqual([
			"2",
			"2",
		]);
		expect(md).not.toContain("Paths share");
	});
});
