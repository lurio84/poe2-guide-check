/** R-17w: the texts about the main skill the player picked, or could pick. */
import type { CompareReport } from "../compare/types.ts";

/** Where another main skill is picked: a CLI flag or an MCP parameter; without one, in Path of Building. */
export type MainSkillPick = "cli" | "mcp";

export const MAIN_SKILL_NOTICE_START = "This report is about ";

function howToPick(name: string, pick: MainSkillPick | undefined): string {
	if (pick === "cli")
		return `To compare on ${name}, run the same command with --main-skill "${name}".`;
	if (pick === "mcp")
		return `To compare on ${name}, call compare_builds again with main_skill "${name}".`;
	return `To compare on ${name}, select it as the main skill in Path of Building (top left), copy the code again and compare again.`;
}

export function mainSkillNoticeText(
	compare: Pick<CompareReport, "mainSkillNotice">,
	pick?: MainSkillPick,
): string | undefined {
	const notice = compare.mainSkillNotice;
	if (!notice) return undefined;
	const { saved, guide, guideSaved } = notice;
	const why =
		guideSaved === undefined
			? `The guide's main skill is ${guide}, which you have too.`
			: `Path of Building shows more DPS for the guide with ${guide}, which you have too${guideSaved === saved ? "" : ` (its code was saved with ${guideSaved})`}.`;
	return `${MAIN_SKILL_NOTICE_START}${saved}, the main skill your code was saved with. ${why} ${howToPick(guide, pick)}`;
}

/** The header line of a picked skill; undefined without one, or when the code was saved with it. */
export function mainSkillChoiceLine(
	compare: Pick<CompareReport, "mainSkillChoice" | "dpsStat">,
): string | undefined {
	const choice = compare.mainSkillChoice;
	if (!choice) return undefined;
	const { group, name, saved } = choice;
	if (group === saved.group && name === saved.name) return undefined;
	const full =
		compare.dpsStat === "FullDPS"
			? " DPS is still the total of the skills ticked for Full DPS in Path of Building, whichever is the main one."
			: "";
	return `Your main skill: ${name} (your choice; your code was saved with ${saved.name}).${full}`;
}
