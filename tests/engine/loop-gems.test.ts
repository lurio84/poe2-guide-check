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

// R-08-loop-gems (contracts/R-08-loop-gems.md). Expected values from the in-process probe of
// 2026-12-01 (local maintainer data, not in the repo); F3's sidebar key is TotalDPS.
// PoB2 868135a (2026-12-13): expected values re-derived outside the loop code (fresh load of the user
// XML with the swap written into it, or a direct itemEquip with the guide's item text), a method that
// reproduces the 601768b values above exactly when run at 601768b.
// F3 rests on a tree PoB2 868135a truncates on load (10 user notables), warned by the report (R-35).
// assumed: PoB does not enforce socket count (an add never makes room by itself).
// assumed: the 1:1 swap rule (the maintainer, 2026-12-01); tolerance 0.01 percentage points.

type Unit = {
	kind: string;
	op?: string;
	name?: string;
	measuredBy: string;
	reason?: string;
	note?: string;
	dpsPct?: number;
	ehpPct?: number;
	setKey?: string;
	outsideMetric?: boolean;
};
type Report = { units: Unit[]; dpsStat: string };

const fx = (id: string, side: "guide" | "user") =>
	`tests/fixtures/${id}/${side}.txt`;
const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(fx(id, side), "utf8"));

let host: EngineHost;
const report = (id: FixtureId) =>
	fixtureReport(id) as unknown as Promise<Report>;
const support = (r: Report, name: string) =>
	r.units.find(
		(u) => u.kind === "support" && u.op === "add" && u.name === name,
	);

describe.skipIf(!existsSync(fx("F3", "user")))(
	"Blind-spot loop: gems (R-08)",
	() => {
		beforeAll(() => {
			host = new EngineHost();
		});
		afterAll(async () => {
			await host.shutdown();
			await shutdownReportHost();
		});

		test("[R-08] F3 Garukhan's Resolve is one swap unit, dpsPct 32.39 ± 0.01 on TotalDPS", async () => {
			const r = await report("F3");
			expect(r.dpsStat).toBe("TotalDPS");
			const u = support(r, "Garukhan's Resolve");
			expect(u?.measuredBy).toBe("loop");
			expect(u?.note).toMatch(/^swap .+ for Garukhan's Resolve$/);
			expect(Math.abs((u?.dpsPct ?? Number.NaN) - 32.3897)).toBeLessThan(0.01); // 601768b: 38.45
		}, 300_000);

		test("[R-08] F2 Loyalty is a loop set swap unit (2 guide-only + 1 user-only supports in Spirit Vessel)", async () => {
			// PR #23 item 2 (R-08-gap-ambiguous) supersedes the old ambiguous-replacement assertion:
			// R-07 pairs F2 user group 2 with guide group 1 (guide-only Loyalty + Meat Shield II,
			// user-only Romira's Requital), which now forms one gemSupportSetSwap loop unit.
			const r = await report("F2");
			const u = r.units.find(
				(x) => x.kind === "support" && x.name === "Loyalty",
			);
			expect(u?.measuredBy).toBe("loop");
			expect(u?.setKey).toBeTruthy();
			const meatShield = r.units.find(
				(x) =>
					x.kind === "support" &&
					x.op === "add" &&
					x.name === "Meat Shield II" &&
					x.setKey === u?.setKey,
			);
			const romira = r.units.find(
				(x) =>
					x.kind === "support" &&
					x.op === "remove" &&
					x.name === "Romira's Requital" &&
					x.setKey === u?.setKey,
			);
			expect(meatShield?.measuredBy).toBe("loop");
			expect(meatShield?.setKey).toBe(u?.setKey);
			expect(meatShield?.dpsPct).toBe(u?.dpsPct);
			expect(meatShield?.ehpPct).toBe(u?.ehpPct);
			expect(romira?.measuredBy).toBe("loop");
			expect(romira?.setKey).toBe(u?.setKey);
			expect(romira?.dpsPct).toBe(u?.dpsPct);
			expect(romira?.ehpPct).toBe(u?.ehpPct);
		}, 300_000);

		test("[R-08] loop units at exactly 0/0 in a non-main group carry outsideMetric, and F1-F3 have one", async () => {
			let seen = 0;
			for (const id of ["F1", "F2", "F3"] as const) {
				const r = await report(id);
				for (const u of r.units.filter((x) => x.measuredBy === "loop")) {
					if (u.dpsPct === 0 && u.ehpPct === 0 && u.outsideMetric) seen++;
					if (u.outsideMetric)
						expect([u.dpsPct, u.ehpPct], u.name).toEqual([0, 0]);
				}
			}
			expect(seen).toBeGreaterThan(0);
		}, 900_000);

		test("[R-08] gem units restore exactly and are order-independent", async () => {
			// Restore and forward/reversed checks run inside the loop (errors on mismatch);
			// a second report on a warm host must repeat the gem numbers exactly.
			const a = await report("F3");
			const b = (await compareReport(
				host,
				xmlOf("F3", "guide"),
				xmlOf("F3", "user"),
				{ loopOrder: "reversed" },
			)) as unknown as Report;
			const gems = (x: Report) =>
				x.units
					.filter(
						(u) =>
							u.measuredBy === "loop" &&
							(u.kind === "support" || u.kind === "gem-level"),
					)
					.map((u) => [u.name, u.dpsPct, u.ehpPct]);
			expect(gems(a).length).toBeGreaterThan(0);
			expect(gems(b)).toEqual(gems(a));
		}, 600_000);
	},
);
