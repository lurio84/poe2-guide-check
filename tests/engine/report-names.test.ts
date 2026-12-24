import { afterAll, describe, expect, test } from "vitest";
import { render } from "./_cards.ts";
import {
	type FixtureId,
	fixtureReport,
	shutdownReportHost,
} from "./_reports.ts";

// R-11-names (spec/R-11.md "Reader names"): what a player reads in a real report never holds an internal id.
const INTERNAL_ID = /\b[A-Z][A-Za-z]*Player(?:[A-Z][a-z]+)?\b/;
const SWAP_KEY = /\b(?:gem-set-swap|gem-swap|slotset|jewelset):/;

describe("R-11-names on the fixtures", () => {
	afterAll(shutdownReportHost);

	test.each(["F4", "F5", "F6", "F7"] as const satisfies readonly FixtureId[])(
		"[R-11] %s: no internal id in the Markdown or in the page's own text",
		async (id) => {
			const compare = await fixtureReport(id, "pinnacle-boss");
			const { md, page } = render(compare);
			const visible = page
				.replace(/<script\b[\s\S]*?<\/script>/gi, " ")
				.replace(/<[^>]+>/g, " ");
			for (const text of [md, visible]) {
				expect(INTERNAL_ID.exec(text)?.[0]).toBeUndefined();
				expect(SWAP_KEY.exec(text)?.[0]).toBeUndefined();
			}
			// The ids are still in the report: this is about display only.
			expect(JSON.stringify(compare.units)).toMatch(INTERNAL_ID);
		},
		300_000,
	);
});
