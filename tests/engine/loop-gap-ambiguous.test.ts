import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-gap-ambiguous (contracts/R-08-gap-ambiguous.md). Migrated off F2 to F7 (4-for-4 Spark
// support set swap, CombinedDPS -10.2570%) and F5 (Compare support:3:Rageforged II row past the
// 5-support cap flagged illegal, TotalDPS +35.5099%), re-derived from engine probe at fe64d19.
// assumed: tolerance 0.01 percentage points; shared setKey across all member units of the set swap.
// assumed: Row.illegal: true flag name; 5-support cap per skill group.
// Weekly-only sweeps (engine.yml sets POE2GC_WEEKLY on schedule/workflow_dispatch): a push keeps the
// probe numbers above; the whole-report reversed-order rerun stays for the weekly run, like the
// full POE2GC_R06_CYCLES.
const WEEKLY = process.env.POE2GC_WEEKLY === "1";

type SupportUnitLike = {
	kind: string;
	op?: string;
	groupKey?: string | null;
	groupOccurrence?: number;
	name?: string;
	measuredBy: string;
	dpsPct?: number;
	ehpPct?: number;
	setKey?: string;
};

type RowLike = {
	key: string;
	dpsPercent: number;
	illegal?: boolean;
};

type ReportLike = {
	dpsStat: string;
	units: SupportUnitLike[];
	rows: RowLike[];
};

const fx = (id: string, side: "guide" | "user") =>
	`tests/fixtures/${id}/${side}.txt`;
const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(fx(id, side), "utf8"));

const SPARK_SUPPORTS = new Set([
	"Pierce III",
	"Rapid Casting II",
	"Prolonged Duration II",
	"Sione's Temper",
	"Trickster's Shard",
	"Efficiency II",
	"Mobility",
	"Ricochet II",
]);

function sparkSwapUnits(r: ReportLike): SupportUnitLike[] {
	const anchor = r.units.find(
		(u) => u.kind === "support" && u.name === "Trickster's Shard",
	);
	if (!anchor) return [];
	return r.units.filter(
		(u) =>
			u.kind === "support" &&
			u.groupKey === anchor.groupKey &&
			u.groupOccurrence === anchor.groupOccurrence &&
			SPARK_SUPPORTS.has(u.name ?? ""),
	);
}

describe.skipIf(!existsSync(fx("F7", "user")) || !existsSync(fx("F5", "user")))(
	"Blind-spot loop gap 1: ambiguous support set swap & illegal rows (R-08)",
	() => {
		afterAll(async () => {
			await shutdownReportHost();
		});

		test("[R-08] F7 Spark 4-for-4 support set swap is one loop unit, dpsPct -10.26 ± 0.01, ehpPct 0", async () => {
			const r = (await fixtureReport("F7")) as unknown as ReportLike;
			expect(r.dpsStat).toBe("CombinedDPS");
			const members = sparkSwapUnits(r);
			expect(members).toHaveLength(8);
			const setKeys = new Set(members.map((u) => u.setKey));
			expect(setKeys.size).toBe(1);
			const [onlyKey] = setKeys;
			expect(typeof onlyKey).toBe("string");
			expect((onlyKey ?? "").length).toBeGreaterThan(0);
			for (const u of members) {
				expect(u.measuredBy, u.name).toBe("loop");
				expect(
					Math.abs((u.dpsPct ?? Number.NaN) - -10.257),
					u.name,
				).toBeLessThan(0.01);
				expect(u.ehpPct, u.name).toBe(0);
			}
		}, 300_000);

		test("[R-08] F5 Compare support row adding past the 5-support socket limit is flagged illegal", async () => {
			const r = (await fixtureReport("F5")) as unknown as ReportLike;
			const row = r.rows.find((x) => x.key === "support:3:Rageforged II");
			expect(row).toBeDefined();
			expect(row?.illegal).toBe(true);
			expect(Math.abs((row?.dpsPercent ?? Number.NaN) - 35.5099)).toBeLessThan(
				0.01,
			);
		}, 300_000);

		test.skipIf(!WEEKLY)(
			"[R-08] [weekly] F7 Spark set swap is order-independent",
			async () => {
				const fwd = (await fixtureReport("F7")) as unknown as ReportLike;
				const host = new EngineHost();
				try {
					const rev = (await compareReport(
						host,
						xmlOf("F7", "guide"),
						xmlOf("F7", "user"),
						{ loopOrder: "reversed" },
					)) as unknown as ReportLike;
					const pick = (r: ReportLike) =>
						sparkSwapUnits(r)
							.filter((u) => u.measuredBy === "loop")
							.map((u) => [u.name, u.dpsPct, u.ehpPct, u.setKey]);
					expect(pick(fwd)).toHaveLength(8);
					expect(pick(rev)).toEqual(pick(fwd));
				} finally {
					await host.shutdown();
				}
			},
			600_000,
		);
	},
);
