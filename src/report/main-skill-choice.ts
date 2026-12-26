/** R-17w: the texts about the main skill the player picked, or could pick. */
import type { CompareReport } from "../compare/types.ts";

/** Where another main skill is picked: a CLI flag, an MCP parameter or the browser app's list; without one, in Path of Building. */
export type MainSkillPick = "cli" | "mcp" | "app";

export const MAIN_SKILL_NOTICE_START = "This report is about ";

function howToPick(name: string, pick: MainSkillPick | undefined): string {
	if (pick === "cli")
		return `To compare it, run the same command with --main-skill "${name}".`;
	if (pick === "mcp")
		return `To compare it, call compare_builds again with main_skill "${name}".`;
	if (pick === "app")
		return `To compare it, pick it under "Main skill" on the Guide Check page.`;
	return `To compare ${name}, select it as the main skill in Path of Building (top left), then copy the code and compare again.`;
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
			: `Path of Building shows more DPS for the guide with ${guide}, which you have too${guideSaved === saved ? "" : ` (the guide's code was saved with ${guideSaved})`}.`;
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
		compare.dpsStat === "FullDPS" ? " DPS is still your Full DPS total." : "";
	return `Your main skill: ${name} (your choice; the code was saved with ${saved.name || "no main skill selected"}).${full}`;
}
