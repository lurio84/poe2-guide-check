/** R-09l: the top warning for main skills that use different stat sets ("hits"). */
import type { StatSetReview } from "../compare/types.ts";

/** The R-09l warning line, or undefined unless the review row carries `topWarning`. */
export function statSetWarning(
	review: StatSetReview | undefined,
): string | undefined {
	if (!review?.topWarning) return undefined;
	const statWord = review.dpsStat === "AverageDamage" ? "average hit" : "DPS";
	return `The guide and your build use different hits of ${review.gem} (stat set: guide "${review.guide.label}", yours "${review.user.label}"), so the ${statWord} numbers compare different hits. Pick the same stat set as the guide in PoB to compare like for like.`;
}
