import { renderHtml } from "../report/html.ts";
import type { FullReport } from "../report/render.ts";
import { clientMessage } from "../util/client-error.ts";

export function tryRenderHtml(full: FullReport): {
	html?: string;
	note?: string;
} {
	try {
		return { html: renderHtml(full) };
	} catch (err) {
		console.error("renderHtml failed:", err);
		return { note: `HTML report could not be written: ${clientMessage(err)}` };
	}
}

export function buildCompareResponse(
	summaryText: string,
	htmlNote?: string,
	limitsText?: string,
): { content: { type: "text"; text: string }[] } {
	const content: { type: "text"; text: string }[] = [
		{ type: "text" as const, text: summaryText },
	];
	if (limitsText !== undefined) {
		content.push({ type: "text" as const, text: limitsText });
	}
	if (htmlNote !== undefined) {
		content.push({ type: "text" as const, text: htmlNote });
	}
	return { content };
}
