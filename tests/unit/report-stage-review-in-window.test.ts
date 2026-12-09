import { describe, expect, test } from "vitest";
import * as report from "../../src/compare/report.ts";
import type {
	DpsStat,
	MainSkill,
	StageReview,
} from "../../src/compare/types.ts";

// R-09k review (2026-12-09, same pattern as R-09l's fix in 7694ff1): the realistic-config window can
// move PoB's main skill (clearing customMods can disable an item-granted skill earlier in
// socketGroupList, CalcSetup.lua:2096, PoB2 601768b). Whether there is a row, the skillStage mutate
// and the row must all come from the user's main skill read inside the window, never from the
// reading taken before it. `measureReviews` (R-09k then R-09l) is reached through the module
// namespace. All values synthetic.

type StageGem = { index: number; inFullDPS: boolean; skillId?: string };
type Main = Omit<MainSkill, "stageGem"> & { stageGem?: StageGem };
type Measure = (
	engine: unknown,
	userId: number,
	guideMain: Main,
	userMain: Main,
	dpsStat: DpsStat,
) => Promise<{ stageReview?: StageReview }>;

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

const GUIDE = main(9, { saved: 3, effective: 3, max: 3 }, undefined);
// Stage 1 (differs from the guide's 3): a row is due.
const MISMATCH = (group: number, index: number, TotalDPS: number) =>
	main(
		group,
		{ saved: null, effective: 1, max: 3 },
		{ index, inFullDPS: true, skillId: SLAM_ID },
		TotalDPS,
	);
// Stage 3 (same as the guide's): no row.
const MATCH = (group: number, index: number, TotalDPS: number) =>
	main(
		group,
		{ saved: 3, effective: 3, max: 3 },
		{ index, inFullDPS: true, skillId: SLAM_ID },
		TotalDPS,
	);

/** A fake engine whose `mainSkill` is `inside` before the mutate and `after` until the restore. */
async function run(outside: Main, inside: Main, after: Main) {
	const measure = (report as unknown as Record<string, unknown>)
		.measureReviews as Measure;
	expect(typeof measure).toBe("function");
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
	const { stageReview } = await measure(engine, 1, GUIDE, outside, "TotalDPS");
	return {
		row: stageReview,
		mutates: calls.filter((c) => c.method === "mutate"),
		restores: calls.filter((c) => c.method === "restore"),
	};
}

describe("R-09k review: in-window target", () => {
	test("[R-09k] the skillStage mutate and the row come from the user's main skill read inside the config window", async () => {
		// Before the window: group 10, gem 1, stage 1. Inside it PoB's main skill moved: group 12, gem 2, stage 2.
		const outside = MISMATCH(10, 1, 100);
		const inside = main(
			12,
			{ saved: 2, effective: 2, max: 3 },
			{ index: 2, inFullDPS: true, skillId: SLAM_ID },
			200,
		);
		const { row, mutates, restores } = await run(outside, inside, {
			...inside,
			TotalDPS: 250,
		});
		expect(mutates.map((c) => c.params)).toEqual([
			{
				buildId: 1,
				kind: "skillStage",
				group: 12,
				index: 2,
				stage: 3,
				skillId: SLAM_ID,
			},
		]);
		expect(restores.map((c) => c.params)).toEqual([{ buildId: 1, token: 7 }]);
		expect(row?.user).toEqual(inside.stage);
		expect(row?.measuredStage).toBe(3);
		expect(row?.dps).toBe(50);
		expect(row?.dpsPercent).toBeCloseTo(25, 10);
	});

	test("[R-09k] stages match before the window but not inside it: the row is measured from the inside reading", async () => {
		const inside = MISMATCH(12, 2, 200);
		const { row, mutates, restores } = await run(MATCH(10, 1, 100), inside, {
			...inside,
			TotalDPS: 300,
		});
		expect(mutates).toHaveLength(1);
		expect(mutates[0]?.params).toMatchObject({ group: 12, index: 2, stage: 3 });
		expect(restores.map((c) => c.params)).toEqual([{ buildId: 1, token: 7 }]);
		expect(row?.user).toEqual(inside.stage);
		expect(row?.dps).toBe(100);
		expect(row?.dpsPercent).toBeCloseTo(50, 10);
	});

	test("[R-09k] stages differ before the window but match inside it: no mutate and no row", async () => {
		const inside = MATCH(12, 2, 200);
		const { row, mutates, restores } = await run(
			MISMATCH(10, 1, 100),
			inside,
			inside,
		);
		expect(mutates).toHaveLength(0);
		expect(restores).toHaveLength(0);
		expect(row).toBeUndefined();
	});
});
