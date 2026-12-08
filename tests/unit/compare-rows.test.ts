import { describe, expect, test } from "vitest";

// R-17 slice 1, pure Node part: merging the builder's rows of both stats by key. Contract:
// contracts/archive/R-17-rows.md. Target test written before the implementation: `test.fails` until
// the implementer's gate removes `.fails`; never remove it by hand.
// src/compare/rows.ts does not exist yet, so it is loaded with a dynamic import inside the test
// (a missing module fails the test at runtime, not `npm run typecheck`).

type DpsStat = "FullDPS" | "CombinedDPS" | "TotalDPS" | "none";
type Candidate = { category: string; key: string; evaluated: boolean };
/** One builder row once keyed (contract: rows carry the candidate key). */
type KeyedRow = {
	key: string;
	category: string;
	name: string;
	impact: number;
	impactPercent: number;
	perPoint?: number;
};
type Row = {
	key: string;
	category: string;
	name: string;
	dps: number;
	dpsPercent: number;
	ehp: number;
	ehpPercent: number;
	perPoint?: number | null;
	zero?: boolean;
};

const ROWS_TS = "../../src/compare/rows.ts";
// assumed: rows.ts exports the pure merge as `mergeRows(dpsStat, candidates, {dps, ehp})`
// (the contract names only `compareRows`; the merge needs a pure seam to be tested without the engine).
const loadRows = async () =>
	(await import(/* @vite-ignore */ ROWS_TS)) as {
		mergeRows: (
			dpsStat: DpsStat,
			candidates: Candidate[],
			byStat: { dps: KeyedRow[]; ehp: KeyedRow[] },
		) => Row[];
	};

const cands: Candidate[] = [
	{ category: "Tree", key: "node:100", evaluated: true },
	{ category: "Item", key: "slot:Gloves", evaluated: true },
	{ category: "Item", key: "slot:Charm 3", evaluated: true },
	{ category: "Config", key: "config:conditionEnemyBlinded", evaluated: true },
];
const row = (
	key: string,
	category: string,
	impact: number,
	o: Partial<KeyedRow> = {},
): KeyedRow => ({
	key,
	category,
	name: key,
	impact,
	impactPercent: impact / 10,
	...o,
});

describe("compare rows merge on synthetic rows (R-17 slice 1)", () => {
	test("[R-17] merge keeps sign, fills zero rows, throws on an unknown key", async () => {
		const { mergeRows } = await loadRows();
		const rows = mergeRows("TotalDPS", cands, {
			dps: [
				row("node:100", "Tree", 40, { perPoint: 20 }),
				row("slot:Gloves", "Item", -690),
			],
			ehp: [
				row("slot:Gloves", "Item", 120),
				row("config:conditionEnemyBlinded", "Config", 300),
			],
		});
		const by = new Map(rows.map((r) => [r.key, r]));
		expect(by.size).toBe(cands.length);
		// Sign kept per stat.
		expect(by.get("slot:Gloves")).toMatchObject({
			dps: -690,
			dpsPercent: -69,
			ehp: 120,
			ehpPercent: 12,
		});
		// A stat the builder dropped as zero is filled with 0.
		expect(by.get("node:100")).toMatchObject({ dps: 40, ehp: 0, perPoint: 20 });
		expect(by.get("config:conditionEnemyBlinded")).toMatchObject({
			dps: 0,
			ehp: 300,
		});
		// A candidate absent from both stats is a zero row.
		expect(by.get("slot:Charm 3")).toMatchObject({
			dps: 0,
			ehp: 0,
			zero: true,
		});
		// A row whose key is not a candidate throws.
		expect(() =>
			mergeRows("TotalDPS", cands, {
				dps: [row("slot:Helmet", "Item", 5)],
				ehp: [],
			}),
		).toThrow(/unknown row key/);
	});
});
