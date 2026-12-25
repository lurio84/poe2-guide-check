import { type FullReport, renderMarkdown } from "./render.ts";

/**
 * R-11k: the text of a build is written as text in the Markdown files. The tool's own lines hold none of the marks below
 * (497 reports of real builds come out as they went in), so a mark that is there comes from a build. This is the last
 * step of a writer, not part of `renderMarkdown`: the HTML report reads that function's output and escapes it itself.
 */

/** What Markdown reads: escapes, tags, links, emphasis, addresses, mentions, entities. `\|` is a cell's own escaped bar. */
const MARKS = /\\\||[\\<[*_~@]|\/\/|(?<=www)\.|&(?=#?\w+;)/gi;
/** The marks that count inside a code span too: a viewer may not see the span where this file does. */
const MARKS_IN_CODE = /\\(?!\|)|[<[@]|\/\/|www\./i;
/** The label the tool writes in bold: it opens a line's or a cell's text. */
const LABEL = /(?<=^\s*- |\| )\*\*[\w :'-]+\*\*/g;
const OTHER_LINE_ENDS = /[\r\v\f\u0085\u2028\u2029]+/g;

const escaped = (text: string): string =>
	text.replace(MARKS, (m) =>
		m === "\\|" ? m : m.replace(/./g, String.raw`\$&`),
	);

/** Text between the code spans; a bold label stays. */
function outsideCode(text: string): string {
	let out = "";
	let at = 0;
	for (const m of text.matchAll(LABEL)) {
		out += escaped(text.slice(at, m.index)) + m[0];
		at = m.index + m[0].length;
	}
	return out + escaped(text.slice(at));
}

function line(text: string): string {
	// A code span ends at the next run of as many backticks; a run without one is text.
	const ticks = [...text.matchAll(/`+/g)];
	let out = "";
	let at = 0;
	for (const [i, open] of ticks.entries()) {
		if (open.index < at) continue;
		let j = i + 1;
		while (j < ticks.length && ticks[j]?.[0] !== open[0]) j++;
		const close = ticks[j];
		const end = close ? close.index + close[0].length : 0;
		const span = text.slice(open.index, end);
		const isCode = close !== undefined && !MARKS_IN_CODE.test(span);
		out += outsideCode(text.slice(at, open.index));
		out += isCode ? span : open[0].replaceAll("`", "\\`");
		at = isCode ? end : open.index + open[0].length;
	}
	return out + outsideCode(text.slice(at));
}

export const textAsText = (markdown: string): string =>
	markdown.replace(OTHER_LINE_ENDS, " ").split("\n").map(line).join("\n");

/** The Markdown of a report as it goes to a file or to the browser. */
export const writtenMarkdown = (full: FullReport): string =>
	textAsText(renderMarkdown(full));
