import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17 slice 1 (Compare rows with zero rows kept) through the engine. Contract: contracts/archive/R-17-rows.md.
// Engine facts: probes on F1 at pin 601768b, 2026-11-30 (index contracts/archive/R-17.md); the TotalDPS
// row counts (the F1 user's sidebar key, tests/fixtures/goldens.json) were probed 2026-11-30 with
// the existing `comparePower`: 31 rows, Tree/Item/Skill gem/Support gem/Config 15/12/1/1/2.
// Target tests written before the implementation: every test is `test.fails` until the
// implementer's gate removes `.fails`; never remove it by hand.
// src/compare/rows.ts does not exist yet, so it is loaded with a dynamic import inside each test
// (a missing module fails the test at runtime, not `npm run typecheck`).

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
const pair = (side: "guide" | "user") => `tests/fixtures/F1/${side}.txt`;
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

		test("[R-17] F1 candidates per category", async () => {
			const list = await candidates();
			const prefix = (c: Candidate) => c.key.slice(0, c.key.indexOf(":"));
			const counts = countBy(list, prefix);
			expect(counts.node).toBe(37);
			expect(
				list.filter((c) => prefix(c) === "node" && !c.evaluated),
			).toHaveLength(7);
			expect(counts.slot).toBe(15);
			expect(counts.jewel).toBe(7);
			expect(counts.group).toBe(11);
			expect(counts.config).toBe(8); // fe64d19 (#2951): was 13
			expect(new Set(list.map((c) => c.key)).size).toBe(list.length);
		}, 300_000);

		test("[R-17] F1 nonzero rows per stat match the builder", async () => {
			const { dpsStat, rows } = await rowsOnce();
			expect(dpsStat).toBe("TotalDPS");
			const dpsRows = rows.filter((r) => r.dps !== 0);
			const ehpRows = rows.filter((r) => r.ehp !== 0);
			// Probe 2026-11-30: comparePower TotalDPS on F1 = 15/12/1/1/2 (31 rows).
			// fe64d19 (#2951): Config 2 -> 1, the DPS-moving config:quest row left with the quest options.
			expect(perCategory(countBy(dpsRows, (r) => r.category))).toEqual([
				15, 12, 1, 1, 1,
			]);
			// Contract probe: TotalEHP = 3/14/0/0/3. Probed at 868135a (2026-12-13): 3/14/0/0/4, the 4th Config row is
			// the guide's Tawhoa's Test choice (-0.5 % EHP). Its options are unchanged; the user's resists moved
			// (fire 75 -> 60, cold 75 -> 73, lightning over-cap 24 -> 4 %), so quest choices now cost EHP. The
			// per-stat builder cross-check below still holds. Probed at 3d6df1a (2026-12-14): 3/15/0/0/4, the 15th Item row
			// is the guide's Charm 3 ("Also grants 46 Guard"), which PoB2 #2739 now parses (EHP +231, was 0).
			// fe64d19 (#2951): Config 4 -> 1, the three config:quest EHP rows (Tawhoa's Test etc.) are gone.
			expect(perCategory(countBy(ehpRows, (r) => r.category))).toEqual([
				3, 15, 0, 0, 1,
			]);
			for (const [stat, mine] of [
				["TotalDPS", dpsRows],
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

		test("[R-17] F1 every builder row has a candidate key", async () => {
			const { rows } = await rowsOnce();
			const keys = new Set((await candidates()).map((c) => c.key));
			expect(rows.length).toBeGreaterThan(0);
			for (const r of rows) expect(keys.has(r.key), r.key).toBe(true);
			expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
		}, 300_000);

		test("[R-17] F1 Flask 1 and the enemy-Bleeding config are zero rows in both stats; Charm 3 now moves EHP", async () => {
			const { rows } = await rowsOnce();
			// Charm 3 was the second zero-row witness until PoB2 #2739 (3d6df1a) parsed its "Also grants 46 Guard".
			// Replacement: the guide sets "Is the enemy Bleeding?", the user does not; nothing in F1 (cold spells)
			// reads it, so the row is a real difference that moves neither stat (probed at 3d6df1a).
			for (const key of ["config:conditionEnemyBleeding", "slot:Flask 1"]) {
				const r = rows.find((x) => x.key === key);
				expect(r, key).toBeDefined();
				expect(r?.dps, key).toBe(0);
				expect(r?.ehp, key).toBe(0);
				expect(r?.zero, key).toBe(true);
			}
			const charm3 = rows.find((x) => x.key === "slot:Charm 3");
			expect(charm3?.dps).toBe(0);
			expect(charm3?.ehp).toBeCloseTo(169.767, 2); // fe64d19 (#2951): was 230.997; probed at 3d6df1a (868135a: 0)
			expect(charm3?.zero).toBe(false);
		}, 300_000);

		test("[R-17] F1 compareRows leaves every numeric calc key within 1e-6 of before", async () => {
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
