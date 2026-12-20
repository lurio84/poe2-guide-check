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

// R-09c1 (spec/R-09.md): expected numbers from the agy engine probe of 2026-12-02 (PoB2 601768b).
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
const has = ["F2", "F3"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);

describe.skipIf(!has)("report profiles (R-09)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});
	const run = async (f: FixtureId, preset?: "pinnacle-boss" | "mapping") =>
		(await fixtureReport(f, preset)) as unknown as WithProfiles;

	test("[R-09] F2 pinnacle: guideConfig > realistic >= pobDefault, probe numbers, customMods flagged", async () => {
		const r = await run("F2", "pinnacle-boss");
		expect(r.basis.preset).toBe("pinnacle-boss");
		const p = r.profiles as Profiles;
		// Probed at 868135a (2026-12-13, the tool's report output, 1.0 data). Only guideConfig.guide (the
		// guide's own saved config) is an as-saved stat the maintainer's GUI dump also shows (CombinedDPS
		// 19,228,728.498); the realistic and pobDefault numbers are probed only. Old values at 601768b: 47310174.21, 33412761,
		// 138690, 5952363, 4890487.
		expect(p.guideConfig.guide.CombinedDPS).toBeCloseTo(17874254.25, 0); // fe64d19 (#2932 DPS + #2951 quests): was 19228728.5
		expect(p.realistic.guide.CombinedDPS).toBeCloseTo(8976519, -1); // fe64d19 (#2932 DPS + #2951 quests): was 10149487
		expect(p.realistic.guide.TotalEHP).toBeCloseTo(76655, -1); // fe64d19 (#2932 DPS + #2951 quests): was 100822; probed at 3d6df1a (868135a: 100797; PoB2 #2739, the guide's 113 Guard charm)
		expect(p.guideConfig.user.CombinedDPS).toBeCloseTo(1679481, -1); // fe64d19 (#2932 DPS + #2951 quests): was 1788568
		expect(p.realistic.user.CombinedDPS).toBeCloseTo(694109, -1); // fe64d19 (#2932 DPS + #2951 quests): was 759606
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
		).toHaveLength(4);
		expect(g?.values.usePowerCharges).toBe(true);
		expect("customMods" in (g?.values ?? {})).toBe(false);
		for (const side of ["guide", "user"] as const)
			for (const row of r.realisticConfig?.[side].rows ?? []) {
				expect(row.source.trim().length).toBeGreaterThan(0);
				expect(row.source.startsWith(",")).toBe(false);
			}
	}, 900_000);

	test("[R-09] F3 mapping: user realistic numbers; no preset leaves the report without profiles", async () => {
		// Mapping then plain on one fresh host, in this order (state-leak check), not the shared cache.
		const host = new EngineHost();
		const direct = async (preset?: "mapping") =>
			(await compareReport(
				host,
				xml("F3", "guide"),
				xml("F3", "user"),
				preset ? { preset } : undefined,
			)) as unknown as WithProfiles;
		try {
			const r = await direct("mapping");
			const p = r.profiles as Profiles;
			// Probed at 868135a (was 653558 / 95890 at 601768b), then at 3d6df1a (both moved, see the line comments); rests on a tree PoB2 truncates on load
			// (F3 user: 10 notables unallocated), which the report warns about (R-35).
			expect(p.realistic.user.CombinedDPS).toBeCloseTo(426516, -1); // probed at 3d6df1a (868135a: 373783; PoB2 #2778 Crescendo II)
			expect(p.realistic.user.TotalEHP).toBeCloseTo(49657, -1); // fe64d19 (#2951): was 71011; probed at 3d6df1a (868135a: 67508; PoB2 #2739, the user's 113 Guard charm)
			expect(r.realisticConfig?.user.values.multiplierRage).toBe(62);
			const plain = await direct();
			expect("profiles" in plain).toBe(false);
			expect(plain.basis.preset).toBe("none");
		} finally {
			await host.shutdown();
		}
	}, 900_000);
});
