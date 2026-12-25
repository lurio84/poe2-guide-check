/** R-19-level, R-17-tiny: warnings for two builds of very different size, by level or by DPS. */
import type { CompareReport } from "../compare/types.ts";
import { ratioPhrase } from "./render.ts";
import { levelForPassivePoints } from "./stage-warning.ts";

type Ratios = { dpsRatio: number | null; ehpRatio: number | null } | undefined;
type Sized = Partial<
	Pick<
		CompareReport,
		| "basis"
		| "tree"
		| "dpsStat"
		| "mainSkill"
		| "mainSkillChoice"
		| "mainSkillNotice"
	>
>;

/** assumed: a guide this many levels below the player is one for an earlier stage. */
const EARLIER_STAGE = 15;
/** assumed: from this many levels below the guide on, the level is a large part of the gap. */
const LEVEL_GAP = 25;
const TINY_DPS = 0.02;

/** The two warnings by their text, for the HTML report. */
export const LEVEL_GAP_RE =
	/^(This guide is a level|You are level|Your numbers are for level) \d+ (build and|and the guide is) /;
export const TINY_DPS_RE = / Is it the skill you play\?/;

/** R-19-level: the guide is for a much lower level than the player's, or for a much higher one. */
export function levelGapWarning(
	compare: Sized,
	ratios: Ratios,
): string | undefined {
	const guide = compare.tree?.guide;
	const user = compare.tree?.user;
	// The level of a `.build` guide is not in the file.
	if (!guide || !user || compare.basis?.guideSource === "build-file")
		return undefined;
	// R-06-auto-level: next to "Your code says level 90", the level Path of Building took is not called theirs.
	const auto = user.savedLevel !== undefined;
	// A finished tree saved at a low level is not a levelling build.
	const guideNeeds = Math.max(
		guide.level,
		levelForPassivePoints(guide.passivePoints),
	);
	if (user.level - guideNeeds >= EARLIER_STAGE)
		return `This guide is a level ${guide.level} build and ${auto ? "your numbers are for" : "you are"} level ${user.level}: it is for an earlier stage, so check for the author's later version.`;
	const behind = (ratios?.dpsRatio ?? ratios?.ehpRatio ?? 1) < 1;
	return behind && guide.level - user.level >= LEVEL_GAP
		? `${auto ? "Your numbers are for" : "You are"} level ${user.level} and the guide is level ${guide.level}: much of the gap may come from the level difference.`
		: undefined;
}

/** R-17-tiny: a main skill at next to none of the guide's DPS is often not the one the player plays. */
export function tinyDpsWarning(
	compare: Sized,
	ratios: Ratios,
): string | undefined {
	const ratio = ratios?.dpsRatio ?? null;
	const { tree, mainSkill } = compare;
	if (ratio === null || ratio >= TINY_DPS || !mainSkill) return undefined;
	// Full DPS is not that skill's own; or they said which skill it is, or another warning already asks.
	if (
		compare.dpsStat === "FullDPS" ||
		compare.mainSkillChoice ||
		compare.mainSkillNotice ||
		mainSkill.user.defaultAttack
	)
		return undefined;
	if (tree?.guide && tree.guide.level - tree.user.level >= LEVEL_GAP)
		return undefined;
	return `Your ${mainSkill.user.gem} deals ${ratioPhrase(ratio, "the guide's damage")}. Is it the skill you play? If not, select it in Path of Building and copy the code again.`;
}
