/** R-08-recover: the report's word on the changes it has no number for because the engine failed on them. */
import type { FailedChange } from "../compare/types.ts";
import { cleanText } from "../util/text.ts";

/** How the warning can be told from the others (the HTML gives it its own label). */
export const FAILED_CHANGES_RE = /^\d+ changes? could not be measured: /;

export function failedChangesWarning(
	failed: readonly FailedChange[] | undefined,
): string | undefined {
	if (!failed || failed.length === 0) return undefined;
	const one = failed.length === 1;
	return `${failed.length} ${one ? "change" : "changes"} could not be measured: Path of Building failed on ${one ? "it. It is" : "them. They are"} marked "not measured" in the checklist; the other numbers are not affected.`;
}

const SUMMARY_FAILED_CHANGES = 3;

/** What the MCP summary says of them: the warning, the total and the first few, short. The JSON report has them all. */
export function failedChangesFields(
	failed: readonly FailedChange[] | undefined,
): {
	failedChangesWarning?: string;
	failedChangesTotal?: number;
	failedChanges?: FailedChange[];
} {
	if (!failed || failed.length === 0) return {};
	return {
		failedChangesWarning: failedChangesWarning(failed),
		failedChangesTotal: failed.length,
		failedChanges: failed.slice(0, SUMMARY_FAILED_CHANGES).map((f) => ({
			id: cleanText(f.id),
			error: cleanText(f.error),
		})),
	};
}
