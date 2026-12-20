import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-gap-ambiguous (contracts/R-08-gap-ambiguous.md). Expected values from the in-process probe
// of 2026-12-01 (local maintainer data, not in the repo, pin 601768b); F2's sidebar key is TotalDPS.
// PoB2 868135a (2026-12-13): expected values re-derived outside the loop code (fresh load of the user
// XML with the swap written into it, or a direct itemEquip with the guide's item text), a method that
// reproduces the 601768b values above exactly when run at 601768b.
// assumed: tolerance 0.01 percentage points; shared setKey across all member units of the set swap.
// assumed: Row.illegal: true flag name; 5-support cap per skill group.
// assumed: Compare support:7:Minion Pact II row equals probe +35.03 % TotalDPS.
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

const FALLING_THUNDER_SUPPORTS = new Set([
	"Ricochet II",
	"Minion Pact II",
	"Blindside",
	"Elemental Armament II",
]);

function fallingThunderSwapUnits(r: ReportLike): SupportUnitLike[] {
	const anchor = r.units.find(
		(u) => u.kind === "support" && u.name === "Minion Pact II",
	);
	if (!anchor) return [];
	return r.units.filter(
		(u) =>
			u.kind === "support" &&
			u.groupKey === anchor.groupKey &&
			u.groupOccurrence === anchor.groupOccurrence &&
			FALLING_THUNDER_SUPPORTS.has(u.name ?? ""),
	);
}

describe.skipIf(!existsSync(fx("F2", "user")))(
	"Blind-spot loop gap 1: ambiguous support set swap & illegal rows (R-08)",
	() => {
		afterAll(async () => {
			await shutdownReportHost();
		});

		test("[R-08] F2 Falling Thunder 2-for-2 support set swap is one loop unit, dpsPct -12.56 ± 0.01, ehpPct 0", async () => {
			const r = (await fixtureReport("F2")) as unknown as ReportLike;
			expect(r.dpsStat).toBe("TotalDPS");
			const members = fallingThunderSwapUnits(r);
			expect(members).toHaveLength(4);
			const setKeys = new Set(members.map((u) => u.setKey));
			expect(setKeys.size).toBe(1);
			const [onlyKey] = setKeys;
			expect(typeof onlyKey).toBe("string");
			expect((onlyKey ?? "").length).toBeGreaterThan(0);
			for (const u of members) {
				expect(u.measuredBy, u.name).toBe("loop");
				expect(
					Math.abs((u.dpsPct ?? Number.NaN) - -12.5579), // fe64d19 (PoB2 #2932); 3d6df1a: -12.7564; 601768b: -12.0447
					u.name,
				).toBeLessThan(0.01);
				expect(u.ehpPct, u.name).toBe(0);
			}
		}, 300_000);

		test("[R-08] F2 Compare support row adding past the 5-support socket limit is flagged illegal", async () => {
			const r = (await fixtureReport("F2")) as unknown as ReportLike;
			const row = r.rows.find((x) => x.key === "support:7:Minion Pact II");
			expect(row).toBeDefined();
			expect(row?.illegal).toBe(true);
			// fe64d19: +35.1205 (PoB2 #2932); 868135a: +35.1103 (601768b: +35.03)
			expect(Math.abs((row?.dpsPercent ?? Number.NaN) - 35.1205)).toBeLessThan(
				0.01,
			);
		}, 300_000);

		test.skipIf(!WEEKLY)(
			"[R-08] [weekly] F2 Falling Thunder set swap is order-independent",
			async () => {
				const fwd = (await fixtureReport("F2")) as unknown as ReportLike;
				const host = new EngineHost();
				try {
					const rev = (await compareReport(
						host,
						xmlOf("F2", "guide"),
						xmlOf("F2", "user"),
						{ loopOrder: "reversed" },
					)) as unknown as ReportLike;
					const pick = (r: ReportLike) =>
						fallingThunderSwapUnits(r)
							.filter((u) => u.measuredBy === "loop")
							.map((u) => [u.name, u.dpsPct, u.ehpPct, u.setKey]);
					expect(pick(fwd)).toHaveLength(4);
					expect(pick(rev)).toEqual(pick(fwd));
				} finally {
					await host.shutdown();
				}
			},
			600_000,
		);
	},
);
