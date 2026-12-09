/**
 * R-09k: saved skill stages that differ between the guide's and the user's main skill. Pure decider:
 * whether to measure the user's main gem at the guide's stage, and the resulting "review" row.
 */
import type { DpsStat, MainSkill, StageReview } from "./types.ts";

export type StageReviewRequest = { group: number; gem: string; stage: number };

/**
 * The stage to measure the user's main gem at, or null when there is no row: the main skills must be
 * the same gem, both multi-stage, and the user's effective stage must change at
 * `min(guide.effective, user.max)`.
 */
export function stageReviewRequest(
	guide: MainSkill,
	user: MainSkill,
): StageReviewRequest | null {
	if (user.gem === "" || guide.gem !== user.gem) return null;
	if (!guide.stage || !user.stage) return null;
	const stage = Math.min(guide.stage.effective, user.stage.max);
	if (stage === user.stage.effective) return null;
	return { group: user.group, gem: user.gem, stage };
}

/** The review row: both stages and the user's `dpsStat` change at the measured stage. */
export function stageReviewRow(
	guide: MainSkill,
	user: MainSkill,
	dpsStat: DpsStat,
	before: number,
	after: number,
): StageReview {
	const guideStage = guide.stage ?? { saved: null, effective: 1, max: 1 };
	const userStage = user.stage ?? { saved: null, effective: 1, max: 1 };
	return {
		key: `stage:${user.gem}`,
		status: "review",
		gem: user.gem,
		guide: guideStage,
		user: userStage,
		measuredStage: Math.min(guideStage.effective, userStage.max),
		dpsStat,
		dps: after - before,
		dpsPercent: before === 0 ? 0 : (after / before - 1) * 100,
	};
}
