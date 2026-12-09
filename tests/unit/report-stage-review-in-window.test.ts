import { describe, expect, test } from "vitest";
import * as report from "../../src/compare/report.ts";
import type {
	DpsStat,
	MainSkill,
	StageReview,
} from "../../src/compare/types.ts";

// R-09k review (2026-12-09, same pattern as R-09l's fix in 7694ff1): the realistic-config window can
// move PoB's main skill (clearing customMods can disable an item-granted skill earlier in
// socketGroupList, CalcSetup.lua:2096, PoB2 601768b). The skillStage mutate and the row must come
// from the user's main skill read inside the window, not from the reading taken before it. Target
// test written by Claude: `test.fails` until the fix lands. `measureStageReview` is reached through
// the module namespace so this file typechecks before it is exported. All values synthetic.

type StageGem = { index: number; inFullDPS: boolean; skillId?: string };
type Main = Omit<MainSkill, "stageGem"> & { stageGem?: StageGem };
type Measure = (
	engine: unknown,
	userId: number,
	guideMain: Main,
	userMain: Main,
	dpsStat: DpsStat,
) => Promise<StageReview | undefined>;

const SLAM = "Supercharged Slam";
const SLAM_ID = "SuperchargedSlamPlayer";
function main(
	group: number,
	stage: MainSkill["stage"],
	stageGem: StageGem | undefined,
	TotalDPS = 0,
): Main {
	return {
		group,
		gem: SLAM,
		CombinedDPS: TotalDPS,
		FullDPS: TotalDPS,
		TotalDPS,
		minion: null,
		...(stage ? { stage } : {}),
		...(stageGem ? { stageGem } : {}),
	};
}

describe("R-09k review: in-window target", () => {
	test.fails("[R-09k] the skillStage mutate and the row come from the user's main skill read inside the config window", async () => {
		const measure = (report as unknown as Record<string, unknown>)
			.measureStageReview as Measure;
		expect(typeof measure).toBe("function");
		const guide = main(9, { saved: 3, effective: 3, max: 3 }, undefined);
		// Read before the window: group 10, gem 1, stage 1.
		const outside = main(
			10,
			{ saved: null, effective: 1, max: 3 },
			{ index: 1, inFullDPS: true, skillId: SLAM_ID },
			100,
		);
		// Inside the window PoB's main skill moved: group 12, gem 2, stage 2.
		const inside = main(
			12,
			{ saved: 2, effective: 2, max: 3 },
			{ index: 2, inFullDPS: true, skillId: SLAM_ID },
			200,
		);
		const after = { ...inside, TotalDPS: 250 };
		const calls: { method: string; params: Record<string, unknown> }[] = [];
		let mutated = false;
		const engine = {
			async call(method: string, params: Record<string, unknown>) {
				calls.push({ method, params });
				if (method === "mainSkill") return mutated ? after : inside;
				if (method === "mutate") {
					mutated = true;
					return { token: 7 };
				}
				if (method === "restore") {
					mutated = false;
					return {};
				}
				throw new Error(`unexpected ${method}`);
			},
		};
		const row = await measure(engine, 1, guide, outside, "TotalDPS");
		const mutate = calls.find((c) => c.method === "mutate");
		expect(mutate?.params).toEqual({
			buildId: 1,
			kind: "skillStage",
			group: 12,
			index: 2,
			stage: 3,
			skillId: SLAM_ID,
		});
		expect(calls.some((c) => c.method === "restore")).toBe(true);
		expect(row?.user).toEqual(inside.stage);
		expect(row?.measuredStage).toBe(3);
		expect(row?.dps).toBe(50);
		expect(row?.dpsPercent).toBeCloseTo(25, 10);
	});
});
