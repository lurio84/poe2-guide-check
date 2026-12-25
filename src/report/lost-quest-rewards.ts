/** R-35b: the warning for quest rewards an older Path of Building saved and the pinned one drops on load. */
import { lostSpirit } from "../compare/lost-quest-rewards.ts";
import type {
	CompareReport,
	LostQuestRewards,
	LostQuestRewardsReport,
} from "../compare/types.ts";

const MAX_CHOSEN = 3;

function sideWarning(
	who: string,
	lost: LostQuestRewards | undefined,
): string | undefined {
	if (!lost) return undefined;
	const n = lost.chosen.length;
	const over = n - MAX_CHOSEN;
	const names = [
		...lost.chosen.slice(0, MAX_CHOSEN),
		...(over > 0 ? [`${over} more`] : []),
	];
	const what = [
		...lost.fixed,
		...(n > 0
			? [`and ${n} chosen ${n === 1 ? "one" : "ones"} (${names.join("; ")})`]
			: []),
	].join("; ");
	return `${who}: an older Path of Building saved this code, and the current one drops its quest rewards: ${what}. Measured without them. A preset adds them back to both builds${n > 0 ? ", except the chosen ones" : ""}.`;
}

/** The R-35b warning lines, guide first then yours; empty when nothing was lost. */
export function lostQuestWarnings(
	lost: LostQuestRewardsReport | undefined,
): string[] {
	return [
		sideWarning("Guide build", lost?.guide),
		sideWarning("Your build", lost?.user),
	].filter((w): w is string => w !== undefined);
}

/** The sides that reserve more Spirit than they have in game: what a side lost on load is not missing there. */
export function overSpirit(
	compare: Pick<CompareReport, "spirit" | "lostQuestRewards">,
): Record<"guide" | "user", boolean> {
	const over = (side: "guide" | "user") =>
		(compare.spirit?.[side]?.unreserved ?? 0) +
			lostSpirit(compare.lostQuestRewards?.[side]) <
		0;
	return { guide: over("guide"), user: over("user") };
}
