/**
 * R-09l: saved stat sets ("hits") that differ between the guide's and the user's main skill. Pure
 * decider: whether to measure the user's main gem with the guide's stat set, and the "review" row.
 */
import type {
	DpsStat,
	MainSkill,
	StatSetReading,
	StatSetReview,
	StatSetSide,
} from "./types.ts";

export type StatSetReviewRequest = {
	group: number;
	index: number;
	skillId: string;
	statSet: number;
};

/** The `|dpsPercent|` at or above which the row also raises a top warning. */
export const STAT_SET_WARNING_PERCENT = 25;

/** Below this `|dpsPercent|` the change shows as 0.0 % in the report, so there is no row. */
export const STAT_SET_MIN_PERCENT = 0.05;

/**
 * The `skillStatSet` mutate for the user's main gem, or null when there is no measurement: same gem,
 * both with stat sets of the same granted effect, different effective sets, the guide's set an
 * integer valid for the user's skill, and the gem PoB uses located (`statSetGem`). R-17o: no request
 * when the guide's main skill was switched and its gem saved no stat set.
 */
export function statSetReviewRequest(
	guide: MainSkill,
	user: MainSkill,
): StatSetReviewRequest | null {
	if (user.gem === "" || guide.gem !== user.gem) return null;
	const g = guide.statSet;
	const u = user.statSet;
	if (!g || !u || g.skillId !== u.skillId) return null;
	// R-17o: a switched guide gem that saved no stat set is not the guide's choice (aligned to the
	// user's, or PoB's default 1 when the fill could not run), so it never yields a row.
	if (guide.switchedFrom !== undefined && g.saved === null) return null;
	if (g.effective === u.effective) return null;
	if (!Number.isInteger(g.effective)) return null;
	if (g.effective < 1 || g.effective > u.labels.length) return null;
	if (!user.statSetGem) return null;
	return {
		group: user.group,
		index: user.statSetGem.index,
		skillId: u.skillId,
		statSet: g.effective,
	};
}

/**
 * The stat the row measures: the report's `dpsStat`, except FullDPS when the user's main group is
 * not in FullDPS, where the main skill's own TotalDPS is measured (as R-09k). Null for "none".
 */
export function statSetMeasureStat(
	dpsStat: DpsStat,
	user: MainSkill,
): Exclude<DpsStat, "none"> | null {
	if (dpsStat === "none") return null;
	if (dpsStat === "FullDPS" && user.statSetGem?.inFullDPS !== true)
		return "TotalDPS";
	return dpsStat;
}

function side(reading: StatSetReading | undefined): StatSetSide {
	const saved = reading?.saved ?? null;
	const effective = reading?.effective ?? 1;
	return {
		saved,
		effective,
		label: reading?.labels[effective - 1] || `stat set ${effective}`,
	};
}

/**
 * The review row, or null when the measured stat does not move or the change rounds to 0.0 %
 * (`|dpsPercent| < 0.05`; from 0 DPS any change counts). `topWarning` is set when the change is at
 * least 25 % either way, or the stat goes from 0 to something.
 */
export function statSetReviewRow(
	guide: MainSkill,
	user: MainSkill,
	dpsStat: DpsStat,
	before: number,
	after: number,
): StatSetReview | null {
	if (after === before) return null;
	const dpsPercent = before === 0 ? 0 : (after / before - 1) * 100;
	if (before !== 0 && Math.abs(dpsPercent) < STAT_SET_MIN_PERCENT) return null;
	return {
		key: `statSet:${user.gem}`,
		status: "review",
		gem: user.gem,
		guide: side(guide.statSet),
		user: side(user.statSet),
		dpsStat,
		dps: after - before,
		dpsPercent,
		topWarning:
			before === 0
				? after !== 0
				: Math.abs(dpsPercent) >= STAT_SET_WARNING_PERCENT,
	};
}
