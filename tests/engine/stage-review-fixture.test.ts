import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09k on a committed pair, so CI runs the Lua half (the F6 test next door needs local-only codes).
// tests/fixtures/unit/stage-pair/ is hand-built from F2 (guide and user): the main skill of each is
// swapped for Supercharged Slam (a multi-stage skill, max stage 3 at PoB2 601768b) and the weapon for
// a plain Felled Greatclub (Two Hand Mace). The guide saves skillStageCount 3, the user saves none.
const xml = (side: string) =>
	decodeShareCode(
		readFileSync(`tests/fixtures/unit/stage-pair/${side}.txt`, "utf8"),
	);

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
});

describe("saved skill stages on the synthetic stage pair", () => {
	test("[R-09k] stage-pair: review row for the user at the guide's stage 3, no ranked row or realistic number changed", async () => {
		engine = new EngineHost();
		const guide = xml("guide");
		const user = xml("user");
		expect(guide).toContain('skillStageCount="3"');
		expect(user).not.toContain("skillStageCount");
		// Control: same user, guide without the saved stage -> same effective stage -> no row.
		const control = (await compareReport(
			engine,
			guide.replace(/ skillStageCount="3"/, ""),
			user,
			{ preset: "pinnacle-boss" },
		)) as CompareReport;
		const c = (await compareReport(engine, guide, user, {
			preset: "pinnacle-boss",
		})) as CompareReport;

		expect(c.mainSkill.guide.gem).toBe("Supercharged Slam");
		expect(c.mainSkill.user.gem).toBe("Supercharged Slam");
		expect(c.mainSkill.guide.stage).toEqual({
			saved: 3,
			effective: 3,
			max: 3,
		});
		expect(c.mainSkill.user.stage).toEqual({
			saved: null,
			effective: 1,
			max: 3,
		});
		expect(control.stageReview).toBeUndefined();

		const s = c.stageReview;
		expect(s?.key).toBe("stage:Supercharged Slam");
		expect(s?.status).toBe("review");
		expect(s?.guide.saved).toBe(3);
		expect(s?.user.saved).toBeNull();
		expect(s?.measuredStage).toBe(3);
		expect(s?.dps).toBeGreaterThan(0);
		expect(s?.dpsPercent).toBeGreaterThan(0);
		expect(c.rows.some((r) => r.key.startsWith("stage:"))).toBe(false);

		// The measurement is restored: ranked rows and the user's realistic numbers are the same as in
		// the run that never measured a stage.
		expect(c.rows).toEqual(control.rows);
		expect(c.profiles?.realistic.user).toEqual(
			control.profiles?.realistic.user,
		);
		expect(c.mainSkill.user).toEqual(control.mainSkill.user);
		expect(c.profiles?.realistic.user.CombinedDPS).toBeGreaterThan(0);
	}, 900_000);
});
