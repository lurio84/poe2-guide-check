import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { stagePairGuide, stagePairUser } from "./_synthetic-stage.ts";

// R-09k on committed fixtures, so CI runs the Lua half (the F6 test next door needs local-only codes).
// The synthetic stage pair of tests/engine/_synthetic-stage.ts (built in-test from F4 since 2026-12-21; was
// the committed 0.5 tests/fixtures/unit/stage-pair/): Supercharged Slam on both sides, the guide saving
// skillStageCount 3, the user none.

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
});

describe("saved skill stages on the synthetic stage pair", () => {
	test("[R-09k] synthetic stage pair: review row for the user at the guide's stage 3, no ranked row or realistic number changed", async () => {
		engine = new EngineHost();
		const guide = stagePairGuide();
		const user = stagePairUser();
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

		// The measurement is restored: ranked rows and the realistic numbers are the same as in the run
		// that never measured a stage. On the F4-based pair (probe 2026-12-21) the control is neutral for
		// both sides: neither realistic config moves with the guide's saved stage (on the 0.5 F2-based pair,
		// Chill and Ignite uptime did on the guide side), so every row is identical.
		type Cfg = {
			realisticConfig?: Record<string, { values: Record<string, unknown> }>;
		};
		const cfgOf = (r: CompareReport, side: string) =>
			(r as unknown as Cfg).realisticConfig?.[side]?.values ?? {};
		const changed = (a: Record<string, unknown>, b: Record<string, unknown>) =>
			[...new Set([...Object.keys(a), ...Object.keys(b)])]
				.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
				.sort();
		expect(Object.keys(cfgOf(c, "guide")).length).toBeGreaterThan(0);
		expect(changed(cfgOf(c, "guide"), cfgOf(control, "guide"))).toEqual([]);
		expect(changed(cfgOf(c, "user"), cfgOf(control, "user"))).toEqual([]);
		expect(c.rows).toEqual(control.rows);
		// 88 until R-09x: the guide's Poisoned box is off now, as the user's is, so its row (0 %) is gone.
		expect(c.rows.length).toBe(87);
		expect(c.profiles?.realistic.user).toEqual(
			control.profiles?.realistic.user,
		);
		expect(c.mainSkill.user).toEqual(control.mainSkill.user);
		expect(c.profiles?.realistic.user.CombinedDPS).toBeGreaterThan(0);
	}, 900_000);
});
