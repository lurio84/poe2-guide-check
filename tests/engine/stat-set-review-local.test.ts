import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09l, local pair only (codes stay out of git): the F6 holdout pair, both on Supercharged Slam.
// Point POE2GC_F6_DIR at the folder holding its guide.txt and user.txt. Probe 2026-12-09 (PoB2
// 601768b, pinnacle-boss, realistic config): guide saved stat set 2 (Aftershock), user not saved
// (Impact); the user's TotalDPS is 190,233.40225349 under both sets, equal to the last bit, so there
// is no stat set row. The R-09k stage row (+16.07 %) is unaffected. Written by Claude (calc ID:
// target test not by the implementer).
type StatSetReading = {
	skillId: string;
	saved: number | null;
	effective: number;
	labels: string[];
};
type Report = {
	mainSkill: {
		guide: { statSet?: StatSetReading };
		user: { statSet?: StatSetReading };
	};
	profiles: {
		realistic: {
			guide: { CombinedDPS: number };
			user: { CombinedDPS: number };
		};
	};
	stageReview?: { dpsPercent: number };
	statSetReview?: unknown;
};
const DIR = process.env.POE2GC_F6_DIR ?? "";
const here = DIR !== "" && existsSync(join(DIR, "user.txt"));
const code = (side: string) =>
	decodeShareCode(readFileSync(join(DIR, `${side}.txt`), "utf8").trim());

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
});

describe("[local] saved stat sets on the F6 pair", () => {
	test.skipIf(!here)(
		"[local] F6: Impact vs Aftershock moves no DPS, so no stat set row; the stage row stays +16.1 % (R-09l)",
		async () => {
			engine = new EngineHost();
			const c = (await compareReport(engine, code("guide"), code("user"), {
				preset: "pinnacle-boss",
			})) as unknown as Report;
			const labels = ["Impact", "Aftershock"];
			expect(c.mainSkill.guide.statSet).toEqual({
				skillId: "SuperchargedSlamPlayer",
				saved: 2,
				effective: 2,
				labels,
			});
			expect(c.mainSkill.user.statSet).toEqual({
				skillId: "SuperchargedSlamPlayer",
				saved: null,
				effective: 1,
				labels,
			});
			expect(c.statSetReview).toBeUndefined();
			expect(c.stageReview?.dpsPercent).toBeCloseTo(16.07, 1);
			expect(Math.round(c.profiles.realistic.guide.CombinedDPS)).toBe(810840);
			expect(Math.round(c.profiles.realistic.user.CombinedDPS)).toBe(193461);
		},
		900_000,
	);
});
