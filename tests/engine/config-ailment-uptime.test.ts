import { existsSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09d (spec/R-09.md): decisions from the agy probe of 2026-12-03 (main skill, pinnacle-boss).
// Moved off the 0.5 fixtures F1/F2 on 2026-12-21; values from the engine probe at the current pin.
// The best skill for an ailment need not be the main skill: the F6 guide's main skill is Rend, its
// Ignite comes from Ice Strike; the F7 guide's main skill is Spark, its Shock comes from Orb of Storms.
type Row = { key: string; status: string; source?: string };
type R = {
	realisticConfig: {
		guide: { values: Record<string, unknown>; rows: Row[] };
		user: { values: Record<string, unknown>; rows: Row[] };
	};
};
const has = ["F4", "F5", "F6", "F7"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);
const status = (rows: Row[], key: string) =>
	rows.find((r) => r.key === key)?.status;
const source = (rows: Row[], key: string) =>
	rows.find((r) => r.key === key)?.source;

describe.skipIf(!has)("ailment uptime on fixtures (R-09d)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});

	test("[R-09] F7 guide: Shock enabled (Orb of Storms 100 %); F6 guide: Ignite enabled (Ice Strike 100 %)", async () => {
		const r7 = (await fixtureReport("F7", "pinnacle-boss")) as unknown as R;
		const g7 = r7.realisticConfig.guide;
		expect(g7.values.conditionEnemyShocked).toBe(true);
		expect(status(g7.rows, "conditionEnemyShocked")).toBe("enabled");
		expect(source(g7.rows, "conditionEnemyShocked")).toMatch(
			/Shock uptime \d+ % from Orb of Storms/,
		);
		const r6 = (await fixtureReport("F6", "pinnacle-boss")) as unknown as R;
		const g6 = r6.realisticConfig.guide;
		expect(g6.values.conditionEnemyIgnited).toBe(true);
		expect(status(g6.rows, "conditionEnemyIgnited")).toBe("enabled");
		// Only the uptime rule names this source: Ice Strike (100 %), not the main skill Rend.
		expect(source(g6.rows, "conditionEnemyIgnited")).toMatch(
			/Ignite uptime \d+ % from Ice Strike/,
		);
	}, 300_000);

	test("[R-09] F4 guide Thrashing Vines: no Shock (19 %, review), Chill enabled (100 %); F5 user Eviscerate: no Shock (0 %), Ignite enabled (61 %)", async () => {
		const r = (await fixtureReport("F4", "pinnacle-boss")) as unknown as R;
		const g = r.realisticConfig.guide;
		expect("conditionEnemyShocked" in g.values).toBe(false);
		expect(g.values.conditionEnemyChilled).toBe(true);
		const r5 = (await fixtureReport("F5", "pinnacle-boss")) as unknown as R;
		const u = r5.realisticConfig.user;
		expect("conditionEnemyShocked" in u.values).toBe(false);
		expect(u.values.conditionEnemyIgnited).toBe(true);
	}, 300_000);
});
