/** R-35: the warning for saved passives Path of Building left unallocated when it loaded a build. */
import type {
	UnallocatedPassive,
	UnallocatedPassivesReport,
} from "../compare/types.ts";

function sideWarning(
	who: string,
	nodes: readonly UnallocatedPassive[],
): string | undefined {
	if (nodes.length === 0) return undefined;
	const n = nodes.length;
	return `${who}: Path of Building did not allocate ${n} of this build's passives: ${nodes.map((x) => x.name).join(", ")}. Its numbers are measured without ${n === 1 ? "it" : "them"}.`;
}

/** The R-35 warning lines, guide first then yours; empty when nothing is flagged. */
export function unallocatedWarnings(
	unallocated: UnallocatedPassivesReport | undefined,
): string[] {
	if (!unallocated) return [];
	return [
		sideWarning("Guide build", unallocated.guide),
		sideWarning("Your build", unallocated.user),
	].filter((w): w is string => w !== undefined);
}
