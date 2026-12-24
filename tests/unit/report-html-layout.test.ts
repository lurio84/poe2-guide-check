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

test("phone media rules reflow the report to one column without sideways scroll", async () => {
	const { ART_CSS } = await import("../../src/report/html-art-style.ts");
	const phone = HTML_CSS.slice(HTML_CSS.indexOf("@media (max-width:640px)"));
	expect(HTML_CSS).toContain("@media (max-width:640px)");
	expect(phone).toContain(".head{grid-template-columns:minmax(0,1fr)");
	expect(phone).toContain(".list-head{position:absolute;left:-9999px}");
	expect(phone).toContain(
		".row:not([hidden]){grid-template-columns:28px 26px minmax(0,1fr) minmax(0,1fr)",
	);
	expect(phone).toContain(".vg-grid{grid-template-columns:minmax(0,1fr)}");
	expect(phone).toContain(".search-input,.search-input:focus{width:100%}");
	expect(phone).toContain(".panel{width:100vw}");
	expect(phone).toContain(".p-sides,.cmp{grid-template-columns:minmax(0,1fr)}");
	// the art layer loads after the base sheet, so its own phone block must also exist
	expect(ART_CSS).toContain("@media (max-width:640px)");
	expect(ART_CSS).toContain(
		".top-sides.with-items,.top-sides.with-gems{grid-template-columns:minmax(0,1fr)}",
	);
});

test("[R-11-html] header notes sit close together, and on a phone each profile name has its own line", () => {
	const phone = HTML_CSS.slice(HTML_CSS.indexOf("@media (max-width:640px)"));
	expect(HTML_CSS).toContain(".summary .md-p{margin:0}");
	expect(phone).toContain(
		".tbl-profiles tr{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}",
	);
	expect(phone).toMatch(
		/\.tbl-profiles td:first-child[^{]*\{grid-column:1\/-1;[^}]*white-space:nowrap/,
	);
});

test("[R-11-html] a skill card side without a gem says (none) and draws no empty socket", async () => {
	const { ART_CSS } = await import("../../src/report/html-art-style.ts");
	expect(ART_CSS).toContain(".skp-none{");
	expect(ART_CSS).not.toContain(".skp-none::before");
});
