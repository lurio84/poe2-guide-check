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
	// PoB reads a stage below 1 as no stage; the mutate refuses it, so no row.
	if (stage < 1 || stage === user.stage.effective) return null;
	return { group: user.group, gem: user.gem, stage };
}

/**
 * The `skillStage` mutate for a request: the gem PoB actually uses as the user's main skill
 * (`stageGem.index`), never a name match, with the skill id the mutate checks that gem grants
 * (`stageGem.skillId`). Null when the bridge could not locate that gem.
 */
export function stageMutation(
	request: StageReviewRequest,
	user: MainSkill,
): { group: number; index: number; stage: number; skillId?: string } | null {
	if (!user.stageGem) return null;
	return {
		group: request.group,
		index: user.stageGem.index,
		stage: request.stage,
		...(user.stageGem.skillId ? { skillId: user.stageGem.skillId } : {}),
	};
}

/**
 * The stat the row measures: the report's `dpsStat`, except FullDPS when the user's main group is
 * not in FullDPS (the stage cannot move it), where the main skill's own TotalDPS is measured.
 * Null for "none" (no row).
 */
export function stageMeasureStat(
	dpsStat: DpsStat,
	user: MainSkill,
): Exclude<DpsStat, "none"> | null {
	if (dpsStat === "none") return null;
	if (dpsStat === "FullDPS" && user.stageGem?.inFullDPS !== true)
		return "TotalDPS";
	return dpsStat;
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
