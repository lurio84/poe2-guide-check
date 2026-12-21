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

// R-08-loop-items (contracts/R-08-loop-items.md). Expected values re-derived on F7 (tree 1_0)
// outside the loop code (fresh load of F7/user.txt with F7/guide.txt's Ingenuity belt written into it).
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

describe.skipIf(!existsSync(fx("F7", "user")))(
	"Blind-spot loop: items (R-08)",
	() => {
		beforeAll(() => {
			host = new EngineHost();
		});
		afterAll(async () => {
			await host.shutdown();
			await shutdownReportHost();
		});

		test("[R-08] F7 Belt same-name Ingenuity is a loop unit, ehpPct -17.96 ± 0.01, dpsPct 0 ± 0.01", async () => {
			const r = await report("F7");
			const belt = r.units.find((u) => u.kind === "item" && u.slot === "Belt");
			expect(belt?.measuredBy).toBe("loop");
			expect(Math.abs((belt?.ehpPct ?? Number.NaN) - -17.9561)).toBeLessThan(
				0.01,
			);
			expect(Math.abs((belt?.dpsPct ?? Number.NaN) - 0)).toBeLessThan(0.01);
		}, 300_000);

		test("[R-08] loop numbers are identical in forward and reversed order", async () => {
			// The forward/reversed check runs inside compareReport (invariant c); a second
			// report on a warm host must also give byte-identical loop numbers.
			const a = await report("F7");
			const b = (await compareReport(
				host,
				xmlOf("F7", "guide"),
				xmlOf("F7", "user"),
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
				xml: xmlOf("F7", "user"),
				name: "user",
			});
			const before = await host.call<{ output: Record<string, number> }>(
				"calc",
				{ buildId },
			);
			await report("F7");
			const r = await host.call<{ output: Record<string, number> }>("calc", {
				buildId,
			});
			expect(r.output.TotalEHP).toBe(before.output.TotalEHP);
			expect(r.output.TotalDPS).toBe(before.output.TotalDPS);
			// The report must have used the loop at all, else this test proves nothing.
			expect(
				(await report("F7")).units.some((u) => u.measuredBy === "loop"),
			).toBe(true);
		}, 300_000);

		test("[R-08] F6 and F7 reports have no unit with reason same-name-item on an item slot", async () => {
			for (const id of ["F6", "F7"] as const) {
				const r = await report(id);
				const left = r.units.filter(
					(u) => u.kind === "item" && u.reason === "same-name-item",
				);
				expect(left, id).toEqual([]);
			}
		}, 600_000);

		test("[R-08] loopMeasure on a slot Compare also measures equals Compare's row within 1e-6", async () => {
			// Invariant d: run the loop on F7 item units Compare measured (not same-name) and check
			// both percents against their slot: rows (same scale as the rows' dpsPercent/ehpPercent).
			const r = await report("F7");
			const measured = r.units.filter(
				(u) =>
					u.kind === "item" &&
					u.measuredBy === "compare" &&
					u.guide &&
					!u.sameName,
			);
			expect(measured.length).toBeGreaterThan(0);
			const { buildId } = await host.call<{ buildId: number }>("load", {
				xml: xmlOf("F7", "user"),
				name: "user",
			});
			const res = await host.call<{
				units: { id: string; dpsPct: number; ehpPct: number }[];
			}>("loopMeasure", {
				buildId,
				xml: xmlOf("F7", "guide"),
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
