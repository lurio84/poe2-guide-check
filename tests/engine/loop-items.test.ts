import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	type FixtureId,
	fixtureReport,
	shutdownReportHost,
} from "./_reports.ts";

// R-08-loop-items (contracts/R-08-loop-items.md). Expected values from the in-process probe of
// 2026-12-01 (local maintainer data, not in the repo), which matched the reload probe.
// PoB2 868135a (2026-12-13): expected values re-derived outside the loop code (fresh load of the user
// XML with the swap written into it, or a direct itemEquip with the guide's item text), a method that
// reproduces the 601768b values above exactly when run at 601768b.
// assumed: probe numbers equal the PoB2 GUI (Mageblood Evasion 17058 -> 31442 not yet read in GUI).
// assumed: tolerance 0.01 percentage points.

type Unit = {
	kind: string;
	slot?: string;
	sameName?: boolean;
	guide?: { text: string } | null;
	rowKeys?: string[];
	measuredBy: string;
	reason?: string;
	dpsPct?: number;
	ehpPct?: number;
};
type Row = {
	key: string;
	dpsPercent: number;
	ehpPercent: number;
	zero: boolean;
};
type Report = { units: Unit[]; rows: Row[]; dpsStat: string };

const fx = (id: string, side: "guide" | "user") =>
	`tests/fixtures/${id}/${side}.txt`;
const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(fx(id, side), "utf8"));

let host: EngineHost;
const report = (id: FixtureId) =>
	fixtureReport(id) as unknown as Promise<Report>;

describe.skipIf(!existsSync(fx("F2", "user")))(
	"Blind-spot loop: items (R-08)",
	() => {
		beforeAll(() => {
			host = new EngineHost();
		});
		afterAll(async () => {
			await host.shutdown();
			await shutdownReportHost();
		});

		test("[R-08] F2 Belt same-name Mageblood is a loop unit, ehpPct 67.95 ± 0.01, dpsPct 20.96 ± 0.01", async () => {
			const r = await report("F2");
			const belt = r.units.find((u) => u.kind === "item" && u.slot === "Belt");
			expect(belt?.measuredBy).toBe("loop");
			expect(Math.abs((belt?.ehpPct ?? Number.NaN) - 67.9492)).toBeLessThan(
				0.01,
			); // fe64d19 (#2951): was 60.3871; 601768b: 67.361
			// 868135a (1.0 data): the guide's Mageblood now moves DPS too (601768b: exactly 0).
			expect(Math.abs((belt?.dpsPct ?? Number.NaN) - 20.9586)).toBeLessThan(
				0.01,
			);
		}, 300_000);

		test("[R-08] loop numbers are identical in forward and reversed order", async () => {
			// The forward/reversed check runs inside compareReport (invariant c); a second
			// report on a warm host must also give byte-identical loop numbers.
			const a = await report("F2");
			const b = (await compareReport(
				host,
				xmlOf("F2", "guide"),
				xmlOf("F2", "user"),
				{ loopOrder: "reversed" },
			)) as unknown as Report;
			const loops = (x: Report) =>
				x.units
					.filter((u) => u.measuredBy === "loop")
					.map((u) => [u.dpsPct, u.ehpPct]);
			expect(loops(a).length).toBeGreaterThan(0);
			expect(loops(b)).toEqual(loops(a));
		}, 600_000);

		test("[R-08] loopMeasure leaves the user build's outputs unchanged", async () => {
			const { buildId } = await host.call<{ buildId: number }>("load", {
				xml: xmlOf("F2", "user"),
				name: "user",
			});
			const before = await host.call<{ output: Record<string, number> }>(
				"calc",
				{ buildId },
			);
			await report("F2");
			const r = await host.call<{ output: Record<string, number> }>("calc", {
				buildId,
			});
			expect(r.output.TotalEHP).toBe(before.output.TotalEHP);
			expect(r.output.TotalDPS).toBe(before.output.TotalDPS);
			// The report must have used the loop at all, else this test proves nothing.
			expect(
				(await report("F2")).units.some((u) => u.measuredBy === "loop"),
			).toBe(true);
		}, 300_000);

		test("[R-08] F2 and F3 reports have no unit with reason same-name-item on an item slot", async () => {
			for (const id of ["F2", "F3"] as const) {
				const r = await report(id);
				const left = r.units.filter(
					(u) => u.kind === "item" && u.reason === "same-name-item",
				);
				expect(left, id).toEqual([]);
			}
		}, 600_000);

		test("[R-08] loopMeasure on a slot Compare also measures equals Compare's row within 1e-6", async () => {
			// Invariant d: run the loop on F2 item units Compare measured (not same-name) and check
			// both percents against their slot: rows (same scale as the rows' dpsPercent/ehpPercent).
			const r = await report("F2");
			const measured = r.units.filter(
				(u) =>
					u.kind === "item" &&
					u.measuredBy === "compare" &&
					u.guide &&
					!u.sameName,
			);
			expect(measured.length).toBeGreaterThan(0);
			const { buildId } = await host.call<{ buildId: number }>("load", {
				xml: xmlOf("F2", "user"),
				name: "user",
			});
			const res = await host.call<{
				units: { id: string; dpsPct: number; ehpPct: number }[];
			}>("loopMeasure", {
				buildId,
				xml: xmlOf("F2", "guide"),
				stat: r.dpsStat,
				units: measured.map((u) => ({
					id: `slot:${u.slot}`,
					kind: "item",
					slot: u.slot,
					guideText: u.guide?.text,
				})),
			});
			for (const m of res.units) {
				const row = r.rows.find((x) => x.key === m.id);
				expect(row, m.id).toBeDefined();
				expect(
					Math.abs(m.dpsPct - (row?.dpsPercent ?? Number.NaN)),
					m.id,
				).toBeLessThan(1e-6);
				expect(
					Math.abs(m.ehpPct - (row?.ehpPercent ?? Number.NaN)),
					m.id,
				).toBeLessThan(1e-6);
			}
		}, 300_000);
	},
);
