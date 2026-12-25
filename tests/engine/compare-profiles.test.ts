import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	type FixtureId,
	fixtureReport,
	shutdownReportHost,
} from "./_reports.ts";

// R-09c1 (spec/R-09.md): expected numbers probed at pin fe64d19 (the DPS PoB2 v0.28 moved: at 60e8e7c4) on 1.0 fixtures F5 and F7.
type Totals = { CombinedDPS: number; TotalEHP: number };
type Row = { key: string; class: 1 | 3; status: string; source: string };
type Profiles = Record<
	"guideConfig" | "realistic" | "pobDefault",
	{ guide: Totals; user: Totals }
>;
type WithProfiles = {
	basis: { preset: string };
	profiles?: Profiles;
	realisticConfig?: {
		guide: { values: Record<string, unknown>; rows: Row[] };
		user: { values: Record<string, unknown>; rows: Row[] };
	};
};
const xml = (f: string, side: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));
const has = ["F5", "F7"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);

describe.skipIf(!has)("report profiles (R-09)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});
	const run = async (f: FixtureId, preset?: "pinnacle-boss" | "mapping") =>
		(await fixtureReport(f, preset)) as unknown as WithProfiles;

	test("[R-09] F7 pinnacle: guideConfig > realistic >= pobDefault, probe numbers, customMods flagged", async () => {
		const r = await run("F7", "pinnacle-boss");
		expect(r.basis.preset).toBe("pinnacle-boss");
		const p = r.profiles as Profiles;
		// Probed at fe64d19 on F7 (Ritualist Spark, 11 guide config inputs + 6 customMods lines). The guide's DPS
		// at 60e8e7c4: PoB2 #3049 counts Rathpith Globe's spell damage per 100 maximum Mana.
		expect(p.guideConfig.guide.CombinedDPS).toBeCloseTo(38397658.26, 0);
		expect(p.realistic.guide.CombinedDPS).toBeCloseTo(18084638, -1);
		expect(p.realistic.guide.TotalEHP).toBeCloseTo(46859, -1);
		expect(p.guideConfig.user.CombinedDPS).toBeCloseTo(241.91, 1);
		expect(p.realistic.user.CombinedDPS).toBeCloseTo(52.91, 1);
		for (const side of ["guide", "user"] as const) {
			expect(p.realistic[side].CombinedDPS).toBeGreaterThanOrEqual(
				p.pobDefault[side].CombinedDPS,
			);
			expect(p.realistic[side].TotalEHP).toBeGreaterThanOrEqual(
				p.pobDefault[side].TotalEHP,
			);
		}
		const g = r.realisticConfig?.guide;
		expect(
			g?.rows.filter((x) => x.key === "customMods" && x.status === "review"),
		).toHaveLength(6);
		expect(g?.values.conditionEnemyShocked).toBe(true);
		expect("customMods" in (g?.values ?? {})).toBe(false);
		for (const side of ["guide", "user"] as const)
			for (const row of r.realisticConfig?.[side].rows ?? []) {
				expect(row.source.trim().length).toBeGreaterThan(0);
				expect(row.source.startsWith(",")).toBe(false);
			}
	}, 900_000);

	test("[R-09] F5 mapping: user realistic numbers; no preset leaves the report without profiles", async () => {
		// Mapping then plain on one fresh host, in this order (state-leak check), not the shared cache.
		const host = new EngineHost();
		const direct = async (preset?: "mapping") =>
			(await compareReport(
				host,
				xml("F5", "guide"),
				xml("F5", "user"),
				preset ? { preset } : undefined,
			)) as unknown as WithProfiles;
		try {
			const r = await direct("mapping");
			const p = r.profiles as Profiles;
			// Probed at fe64d19 on F5 (Eviscerate/Pounce, 3 weapon sets). DPS holds the report's dpsStat (R-17p),
			// at 60e8e7c4: PoB2 #2995 makes Eviscerate hit with both weapons.
			expect(p.realistic.user.CombinedDPS).toBeCloseTo(154434, -1);
			expect(p.realistic.user.TotalEHP).toBeCloseTo(72458, -1);
			expect(r.realisticConfig?.user.values.multiplierRage).toBe(44);
			const plain = await direct();
			expect("profiles" in plain).toBe(false);
			expect(plain.basis.preset).toBe("none");
		} finally {
			await host.shutdown();
		}
	}, 900_000);
});
