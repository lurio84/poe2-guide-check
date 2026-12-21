import { existsSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17-baseline (contracts/archive/R-17-baseline.md): ComparePowerBuilder's baseline must be the user's
// real values, not a calc contaminated by the guide's import. Expected values come from the
// engine probe on F5 (tree 1_0: skill groups with no effect on the user's main skill are true zeros).

type Row = {
	key: string;
	dpsPercent: number;
	ehpPercent: number;
	zero: boolean;
};

const pair = (side: "guide" | "user") => `tests/fixtures/F5/${side}.txt`;

describe.skipIf(!existsSync(pair("user")))("Compare baseline (R-17)", () => {
	const report = () => fixtureReport("F5") as Promise<{ rows: Row[] }>;

	afterAll(async () => {
		await shutdownReportHost();
	});

	test("[R-17] F5 skill groups with no effect on the main skill are zero rows", async () => {
		const r = await report();
		for (const key of ["group:1", "group:3", "group:4"]) {
			const row = r.rows.find((x) => x.key === key);
			expect(row, key).toBeDefined();
			expect(row?.zero, key).toBe(true);
		}
	}, 300_000);

	test("[R-17] F5 has no shared constant offset across nonzero rows", async () => {
		const r = await report();
		const counts = new Map<string, number>();
		for (const x of r.rows.filter((y) => !y.zero)) {
			const k = `${x.dpsPercent.toFixed(3)}|${x.ehpPercent.toFixed(3)}`;
			counts.set(k, (counts.get(k) ?? 0) + 1);
		}
		// Probed on F5: max duplicate nonzero (dps|ehp) count is 2 (no stale-baseline offset).
		expect(Math.max(0, ...counts.values())).toBeLessThan(5);
	}, 300_000);
});
