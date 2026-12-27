import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { HTML_CSS } from "../../src/report/html-style.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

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

test("[R-11-html] on a tablet the flags go under the name, which gets their column", () => {
	const at = HTML_CSS.indexOf(
		"@media (min-width:641px) and (max-width:1100px){",
	);
	expect(at).toBeGreaterThan(-1);
	const tablet = HTML_CSS.slice(at, HTML_CSS.indexOf("/* phone"));
	expect(tablet).toContain(
		"grid-template-columns:28px 26px minmax(0,1fr) 122px 78px 74px 70px",
	);
	expect(tablet).toContain(".row>.c-flags{grid-column:3/-1;grid-row:2");
});

test("[R-11-html] the panel's DPS and EHP labels share a line when one value is text; a row's name is centred on its numbers", async () => {
	const { ART_CSS } = await import("../../src/report/html-art-style.ts");
	expect(HTML_CSS).toContain(".p-metrics{align-items:stretch}");
	expect(HTML_CSS).toMatch(
		/\.p-metrics \.metric\{[^}]*grid-template-rows:auto 1fr auto/,
	);
	expect(ART_CSS).not.toContain("grid-row:1/span 2");
});

test("[R-11-html] headings never skip a level, and all text sits in a landmark", () => {
	const row = (key: string, name: string, dpsPercent: number) => ({
		key,
		name,
		category: "Item",
		dpsPercent,
		ehpPercent: 0,
	});
	const pair = {
		guide: { CombinedDPS: 2, TotalEHP: 2 },
		user: { CombinedDPS: 1, TotalEHP: 1 },
	};
	const compare = {
		basis: {
			config: "each build's own active set",
			preset: "mapping",
			rowsConfig: "realistic",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
			user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units: [],
		profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
		realisticConfig: {
			guide: {
				rows: [
					{ key: "conditionLowLife", status: "review", source: "Low Life" },
				],
			},
			user: { rows: [] },
		},
		rows: [row("slot:Belt", "Belt A", 9), row("slot:Boots", "Boots A", -9)],
		unmappedRows: [],
	} as unknown as CompareReport;
	const version: VersionCheck = {
		tree: { guide: "1", user: "1", same: true },
		target: { guide: "1", user: "1", same: true },
		ok: true,
		warnings: [],
	};
	const full = buildFullReport(compare, version);
	const html = renderHtml(
		{ ...full, tool: { version: "1.0.0", pob2Commit: "abc1234" } },
		NO_ART,
	);
	const body = html.slice(html.indexOf("<body"), html.indexOf("<script"));
	const levels = [...body.matchAll(/<h([1-6])/g)].map((m) => Number(m[1]));
	expect(levels[0]).toBe(1);
	expect(levels.filter((l) => l === 3).length).toBeGreaterThan(1);
	for (let i = 1; i < levels.length; i++)
		expect(
			(levels[i] as number) - (levels[i - 1] as number),
		).toBeLessThanOrEqual(1);
	expect(body).toContain("Realistic config rules</h3>");
	// a number stays with its "%" at a line end
	expect(body).toContain('s version <span class="nw">(+9.0 %</span> DPS)');
	const foot = body.slice(body.indexOf("<footer>"), body.indexOf("</footer>"));
	expect(foot).toContain("help-line");
	expect(foot).toContain("tool-footer");
	// the visible words of a control are its accessible name
	expect(body).toContain(
		'<button type="button" class="p-close">Close <kbd>Esc</kbd></button>',
	);
});

test("[R-11-html] small text keeps a contrast of 4.5 on the lightest background it is drawn on", async () => {
	const { ART_CSS } = await import("../../src/report/html-art-style.ts");
	const channel = (v: number) =>
		v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
	const luminance = (hex: string) => {
		const n = Number.parseInt(hex.slice(1), 16);
		return (
			0.2126 * channel(n >> 16) +
			0.7152 * channel((n >> 8) & 255) +
			0.0722 * channel(n & 255)
		);
	};
	const color = (css: string, re: RegExp) => re.exec(css)?.[1] ?? "#000000";
	// backgrounds: grey with the luminance measured on F4-F7 screenshots (2026-12-24)
	for (const [what, hex, background] of [
		["loss", color(HTML_CSS, /--loss:(#\w{6})/), "#212121"],
		["rank", color(ART_CSS, /\.c-rank\{[^}]*color:(#\w{6})/), "#212121"],
		["Verdict:", color(HTML_CSS, /\.verdict-k\{color:(#\w{6})/), "#2A2A2A"],
		["slot", color(ART_CSS, /\.tt-slot\{[^}]*color:(#\w{6})/), "#0A0A0A"],
	] as const)
		expect(
			(luminance(hex) + 0.05) / (luminance(background) + 0.05),
			`${what} ${hex}`,
		).toBeGreaterThanOrEqual(4.5);
});

test("[R-11-html] supports without their skill hang from no line, and a card's number never wraps", async () => {
	const { ART_CSS } = await import("../../src/report/html-art-style.ts");
	expect(ART_CSS).toContain(".skp:not(:has(.act)) .sup::before{content:none}");
	expect(HTML_CSS).toMatch(/\.vc-label>\.top-rank\{flex:none/);
	// a remark's text sits right under its label
	expect(HTML_CSS.indexOf(".cfg-sides .side.side-wide{gap:0}")).toBeGreaterThan(
		HTML_CSS.indexOf(".cfg-sides .side{"),
	);
});

test("[R-11-html] a gem card with no active skill draws its supports large, on screen only, both boxes equal", async () => {
	const { ART_CSS } = await import("../../src/report/html-art-style.ts");
	const card = ".top-sides.with-gems:not(:has(.act))";
	// paper has no gem art, so its list of names stays
	const screen = ART_CSS.slice(ART_CSS.indexOf("@media screen{"));
	expect(screen).toContain(
		`${card} .gside>.side-v.skp{display:flex;flex-flow:row wrap;`,
	);
	expect(screen).toContain(`${card} .gx.sup:only-child .gi,`);
	// stacked on a phone, the two boxes still share one height
	expect(ART_CSS).toContain(`${card}{grid-template-rows:1fr 1fr}`);
});
