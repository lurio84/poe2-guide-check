/** R-12-text: one-line, length-capped copies of text that comes from a build. */

/** Longest set title, item, gem or slot name kept (longest seen in 263 real builds: 73). */
export const NAME_MAX = 120;
/** Longest item line, note or sentence that quotes a build name (longest seen in real builds: 253). */
export const LINE_MAX = 400;

export const LINE_BREAKS = /[\n\r\p{Zl}\p{Zp}\u0085]+/gu;
const CONTROLS = /\p{Cc}/gu;
/** Invisible formatting characters, except the two joiners some scripts and emoji need. */
const INVISIBLE = /(?!\u200c|\u200d)\p{Cf}|[\u{e0100}-\u{e01ef}]/gu;
const UNCLEAN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|[\u{e0100}-\u{e01ef}]/u;

/**
 * `text` on one line and at most `max` characters: a line break becomes " / ", any other control
 * character a space, invisible formatting characters are dropped, and a longer text ends in "…".
 * Text that is already clean and short comes back unchanged.
 */
export function cleanText(text: string, max: number = NAME_MAX): string {
	if (text.length <= max && !UNCLEAN.test(text)) return text;
	const head = text.slice(0, max * 4);
	const line = head
		.replace(LINE_BREAKS, "\n")
		.replace(/^\n|\n$/g, "")
		.replaceAll("\n", " / ")
		.replace(CONTROLS, " ")
		.replace(INVISIBLE, "");
	if (line.length <= max && head.length === text.length) return line;
	return `${line.slice(0, max - 1).replace(/[\ud800-\udbff]$/, "")}…`;
}
