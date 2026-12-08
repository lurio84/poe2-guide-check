import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { HTML_CSS } from "../../src/report/html-style.ts";

test("metric labels get their own auto column so wide values cannot overlap them", () => {
	expect(HTML_CSS).toContain(
		".metric{display:grid;grid-template-columns:auto minmax(0,1fr);",
	);
	expect(HTML_CSS).toContain("repeat(auto-fit,minmax(min(100%,190px),1fr))");
});

test("profiles table headers may wrap so the table fits its box", () => {
	expect(HTML_CSS).toContain(
		".tbl-profiles th,.tbl-profiles th.num{white-space:normal",
	);
});

test("the switched main-skill note is labelled Main skill, not Weapon sets", () => {
	const src = readFileSync("src/report/html.ts", "utf8");
	expect(src).toContain('text.startsWith("Guide main skill:") ? "Main skill"');
});
