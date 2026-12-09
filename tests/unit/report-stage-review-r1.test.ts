import { describe, expect, test } from "vitest";
import {
	stageMeasureStat,
	stageMutation,
	stageReviewRequest,
} from "../../src/compare/stage-review.ts";
import type { MainSkill } from "../../src/compare/types.ts";

// R-09k review round 1: the mutated gem, the measured stat, and a target stage below 1. All values
// synthetic: no committed fixture has a multi-stage main skill.

const SLAM = "Supercharged Slam";
function main(
	group: number,
	stage: MainSkill["stage"],
	stageGem?: MainSkill["stageGem"],
): MainSkill {
	return {
		group,
		gem: SLAM,
		CombinedDPS: 0,
		FullDPS: 0,
		TotalDPS: 0,
		minion: null,
		...(stage ? { stage } : {}),
		...(stageGem ? { stageGem } : {}),
	};
}
const GUIDE = main(9, { saved: 4, effective: 4, max: 4 });

describe("R-09k review round 1", () => {
	test("[R-09k] the mutate targets the gem PoB uses as the main skill, not the first name match", () => {
		// Two same-name gems in the user's group; PoB uses the second (gemList index 2).
		const user = main(
			10,
			{ saved: null, effective: 1, max: 4 },
			{ index: 2, inFullDPS: true },
		);
		const request = stageReviewRequest(GUIDE, user);
		expect(request).not.toBeNull();
		expect(stageMutation(request as NonNullable<typeof request>, user)).toEqual(
			{
				group: 10,
				index: 2,
				stage: 4,
			},
		);
		// No located gem: no mutate (no row).
		const unlocated = main(10, { saved: null, effective: 1, max: 4 });
		expect(
			stageMutation(request as NonNullable<typeof request>, unlocated),
		).toBeNull();
	});

	test("[R-09k] FullDPS with the user's main group outside FullDPS is measured on TotalDPS", () => {
		const stage = { saved: null, effective: 1, max: 4 };
		expect(
			stageMeasureStat(
				"FullDPS",
				main(10, stage, { index: 1, inFullDPS: false }),
			),
		).toBe("TotalDPS");
		expect(
			stageMeasureStat(
				"FullDPS",
				main(10, stage, { index: 1, inFullDPS: true }),
			),
		).toBe("FullDPS");
		expect(
			stageMeasureStat(
				"TotalDPS",
				main(10, stage, { index: 1, inFullDPS: false }),
			),
		).toBe("TotalDPS");
		expect(
			stageMeasureStat("none", main(10, stage, { index: 1, inFullDPS: true })),
		).toBeNull();
	});

	test("[R-09k] a target stage below 1 gives no row (the mutate would refuse it)", () => {
		expect(
			stageReviewRequest(
				main(9, { saved: 0, effective: 0, max: 4 }),
				main(10, { saved: null, effective: 1, max: 4 }),
			),
		).toBeNull();
	});
});
