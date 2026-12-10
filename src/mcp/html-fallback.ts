import { renderHtml } from "../report/html.ts";
import type { FullReport } from "../report/render.ts";

export function tryRenderHtml(full: FullReport): {
	html?: string;
	note?: string;
} {
	try {
		return { html: renderHtml(full) };
	} catch (err) {
		const message = (err instanceof Error ? err.message : String(err))
			.replace(/\s+/g, " ")
			.trim();
		console.error("renderHtml failed:", err);
		return { note: `HTML report could not be written: ${message}` };
	}
}

export function buildCompareResponse(
	summaryText: string,
	htmlNote?: string,
): { content: { type: "text"; text: string }[] } {
	const content: { type: "text"; text: string }[] = [
		{ type: "text" as const, text: summaryText },
	];
	if (htmlNote !== undefined) {
		content.push({ type: "text" as const, text: htmlNote });
	}
	return { content };
}
