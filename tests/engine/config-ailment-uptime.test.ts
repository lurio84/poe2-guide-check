import { existsSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09d (spec/R-09.md): decisions from the agy probe of 2026-12-03 (main skill, pinnacle-boss).
// F2 guide Ignite: corrected 2026-12-03 after the R-09d implementer's stop-and-report: the best
// skill is the triggered Freezing Explosion (6.577 % x 2.9756 hits/s x 4 s -> 55.5 % uptime), not
// the main skill Falling Thunder (46 %), so Ignite is enabled.
type Row = { key: string; status: string };
type R = {
	realisticConfig: {
		guide: { values: Record<string, unknown>; rows: Row[] };
		user: { values: Record<string, unknown>; rows: Row[] };
	};
};
const has = ["F1", "F2"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);
const status = (rows: Row[], key: string) =>
	rows.find((r) => r.key === key)?.status;

describe.skipIf(!has)("ailment uptime on fixtures (R-09d)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});

	test("[R-09] F2 guide: Shock enabled (Falling Thunder 69 %), Ignite enabled (Falling Thunder 100 %)", async () => {
		const r = (await fixtureReport("F2", "pinnacle-boss")) as unknown as R;
		const g = r.realisticConfig.guide;
		expect(g.values.conditionEnemyShocked).toBe(true);
		expect(g.values.conditionEnemyIgnited).toBe(true);
		expect(status(g.rows, "conditionEnemyIgnited")).toBe("enabled");
		// The old "chance > 0" rule also enables Ignite; only the uptime rule names this source. PoB2 868135a
		// (1.0 data, probed): Falling Thunder's Ignite uptime is 100 %, above Freezing Explosion's (55 % at 601768b).
		expect(
			(
				g.rows.find((r) => r.key === "conditionEnemyIgnited") as {
					source?: string;
				}
			)?.source,
		).toMatch(/Ignite uptime \d+ % from Falling Thunder/);
	}, 300_000);

	test("[R-09] F1 user Frostbolt: no Shock (1.5 %), Chill enabled (100 %)", async () => {
		const r = (await fixtureReport("F1", "pinnacle-boss")) as unknown as R;
		const u = r.realisticConfig.user;
		expect("conditionEnemyShocked" in u.values).toBe(false);
		expect(u.values.conditionEnemyChilled).toBe(true);
	}, 300_000);
});
