import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// R-31 rule 11 (spec/R-31.md): "Was this useful?" under the report in the browser app. The answer
// logic is read from the page's own script; clicks and what is sent: browser/scripts/app-flow.mjs.

const read = (file: string) =>
	readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const page = read("browser/page/index.html");

type Next = { step: string; event: string } | null;
const feedbackNext = (() => {
	const m = /FEEDBACK:start[^\n]*\n([\s\S]*?)\/\/ FEEDBACK:end/.exec(page);
	if (!m) throw new Error("page feedback functions not found");
	return new Function(`${m[1]}\nreturn feedbackNext;`)() as (
		step: string,
		answer: string | undefined,
	) => Next;
})();

/** The events counted for a run of clicks, from the first question on. */
function eventsFor(...answers: string[]): string[] {
	let step = "ask";
	const events: string[] = [];
	for (const answer of answers) {
		const next = feedbackNext(step, answer);
		if (!next) continue;
		step = next.step;
		events.push(next.event);
	}
	return events;
}

describe("R-31 feedback buttons", () => {
	test("[R-31] each answer is one fixed event, once per report", () => {
		expect(eventsFor("yes")).toEqual(["feedback-yes"]);
		expect(eventsFor("yes", "yes", "no", "numbers")).toEqual(["feedback-yes"]);
		expect(eventsFor("no")).toEqual(["feedback-no"]);
		for (const why of ["numbers", "unclear", "missing"])
			expect(eventsFor("no", why, "missing", "yes")).toEqual([
				"feedback-no",
				`feedback-no-${why}`,
			]);
	});

	test("[R-31] an answer the step does not offer counts nothing", () => {
		expect(eventsFor("numbers", "", "toString")).toEqual([]);
		expect(eventsFor("no", "yes", "other")).toEqual(["feedback-no"]);
		expect(feedbackNext("ask", undefined)).toBeNull();
	});

	test("[R-31] the buttons and the bug-form link are the page's, never the report's", () => {
		const row = /<section class="feedback"[\s\S]*?<\/section>/.exec(page)?.[0];
		expect(row).toBeDefined();
		expect(row?.match(/data-answer="\w+"/g)).toEqual([
			'data-answer="yes"',
			'data-answer="no"',
			'data-answer="numbers"',
			'data-answer="unclear"',
			'data-answer="missing"',
		]);
		expect(row).toContain("issues/new?template=bug.yml");
		expect(row).not.toMatch(/<(input|textarea)/);
		// after the frame, and the downloaded file is the worker's HTML as it came
		expect(page.indexOf('id="feedback"')).toBeGreaterThan(
			page.indexOf('id="report"'),
		);
		expect(page).toContain("new Blob([lastReport.html]");
		expect(read("src/report/html.ts")).not.toContain("Was this useful");
	});

	test("[R-31] every place that lists what is counted names the answer", () => {
		// the short form, word for word on the page and in the README's browser section
		for (const text of [page, read("README.md")]) {
			expect(text).toContain(
				"records visits, how far you get, why a code fails and your feedback",
			);
			expect(text).toContain("Your codes never leave your browser.");
		}
		expect(read("browser/page/README.md")).toContain('"Was this useful?"');
		expect(
			read("README.md").split('answer to "Was this useful?"'),
		).toHaveLength(2); // the full list, in Privacy
	});

	test("[R-31] the privacy texts say what the host sees and what the browser keeps", () => {
		for (const file of [
			"README.md",
			"browser/page/README.md",
			"browser/page/index.html",
		]) {
			expect(read(file), file).toMatch(/GitHub[^.]* can see /);
			expect(read(file), file).not.toMatch(/nothing is stored/i);
		}
		expect(read("README.md")).toContain("in its cache for your next visit");
	});
});
