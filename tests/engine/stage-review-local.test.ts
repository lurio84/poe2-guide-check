import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09k, local pair only (codes stay out of git): the F6 holdout pair, both on Supercharged Slam.
// Point POE2GC_F6_DIR at the folder holding its guide.txt and user.txt. Probe 2026-12-09 (PoB2
// 601768b, pinnacle-boss, realistic config): guide group 9 saved stage 4 (effective 4, cap 4); user
// group 10 not saved (effective 1, cap 4); dpsStat TotalDPS; user TotalDPS 190,233.40 -> 220,807.26 at
// stage 4 (+16.07 %); realistic CombinedDPS guide 810,840 / user 193,461. Written by Claude (calc ID:
// target test not by the implementer).
type Stage = { saved: number | null; effective: number; max: number };
type Report = {
	dpsStat: string;
	mainSkill: { guide: { stage?: Stage }; user: { stage?: Stage } };
	profiles: {
		realistic: {
			guide: { CombinedDPS: number };
			user: { CombinedDPS: number };
		};
	};
	rows: { key: string }[];
	stageReview?: {
		key: string;
		status: string;
		measuredStage: number;
		dpsStat: string;
		dpsPercent: number;
	};
};
const DIR = process.env.POE2GC_F6_DIR ?? "";
const here = DIR !== "" && existsSync(join(DIR, "user.txt"));
const code = (side: string) =>
	decodeShareCode(readFileSync(join(DIR, `${side}.txt`), "utf8").trim());

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
});

describe("[local] saved skill stages on the F6 pair", () => {
	test.skipIf(!here)(
		"[local] F6: stage review row, user +16.1 % at the guide's stage 4, no number changed (R-09k)",
		async () => {
			engine = new EngineHost();
			const c = (await compareReport(engine, code("guide"), code("user"), {
				preset: "pinnacle-boss",
			})) as unknown as Report;
			expect(c.mainSkill.guide.stage).toEqual({
				saved: 4,
				effective: 4,
				max: 4,
			});
			expect(c.mainSkill.user.stage).toEqual({
				saved: null,
				effective: 1,
				max: 4,
			});
			expect(c.dpsStat).toBe("TotalDPS");
			expect(c.stageReview?.key).toBe("stage:Supercharged Slam");
			expect(c.stageReview?.status).toBe("review");
			expect(c.stageReview?.measuredStage).toBe(4);
			expect(c.stageReview?.dpsPercent).toBeCloseTo(16.07, 1);
			expect(Math.round(c.profiles.realistic.guide.CombinedDPS)).toBe(810840);
			expect(Math.round(c.profiles.realistic.user.CombinedDPS)).toBe(193461);
			expect(c.rows.some((r) => r.key.startsWith("stage:"))).toBe(false);
		},
		900_000,
	);

	test.skipIf(!here)(
		"[local] F6: skillStage mutate changes the user's stage and restore brings back the unsaved stage (R-09k)",
		async () => {
			engine ??= new EngineHost();
			const { buildId } = await engine.call<{ buildId: number }>("load", {
				xml: code("user"),
				name: "user",
			});
			type Main = { group: number; CombinedDPS: number; stage?: Stage };
			const before = await engine.call<Main>("mainSkill", { buildId });
			const { token } = await engine.call<{ token: number }>("mutate", {
				buildId,
				kind: "skillStage",
				group: before.group,
				index: 1,
				stage: 4,
			});
			const after = await engine.call<Main>("mainSkill", { buildId });
			await engine.call("restore", { buildId, token });
			const back = await engine.call<Main>("mainSkill", { buildId });
			expect(after.stage).toEqual({ saved: 4, effective: 4, max: 4 });
			// assumed: higher under the user's saved config too (the probe measured +17.7 % CombinedDPS
			// under the realistic config only).
			expect(after.CombinedDPS).toBeGreaterThan(before.CombinedDPS);
			expect(back.stage).toEqual({ saved: null, effective: 1, max: 4 });
			expect(back.CombinedDPS).toBe(before.CombinedDPS);
		},
		600_000,
	);
});
