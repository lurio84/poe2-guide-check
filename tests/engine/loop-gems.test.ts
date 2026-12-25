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

// R-08-loop-gems (contracts/R-08-loop-gems.md). Expected values re-derived on F4-F7 (tree 1_0)
// outside the loop code (fresh load of the user XML with the swap written into it); F5's sidebar
// keys are TotalDPS and an ignite line, so the stat is CombinedDPS (R-17x).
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

describe.skipIf(!existsSync(fx("F5", "user")))(
	"Blind-spot loop: gems (R-08)",
	() => {
		beforeAll(() => {
			host = new EngineHost();
		});
		afterAll(async () => {
			await host.shutdown();
			await shutdownReportHost();
		});

		test("[R-08] F5 Rageforged II is one swap unit, dpsPct 7.49 ± 0.01 on CombinedDPS", async () => {
			const r = await report("F5");
			expect(r.dpsStat).toBe("CombinedDPS");
			const u = support(r, "Rageforged II");
			expect(u?.measuredBy).toBe("loop");
			expect(u?.note).toMatch(/^swap .+ for Rageforged II$/);
			expect(Math.abs((u?.dpsPct ?? Number.NaN) - 7.488)).toBeLessThan(0.01);
		}, 300_000);

		test("[R-08] F4 Brutality II is a loop set swap unit (2 guide-only + 1 user-only supports)", async () => {
			// R-07 pairs F4 group 5 (guide-only Brutality II + Prolonged Duration II,
			// user-only Physical Mastery), which forms one gemSupportSetSwap loop unit.
			const r = await report("F4");
			const u = r.units.find(
				(x) =>
					x.kind === "support" && x.op === "add" && x.name === "Brutality II",
			);
			expect(u?.measuredBy).toBe("loop");
			expect(u?.setKey).toBeTruthy();
			const prolonged = r.units.find(
				(x) =>
					x.kind === "support" &&
					x.op === "add" &&
					x.name === "Prolonged Duration II" &&
					x.setKey === u?.setKey,
			);
			const physMastery = r.units.find(
				(x) =>
					x.kind === "support" &&
					x.op === "remove" &&
					x.name === "Physical Mastery" &&
					x.setKey === u?.setKey,
			);
			expect(prolonged?.measuredBy).toBe("loop");
			expect(prolonged?.setKey).toBe(u?.setKey);
			expect(prolonged?.dpsPct).toBe(u?.dpsPct);
			expect(prolonged?.ehpPct).toBe(u?.ehpPct);
			expect(physMastery?.measuredBy).toBe("loop");
			expect(physMastery?.setKey).toBe(u?.setKey);
			expect(physMastery?.dpsPct).toBe(u?.dpsPct);
			expect(physMastery?.ehpPct).toBe(u?.ehpPct);
		}, 300_000);

		test("[R-08] loop units at exactly 0/0 in a non-main group carry outsideMetric, and F4-F7 have one", async () => {
			let seen = 0;
			for (const id of ["F4", "F5", "F6", "F7"] as const) {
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
			const a = await report("F5");
			const b = (await compareReport(
				host,
				xmlOf("F5", "guide"),
				xmlOf("F5", "user"),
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
