/** R-20: the warning for gems and items the pinned Path of Building 2 does not recognise. */
import type { UnrecognisedReport, UnrecognisedSide } from "../compare/types.ts";
import { loadPob2Commit, shortPob2 } from "../version.ts";

function sideParts(who: string, side: UnrecognisedSide): string[] {
	const parts: string[] = [];
	if (side.gems.length > 0) {
		parts.push(
			`${who} ${side.gems.length === 1 ? "gem" : "gems"} ${side.gems.join(", ")}`,
		);
	}
	if (side.items.length > 0) {
		parts.push(
			`${who} ${side.items.length === 1 ? "item" : "items"} ${side.items.join(", ")}`,
		);
	}
	return parts;
}

/** The R-20 warning line, or undefined when nothing is flagged. */
export function unrecognisedWarning(
	unrecognised: UnrecognisedReport | undefined,
	pin: string = loadPob2Commit(),
): string | undefined {
	if (!unrecognised) return undefined;
	const parts = [
		...sideParts("guide", unrecognised.guide),
		...sideParts("your", unrecognised.user),
	];
	if (parts.length === 0) return undefined;
	return `Path of Building 2 (pin ${shortPob2(pin)}) does not recognise: ${parts.join("; ")}. Numbers involving them are missing or wrong; the build may be from a newer game version.`;
}
