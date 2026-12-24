/** R-08-recover: the report's word on the changes it has no number for because the engine failed on them. */
import type { FailedChange } from "../compare/types.ts";

/** How the warning can be told from the others (the HTML gives it its own label). */
export const FAILED_CHANGES_RE = /^\d+ changes? could not be measured: /;

export function failedChangesWarning(
	failed: readonly FailedChange[] | undefined,
): string | undefined {
	if (!failed || failed.length === 0) return undefined;
	const one = failed.length === 1;
	return `${failed.length} ${one ? "change" : "changes"} could not be measured: Path of Building failed on ${one ? "it. It is" : "them. They are"} marked "not measured" in the checklist; the other numbers are not affected.`;
}
