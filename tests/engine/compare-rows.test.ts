import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17 slice 1 (Compare rows with zero rows kept) through the engine. Contract: contracts/archive/R-17-rows.md.
// Expected counts and row values probed at pin fe64d19 on 1.0 fixture F7 (Ritualist Spark).

type Output = Record<string, number>;
type DpsStat = "FullDPS" | "CombinedDPS" | "TotalDPS" | "none";
type Candidate = { category: string; key: string; evaluated: boolean };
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
type PowerResult = { category: string; name: string; impact: number };

const ROWS_TS = "../../src/compare/rows.ts";
const loadRows = async () =>
	(await import(/* @vite-ignore */ ROWS_TS)) as {
		compareRows: (
			engine: EngineHost,
			guideXml: string,
		) => Promise<{ dpsStat: DpsStat; rows: Row[] }>;
	};

const CATEGORIES = [
	"Tree",
	"Item",
	"Skill gem",
	"Support gem",
	"Config",
] as const;
const pair = (side: "guide" | "user") => `tests/fixtures/F7/${side}.txt`;
const xmlOf = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(pair(side), "utf8"));

const countBy = <T>(xs: T[], f: (x: T) => string): Record<string, number> => {
	const out: Record<string, number> = {};
	for (const x of xs) out[f(x)] = (out[f(x)] ?? 0) + 1;
	return out;
};
const perCategory = (counts: Record<string, number>) =>
	CATEGORIES.map((c) => counts[c] ?? 0);

function worstDrift(
	base: Output,
	after: Output,
): { key: string; drift: number } {
	let worst = { key: "", drift: 0 };
	for (const key of new Set([...Object.keys(base), ...Object.keys(after)])) {
		const a = after[key];
		const b = base[key];
		if (a === undefined || b === undefined)
			return { key, drift: Number.POSITIVE_INFINITY };
		const drift = b === 0 ? Math.abs(a) : Math.abs(a - b) / Math.abs(b);
		if (drift > worst.drift) worst = { key, drift };
	}
	return worst;
}

describe.skipIf(!existsSync(pair("user")))(
	"Compare rows with zero rows kept (R-17 slice 1)",
	() => {
		let host: EngineHost;
		let cached: Promise<{ dpsStat: DpsStat; rows: Row[] }> | undefined;
		const rowsOnce = () => {
			cached ??= loadRows().then(({ compareRows }) =>
				compareRows(host, xmlOf("guide")),
			);
			return cached;
		};
		const candidates = async (): Promise<Candidate[]> => {
			// assumed: the bridge method returns `{candidates: [...]}` or the bare list (contract leaves it open).
			const r = await host.call<Candidate[] | { candidates: Candidate[] }>(
				"compareCandidates",
				{ xml: xmlOf("guide") },
			);
			return Array.isArray(r) ? r : r.candidates;
		};

		// Boots PoB and loads a build: over vitest's 10 s default hook timeout on CI (2026-12-14, 10.98 s).
		beforeAll(async () => {
			host = new EngineHost();
			await host.call("load", { xml: xmlOf("user") });
		}, 120_000);
		afterAll(async () => {
			await host.shutdown();
		});

		test("[R-17] F7 candidates per category", async () => {
			const list = await candidates();
			const prefix = (c: Candidate) => c.key.slice(0, c.key.indexOf(":"));
			const counts = countBy(list, prefix);
			expect(counts.node).toBe(106);
			expect(
				list.filter((c) => prefix(c) === "node" && !c.evaluated),
			).toHaveLength(30);
			expect(counts.slot).toBe(15);
			expect(counts.jewel).toBe(13);
			expect(counts.group).toBe(9);
			expect(counts.config).toBe(10);
			expect(new Set(list.map((c) => c.key)).size).toBe(list.length);
		}, 300_000);

		test("[R-17] F7 nonzero rows per stat match the builder", async () => {
			const { dpsStat, rows } = await rowsOnce();
			expect(dpsStat).toBe("CombinedDPS");
			const dpsRows = rows.filter((r) => r.dps !== 0);
			const ehpRows = rows.filter((r) => r.ehp !== 0);
			// Probed at fe64d19 on F7 (Tree/Item/Skill gem/Support gem/Config).
			expect(perCategory(countBy(dpsRows, (r) => r.category))).toEqual([
				30, 16, 2, 0, 2,
			]);
			expect(perCategory(countBy(ehpRows, (r) => r.category))).toEqual([
				2, 24, 1, 0, 0,
			]);
			for (const [stat, mine] of [
				["CombinedDPS", dpsRows],
				["TotalEHP", ehpRows],
			] as const) {
				const b = await host.call<{ results: PowerResult[] }>("comparePower", {
					xml: xmlOf("guide"),
					stat,
				});
				expect(mine, stat).toHaveLength(b.results.length);
				expect(perCategory(countBy(mine, (r) => r.category)), stat).toEqual(
					perCategory(countBy(b.results, (r) => r.category)),
				);
			}
		}, 300_000);

		test("[R-17] F7 every builder row has a candidate key", async () => {
			const { rows } = await rowsOnce();
			const keys = new Set((await candidates()).map((c) => c.key));
			expect(rows.length).toBeGreaterThan(0);
			for (const r of rows) expect(keys.has(r.key), r.key).toBe(true);
			expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
		}, 300_000);

		test("[R-17] F7 Flask 2 and conditionMoving config are zero rows in both stats; Body Armour moves EHP", async () => {
			const { rows } = await rowsOnce();
			for (const key of ["config:conditionMoving", "slot:Flask 2"]) {
				const r = rows.find((x) => x.key === key);
				expect(r, key).toBeDefined();
				expect(r?.dps, key).toBe(0);
				expect(r?.ehp, key).toBe(0);
				expect(r?.zero, key).toBe(true);
			}
			const body = rows.find((x) => x.key === "slot:Body Armour");
			expect(body?.dps).toBe(0);
			expect(body?.ehp).toBeCloseTo(-3693.845, 2);
			expect(body?.zero).toBe(false);
		}, 300_000);

		test("[R-17] F7 compareRows leaves every numeric calc key within 1e-6 of before", async () => {
			const { compareRows } = await loadRows();
			const calc = async () =>
				(await host.call<{ output: Output }>("calc", { nested: true })).output;
			const base = await calc();
			await compareRows(host, xmlOf("guide"));
			const w = worstDrift(base, await calc());
			expect(w.drift, `${w.key} drifted`).toBeLessThanOrEqual(1e-6);
		}, 300_000);

		test("[R-17] two runs give identical rows", async () => {
			const { compareRows } = await loadRows();
			const a = await compareRows(host, xmlOf("guide"));
			const b = await compareRows(host, xmlOf("guide"));
			expect(b).toEqual(a);
		}, 300_000);
	},
);
