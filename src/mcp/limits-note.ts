/** R-12-slots: what the tool does not measure is its own text block, so that the summary's characters stay for the comparison. */

/** In the summary, for a client that shows only the first block. */
export const LIMITS_NOTE =
	"What the tool does not measure is in the next text block and under Limits in the report (mdPath, htmlPath).";

/** The block after the summary. */
export function limitsBlock(limits: readonly string[]): string {
	return [
		"What the tool does not measure:",
		...limits.map((l) => `- ${l}`),
	].join("\n");
}
