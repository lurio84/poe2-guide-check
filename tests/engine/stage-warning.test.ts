import { afterAll, describe, expect, test } from "vitest";
import { STAGE_WARNING_START } from "../../src/report/stage-warning.ts";
import { render } from "./_cards.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

afterAll(shutdownReportHost);

describe("levelling-stage notice on F6", () => {
	test("[R-19] leads the Markdown warnings and the HTML attention box", async () => {
		const { md, page } = render(await fixtureReport("F6"));
		const first = md.split("\n").find((l) => l.startsWith("> "));
		expect(first).toContain(`> ⚠ ${STAGE_WARNING_START}"Level 1-6" sets`);
		expect(md.split(STAGE_WARNING_START)).toHaveLength(2);
		const box = page.slice(page.indexOf('class="attention"'));
		expect(box.slice(0, box.indexOf("</p>"))).toContain("Guide stage");
	}, 300_000);
});
