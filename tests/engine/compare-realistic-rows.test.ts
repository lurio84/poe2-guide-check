import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09c2 (spec/R-09.md): expected numbers from the agy engine probe of 2026-12-03 (PoB2 601768b,
// preset pinnacle-boss, both builds under their realistic profile, reset on both sides). Probed at
// 868135a (2026-12-13, the tool's report output, 1.0 data; not an independent read).
// Target tests written by Claude; `.fails` is removed only by the gate.
type R = {
	basis: { preset: string; rowsConfig?: string };
	rows: Array<{
		key: string;
		dpsPercent: number;
		ehpPercent: number;
		zero: boolean;
	}>;
};
const xml = (f: string, side: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));
const has = ["F1", "F2"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);
const row = (r: R, key: string) => {
	const found = r.rows.find((x) => x.key === key);
	expect(found, key).toBeDefined();
	return found as R["rows"][number];
};
const nonzeroConfig = (r: R) =>
	r.rows
		.filter((x) => x.key.startsWith("config:") && !x.zero)
		.map((x) => x.key);

describe.skipIf(!has)("rows under the realistic profile (R-09c2)", () => {
	let host: EngineHost;
	const hostReports = new Map<string, Promise<R>>();
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});
	const run = (f: string, preset?: "pinnacle-boss"): Promise<R> => {
		const key = preset ? `${f}:${preset}` : f;
		let p = hostReports.get(key);
		if (!p) {
			p = (
				compareReport(
					host,
					xml(f, "guide"),
					xml(f, "user"),
					preset ? { preset } : undefined,
				) as Promise<unknown> as Promise<R>
			).then(
				(res) => res,
				(err) => {
					hostReports.delete(key);
					throw err;
				},
			);
			hostReports.set(key, p);
		}
		return p;
	};

	test("[R-09] F2 pinnacle: guide config inflation leaves the rows; probe numbers", async () => {
		const r = (await fixtureReport("F2", "pinnacle-boss")) as unknown as R;
		expect(r.basis.rowsConfig).toBe("realistic");
		// Probed at 868135a: one genuine realistic-profile difference, not guide inflation: Falling Thunder's Shock
		// uptime is 69 % on the guide (enabled) and 35 % on the user (review, left unset).
		expect(nonzeroConfig(r)).toEqual(["config:conditionEnemyShocked"]);
		expect(row(r, "support:7:Minion Pact II").dpsPercent).toBeCloseTo(35.08, 1); // 601768b: 35.0
		expect(row(r, "slot:Gloves").dpsPercent).toBeCloseTo(-20.39, 1); // 601768b: -24.49
		expect(row(r, "slot:Gloves").ehpPercent).toBeCloseTo(23.2, 1); // fe64d19 (#2951): was 23.94; 601768b: 27.46
		expect(row(r, "group:10").dpsPercent).toBeCloseTo(17.73, 1); // 601768b: 17.69
	}, 300_000);

	test("[R-09] F1 pinnacle: realistic rows match the probe; genuine config diffs stay", async () => {
		// Read-only assertions: the shared pinnacle-boss report (also used by the R-11e and
		// R-08-anoint tests), so this profile run happens once per CI run.
		const r = (await fixtureReport("F1", "pinnacle-boss")) as unknown as R;
		expect(r.basis.rowsConfig).toBe("realistic");
		expect(row(r, "slot:Gloves").dpsPercent).toBeCloseTo(-26.55, 1); // 601768b: -26.98
		expect(row(r, "group:6").dpsPercent).toBeCloseTo(15.71, 1); // fe64d19 (#2951): was 15.58; 601768b: 20.19
		expect(row(r, "support:1:Cold Mastery").dpsPercent).toBeCloseTo(11.74, 1); // 601768b: 11.86
		// R-09e decision 8: the user's Flame Wall + Frostbolt adds config:flameWallAddedDamage
		// (was 4 keys, -28.24 / 19.35 / 12.74 before it). 868135a: 4 keys, config:conditionEnemyBlinded
		// is gone (Blind II became Blinding Potency, which no longer blinds, so the user's Bow Shot gives no
		// Blind uptime).
		// fe64d19 (#2951): 4 -> 1, the three nonzero config:quest rows left with the quest options;
		// flameWallAddedDamage stays.
		expect(nonzeroConfig(r)).toEqual(["config:flameWallAddedDamage"]);
	}, 300_000);

	test("[R-09] no preset after a preset run on the same host: rows equal today's report", async () => {
		// The F2 preset run must happen on this host, right before the plain run (state-leak check).
		await run("F2", "pinnacle-boss");
		const r = await run("F2");
		expect(r.basis.rowsConfig ?? "loaded").toBe("loaded");
		expect(r).toEqual(await fixtureReport("F2"));
	}, 600_000);
});
