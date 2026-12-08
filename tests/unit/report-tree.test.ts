import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	CompareTree,
	Row,
} from "../../src/compare/types.ts";
import { countTreePoints } from "../../src/diff/tree.ts";
import type { NodeFact, TreeFacts } from "../../src/diff/types.ts";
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
	target: { guide: "0_4", user: "0_4", same: true },
	ok: false,
	warnings: ["Passive tree version differs: guide 0_4, yours 0_3"],
};

function makeNode(id: number, overrides: Partial<NodeFact> = {}): NodeFact {
	return {
		id,
		name: `Node ${id}`,
		type: "Normal",
		ascendancy: null,
		attribute: null,
		allocMode: 0,
		linked: [],
		...overrides,
	};
}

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
			rowsConfig: "realistic",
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

describe("Tree context in report (R-11f)", () => {
	test("[R-11] countTreePoints excludes start nodes, separates ascendancy, and subtracts min(ws1, ws2) like PoB2", () => {
		const tree: TreeFacts = {
			treeVersion: "0_4",
			className: "Ranger",
			ascendClassName: "Deadeye",
			nodes: [
				makeNode(1, { type: "ClassStart" }),
				makeNode(2, { type: "AscendClassStart", ascendancy: "Deadeye" }),
				makeNode(10, { type: "Normal", attribute: "Dexterity" }),
				makeNode(11, { type: "Notable" }),
				makeNode(12, { type: "Keystone" }),
				makeNode(13, { type: "Socket" }),
				makeNode(20, { type: "Normal", allocMode: 1 }),
				makeNode(21, { type: "Notable", allocMode: 1 }),
				makeNode(22, { type: "Normal", allocMode: 1 }),
				makeNode(30, { type: "Normal", allocMode: 2 }),
				makeNode(31, { type: "Notable", allocMode: 2 }),
				makeNode(40, { type: "Normal", ascendancy: "Deadeye" }),
				makeNode(41, { type: "Notable", ascendancy: "Deadeye" }),
			],
		};

		// Main-tree nodes: 4 base + 3 ws1 + 2 ws2 = 9; PoB2 passivePoints = 9 - min(3, 2) = 7.
		expect(countTreePoints(tree)).toEqual({
			passivePoints: 7,
			ascendancyPoints: 2,
			weaponSet1Points: 3,
			weaponSet2Points: 2,
		});
	});

	test("[R-11] renders Tree summary table and Paths only in one build with MD/JSON parity and ordering", () => {
		const tree: CompareTree = {
			guide: {
				level: 96,
				passivePoints: 119,
				ascendancyPoints: 8,
				weaponSet1Points: 24,
				weaponSet2Points: 24,
			},
			user: {
				level: 92,
				passivePoints: 115,
				ascendancyPoints: 8,
				weaponSet1Points: 18,
				weaponSet2Points: 20,
			},
			nodeNames: {
				"301": "Deflection",
				"302": "Evasion",
				"303": "Deflection",
				"601": "Mark Effect and Blind Effect",
			},
		};
		const units: ClassifiedUnit[] = [
			{
				kind: "tree",
				op: "add",
				target: 102,
				name: "Heartstopping",
				nodes: [101, 102],
				shared: [],
				orphans: [],
				measuredBy: "compare",
				rowKeys: ["node:101", "node:102"],
			},
			{
				kind: "tree",
				op: "add",
				target: 203,
				name: "Falcon Dive",
				nodes: [201, 202, 203],
				shared: [],
				orphans: [],
				measuredBy: "compare",
				rowKeys: ["node:201", "node:202", "node:203"],
			},
			{
				kind: "tree",
				op: "add",
				target: null,
				name: "",
				nodes: [301, 302, 303],
				shared: [],
				orphans: [],
				measuredBy: "none",
				reason: "other",
				note: "not evaluated",
			},
			{
				kind: "tree",
				op: "remove",
				target: 401,
				name: "Short Path",
				nodes: [401, 402],
				shared: [],
				orphans: [],
				measuredBy: "none",
				reason: "other",
				note: "removal",
			},
			{
				kind: "tree",
				op: "remove",
				target: 501,
				name: "Long Path",
				nodes: [501, 502, 503, 504],
				shared: [],
				orphans: [],
				measuredBy: "none",
				reason: "other",
				note: "removal",
			},
			{
				kind: "tree",
				op: "remove",
				target: null,
				name: "",
				nodes: [601, 602],
				shared: [],
				orphans: [],
				measuredBy: "none",
				reason: "other",
				note: "removal",
			},
		];
		const rows: Row[] = [
			makeRow({ key: "node:101", dpsPercent: 0.4, ehpPercent: 0.1 }),
			makeRow({ key: "node:102", dpsPercent: 2.1, ehpPercent: 0.2 }),
			makeRow({ key: "node:201", dpsPercent: 0.5, ehpPercent: 0.0 }),
			makeRow({ key: "node:202", dpsPercent: 0.5, ehpPercent: 0.0 }),
			makeRow({ key: "node:203", dpsPercent: 4.5, ehpPercent: -0.5 }),
		];

		const compare = makeCompare({ tree, units, rows });
		const snapshot = JSON.parse(JSON.stringify(compare));
		const full = buildFullReport(compare, badVersion);
		const md = renderMarkdown(full);

		// Existing invariants preserved; compare unchanged.
		expect(full.compare).toEqual(snapshot);
		expect(md).toContain(
			"> ⚠ Passive tree version differs: guide 0_4, yours 0_3",
		);
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);

		// Section order: Config -> Tree -> Ranked differences.
		const cfgIdx = md.indexOf("\n## Config");
		const treeIdx = md.indexOf("\n## Tree");
		const rankedIdx = md.indexOf("\n## Ranked differences");
		expect(treeIdx).toBeGreaterThan(cfgIdx);
		expect(treeIdx).toBeLessThan(rankedIdx);

		const treeSec = section(md, "Tree");
		expect(treeSec).toContain("| Stat | Guide | User | Difference |");
		expect(treeSec).toContain("| Level | 96 | 92 | -4 |");
		expect(treeSec).toContain(
			"| Passive points (main tree) | 119 | 115 | -4 |",
		);
		expect(treeSec).toContain("| Ascendancy points | 8 | 8 | 0 |");
		expect(treeSec).toContain("| Weapon set 1 points | 24 | 18 | -6 |");
		expect(treeSec).toContain("| Weapon set 2 points | 24 | 20 | -4 |");
		expect(treeSec).toContain("### Paths only in one build");
		expect(treeSec).toContain(
			"| Path | Build | Points | DPS % (sum of nodes) | EHP % (sum of nodes) | Measured |",
		);
		const expectedPathsNote =
			"Guide paths: sum of each node's own row; nodes can interact, so the path's real value may differ. User paths are not measured.";
		expect(full.tree?.pathsNote).toBe(expectedPathsNote);
		expect(treeSec).toContain(expectedPathsNote);

		// JSON parity and ordering: guide-only by |impact| desc (Falcon Dive 5.5 > Heartstopping 2.5 > unmeasured leftover),
		// then user-only by points desc (Long Path 4 > Mark Effect and Blind Effect, node 602 2 > Short Path 2).
		expect(full.tree).toBeDefined();
		expect(full.tree?.summary).toEqual([
			{ label: "Level", guide: 96, user: 92, difference: -4 },
			{
				label: "Passive points (main tree)",
				guide: 119,
				user: 115,
				difference: -4,
			},
			{ label: "Ascendancy points", guide: 8, user: 8, difference: 0 },
			{ label: "Weapon set 1 points", guide: 24, user: 18, difference: -6 },
			{ label: "Weapon set 2 points", guide: 24, user: 20, difference: -4 },
		]);
		expect(full.tree?.countingNote).toContain("ClassStart/AscendClassStart");
		expect(treeSec).toContain(full.tree?.countingNote ?? "");

		expect(full.tree?.paths.map((p) => p.path)).toEqual([
			"Falcon Dive",
			"Heartstopping",
			"Deflection, Evasion",
			"Long Path",
			"Mark Effect and Blind Effect, node 602",
			"Short Path",
		]);
		expect(full.tree?.paths[0]).toMatchObject({
			path: "Falcon Dive",
			build: "guide",
			points: 3,
			nodeIds: [201, 202, 203],
			dpsPercent: 5.5,
			ehpPercent: -0.5,
			measured: true,
			measuredBy: "compare",
		});
		expect(full.tree?.paths[1]).toMatchObject({
			path: "Heartstopping",
			build: "guide",
			points: 2,
			nodeIds: [101, 102],
			dpsPercent: 2.5,
			ehpPercent: expect.closeTo(0.3, 6),
			measured: true,
			measuredBy: "compare",
		});
		expect(full.tree?.paths[2]).toMatchObject({
			path: "Deflection, Evasion",
			build: "guide",
			points: 3,
			nodeIds: [301, 302, 303],
			dpsPercent: null,
			ehpPercent: null,
			measured: false,
			measuredBy: "none",
		});
		expect(full.tree?.paths[3]).toMatchObject({
			path: "Long Path",
			build: "user",
			points: 4,
			nodeIds: [501, 502, 503, 504],
			dpsPercent: null,
			ehpPercent: null,
			measured: false,
			measuredBy: "none",
		});
		expect(full.tree?.paths[4]).toMatchObject({
			path: "Mark Effect and Blind Effect, node 602",
			build: "user",
			points: 2,
			nodeIds: [601, 602],
			dpsPercent: null,
			ehpPercent: null,
			measured: false,
			measuredBy: "none",
		});

		const pathLines = treeSec
			.slice(treeSec.indexOf("### Paths only in one build"))
			.split("\n")
			.filter(
				(l) =>
					l.startsWith("| ") &&
					!l.startsWith("| Path |") &&
					!l.startsWith("| --- |"),
			);
		expect(pathLines).toEqual([
			"| Falcon Dive | guide | 3 | +5.5 % | -0.5 % | yes |",
			"| Heartstopping | guide | 2 | +2.5 % | +0.3 % | yes |",
			"| Deflection, Evasion | guide | 3 | — | — | no |",
			"| Long Path | user | 4 | — | — | no |",
			"| Mark Effect and Blind Effect, node 602 | user | 2 | — | — | no |",
			"| Short Path | user | 2 | — | — | no |",
		]);
	});

	test("[R-11] renders empty-state message when no tree paths differ", () => {
		const tree: CompareTree = {
			guide: {
				level: 95,
				passivePoints: 118,
				ascendancyPoints: 8,
				weaponSet1Points: 0,
				weaponSet2Points: 0,
			},
			user: {
				level: 95,
				passivePoints: 118,
				ascendancyPoints: 8,
				weaponSet1Points: 0,
				weaponSet2Points: 0,
			},
		};
		const full = buildFullReport(makeCompare({ tree }), okVersion);
		expect(full.tree?.paths).toEqual([]);
		const md = renderMarkdown(full);
		const treeSec = section(md, "Tree");
		expect(treeSec).toContain("| Level | 95 | 95 | 0 |");
		expect(treeSec).toContain("No paths unique to one build.");
	});
});
