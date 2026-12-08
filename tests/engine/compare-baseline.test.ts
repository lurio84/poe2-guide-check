import { existsSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17-baseline (contracts/archive/R-17-baseline.md): ComparePowerBuilder's baseline must be the user's
// real values, not a calc contaminated by the guide's import. Expected values come from the
// engine probe of 2026-12-01 (F3: every guide skill group except Berserk/Eternal Rage leaves
// the user's main skill at its true TotalDPS, so their rows are true zeros).

type Row = {
	key: string;
	dpsPercent: number;
	ehpPercent: number;
	zero: boolean;
};

const pair = (side: "guide" | "user") => `tests/fixtures/F3/${side}.txt`;

describe.skipIf(!existsSync(pair("user")))("Compare baseline (R-17)", () => {
	const report = () => fixtureReport("F3") as Promise<{ rows: Row[] }>;

	afterAll(async () => {
		await shutdownReportHost();
	});

	test("[R-17] F3 skill groups with no effect on the main skill are zero rows", async () => {
		const r = await report();
		for (const key of ["group:1", "group:2", "group:8"]) {
			const row = r.rows.find((x) => x.key === key);
			expect(row, key).toBeDefined();
			expect(row?.zero, key).toBe(true);
		}
	}, 300_000);

	test("[R-17] F3 has no shared constant offset across nonzero rows", async () => {
		const r = await report();
		const counts = new Map<string, number>();
		for (const x of r.rows.filter((y) => !y.zero)) {
			const k = `${x.dpsPercent.toFixed(3)}|${x.ehpPercent.toFixed(3)}`;
			counts.set(k, (counts.get(k) ?? 0) + 1);
		}
		// Probe 2026-12-01: 29 rows sat exactly at -1.841 / +0.568 from the stale baseline.
		expect(Math.max(0, ...counts.values())).toBeLessThan(5);
	}, 300_000);
});
