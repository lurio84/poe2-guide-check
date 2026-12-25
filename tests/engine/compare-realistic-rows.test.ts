import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09c2 (spec/R-09.md): expected numbers probed at pin fe64d19 on 1.0 fixtures F5 and F7
// (preset pinnacle-boss, both builds under their realistic profile, reset on both sides).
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
const has = ["F5", "F7"].every((f) =>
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

	test("[R-09] F7 pinnacle: guide config inflation leaves the rows; probe numbers", async () => {
		const r = (await fixtureReport("F7", "pinnacle-boss")) as unknown as R;
		expect(r.basis.rowsConfig).toBe("realistic");
		// Probed at fe64d19 on F7: guide config inflation leaves the rows; only genuine realistic-profile
		// differences stay (user's Energy Shield share vs guide's Shock uptime).
		expect(nonzeroConfig(r)).toEqual([
			"config:conditionHaveEnergyShield",
			"config:conditionEnemyShocked",
		]);
		expect(row(r, "slot:Helmet").dpsPercent).toBeCloseTo(89.63, 1);
		expect(row(r, "slot:Gloves").dpsPercent).toBeCloseTo(-8.92, 1);
		expect(row(r, "slot:Gloves").ehpPercent).toBeCloseTo(1.24, 1);
		expect(row(r, "group:5").dpsPercent).toBeCloseTo(19.35, 1);
	}, 300_000);

	test("[R-09] F5 pinnacle: realistic rows match the probe; genuine config diffs stay", async () => {
		const r = (await fixtureReport("F5", "pinnacle-boss")) as unknown as R;
		expect(r.basis.rowsConfig).toBe("realistic");
		expect(row(r, "slot:Gloves").dpsPercent).toBeCloseTo(-2.3, 1);
		expect(row(r, "group:6").dpsPercent).toBeCloseTo(7.07, 1);
		expect(row(r, "support:3:Rageforged II").dpsPercent).toBeCloseTo(34.87, 1);
		// R-09t: the guide's Eroding Sands breaks Armour too, so conditionEnemyArmourBroken is on in both.
		expect(nonzeroConfig(r)).toEqual([]);
	}, 300_000);

	test("[R-09] no preset after a preset run on the same host: rows equal today's report", async () => {
		// The F5 preset run must happen on this host, right before the plain run (state-leak check).
		await run("F5", "pinnacle-boss");
		const r = await run("F5");
		expect(r.basis.rowsConfig ?? "loaded").toBe("loaded");
		expect(r).toEqual(await fixtureReport("F5"));
	}, 600_000);
});
