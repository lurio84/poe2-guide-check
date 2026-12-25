/** What a change does to the build's main skill, and how a report says it (R-08-swap item 7, R-08-granted item 4). */
import type { LoopMainSkill } from "./types.ts";

export type MainSkillChange = { before: string; after: string };

function describeMainSkill(m: LoopMainSkill): string {
	const gem = m.gem || "(none)";
	return m.minion ? `${gem} (${m.minion})` : gem;
}

/** Null when the main skill, minion included, is the same or was not read. */
export function mainSkillChange(
	before: LoopMainSkill | undefined,
	after: LoopMainSkill | undefined,
): MainSkillChange | null {
	if (!before || !after) return null;
	// An empty minion name means no minion, so "X -> X" can never be flagged.
	const minion = (m: LoopMainSkill) => m.minion || null;
	if (before.gem === after.gem && minion(before) === minion(after)) return null;
	return { before: describeMainSkill(before), after: describeMainSkill(after) };
}

const FLAG = "main skill changed: ";
export const mainSkillChangeFlag = (change: MainSkillChange): string =>
	`${FLAG}${change.before} -> ${change.after}`;
export const isMainSkillChangeFlag = (flag: string): boolean =>
	flag.startsWith(FLAG);

/** R-08-weapon-pair item 7: a change that takes a pair keystone also takes the off-hand. */
export const offHandLeavesFlag = (needs: string): string =>
	`your off-hand leaves too: it needs ${needs}`;
