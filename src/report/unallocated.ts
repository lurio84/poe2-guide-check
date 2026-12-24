/** R-35: the warning for saved passives Path of Building left unallocated when it loaded a build. */
import type {
	UnallocatedPassive,
	UnallocatedPassivesReport,
} from "../compare/types.ts";

function sideWarning(
	who: string,
	nodes: readonly UnallocatedPassive[],
	max: number,
): string | undefined {
	if (nodes.length === 0) return undefined;
	const n = nodes.length;
	const names = nodes.slice(0, max).map((x) => x.name);
	const more = n > max ? ` and ${n - max} more` : "";
	return `${who}: Path of Building did not allocate ${n} of this build's passives: ${names.join(", ")}${more}. Its numbers are measured without ${n === 1 ? "it" : "them"}.`;
}

/** The R-35 warning lines, guide first then yours; empty when nothing is flagged. `max`: names given per side. */
export function unallocatedWarnings(
	unallocated: UnallocatedPassivesReport | undefined,
	max = Number.POSITIVE_INFINITY,
): string[] {
	if (!unallocated) return [];
	return [
		sideWarning("Guide build", unallocated.guide, max),
		sideWarning("Your build", unallocated.user, max),
	].filter((w): w is string => w !== undefined);
}
