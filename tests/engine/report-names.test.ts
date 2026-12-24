import { afterAll, describe, expect, test } from "vitest";
import {
	headlinesOf,
	reportFactsOf,
	summarize,
} from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { CLEAN_VERSION } from "./_cards.ts";
import {
	type FixtureId,
	fixtureReport,
	shutdownReportHost,
} from "./_reports.ts";

// R-11-names (spec/R-11.md "Reader names"): what a player reads in a real report never holds an internal id.
const INTERNAL_ID = /\b[A-Z][A-Za-z]*Player(?:[A-Z][a-z]+)?\b/;
const SWAP_KEY = /\b(?:gem-set-swap|gem-swap|slotset|jewelset):/;

/** A weapon set said twice in a row, as in "Arcane Nature (weapon set 1) (weapon set 1)". */
const SET_TWICE =
	/[^"|]{0,40}\((?:guide(?:'|&#39;)s )?weapon set [123]\)\s*\((?:guide(?:'|&#39;)s )?weapon set [123]\)/;

describe("R-11-names on the fixtures", () => {
	afterAll(shutdownReportHost);

	test.each(["F4", "F5", "F6", "F7"] as const satisfies readonly FixtureId[])(
		"[R-11] %s: no internal id in the Markdown or in the page's own text, and no weapon set said twice",
		async (id) => {
			const compare = await fixtureReport(id, "pinnacle-boss");
			const full = buildFullReport(compare, CLEAN_VERSION);
			const md = renderMarkdown(full);
			const visible = renderHtml(full, NO_ART)
				.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
				.replace(/<[^>]+>/g, " ");
			for (const text of [md, visible]) {
				expect(INTERNAL_ID.exec(text)?.[0]).toBeUndefined();
				expect(SWAP_KEY.exec(text)?.[0]).toBeUndefined();
			}
			// The page whole, with the data its script fills the detail panel from.
			const mcp = summarize(compare, "x.json", {
				headlines: headlinesOf(full),
				...reportFactsOf(full),
				notice: full.notice,
			});
			for (const text of [md, renderHtml(full, NO_ART), mcp])
				expect(SET_TWICE.exec(text)?.[0]).toBeUndefined();
			// The ids are still in the report: this is about display only.
			expect(JSON.stringify(compare.units)).toMatch(INTERNAL_ID);
		},
		300_000,
	);
});
