import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { shortWarning } from "../../src/report/first-screen-words.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-html target tests (written by Claude, 2026-12-07). The HTML report is a view of the same
// FullReport as report.md: nothing in the Markdown may be dropped, misattributed or hidden.

const HTML_MODULE = "../../src/report/html.ts";
type RenderHtml = (full: ReturnType<typeof buildFullReport>) => string;
async function loadRenderHtml(): Promise<RenderHtml> {
	const mod = (await import(/* @vite-ignore */ HTML_MODULE)) as {
		renderHtml: RenderHtml;
	};
	return mod.renderHtml;
}

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_3", same: false },
	target: { guide: "0_4", user: "0_3", same: false },
	ok: false,
	warnings: [
		"Passive tree version differs: guide 0_4, yours 0_3",
		"Target game version differs: guide 0_4, yours 0_3",
	],
};

const EVIL = `Evil <script>alert(1)</script></script><img src=x onerror=alert(2)> "q" & 'a'`;

function row(o: Partial<Row> & { key: string }): Row {
	return {
		category: "Tree",
		name: `Name ${o.key}`,
		dps: 0,
		dpsPercent: 0,
		ehp: 0,
		ehpPercent: 0,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
		...o,
	};
}

const rows: Row[] = [
	row({
		key: "tree:1",
		name: "Heavy Buffer",
		dps: 5000,
		dpsPercent: 4.2,
		perPoint: 2500,
	}),
	row({
		key: "item:Ring 1",
		category: "Item",
		name: "Ring 1",
		dps: -3000,
		dpsPercent: -2.5,
		ehp: 900,
		ehpPercent: 1.1,
		ambiguous: true,
	}),
	row({
		key: "support:Spark:Elemental Focus",
		category: "Support",
		name: "Elemental Focus",
		dps: 8000,
		dpsPercent: 6.7,
		illegal: true,
	}),
	row({
		key: "item:Amulet",
		category: "Item",
		name: EVIL,
		ehp: -1200,
		ehpPercent: -3.4,
	}),
];

const compare = {
	basis: {
		config: "each build's own active set",
		preset: "pinnacle-boss",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: {
		guide: {
			group: 1,
			gem: "Spark",
			CombinedDPS: 120000,
			FullDPS: 0,
			TotalDPS: 120000,
		},
		user: {
			group: 1,
			gem: "Spark",
			CombinedDPS: 95000,
			FullDPS: 0,
			TotalDPS: 95000,
		},
	},
	dpsComparable: true,
	config: [
		{
			key: "conditionEnemyShocked",
			label: "Enemy is Shocked",
			guide: true,
			user: null,
			setBy: "guide",
			same: false,
		},
	],
	units: [],
	rows,
	unmappedRows: [],
} as unknown as CompareReport;

const norm = (s: string) =>
	s
		.replace(/\\\|/g, "|")
		.replace(/[`*]/g, "")
		.replace(/&nbsp;/g, " ")
		.replace(/\s+/g, " ")
		.trim();
const decode = (s: string) =>
	s
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;|&apos;/g, "'")
		.replace(/&amp;/g, "&");
/** Visible text: no script/style/template, tags removed, entities decoded. */
function visible(html: string): string {
	const stripped = html
		.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")
		.replace(/<\/?(code|strong|em|b|i|span)(?=[\s>])[^>]*>/gi, "")
		.replace(/<[^>]+>/g, " ");
	return norm(decode(stripped));
}
function cells(line: string): string[] {
	return line
		.trim()
		.replace(/^\||\|$/g, "")
		.split(/(?<!\\)\|/)
		.map((c) => norm(c))
		.filter(Boolean);
}
/** Every content needle of the Markdown: table cells and plain lines (headings and separators skipped). */
function needles(md: string): string[] {
	const out: string[] = [];
	for (const ln of md.split("\n")) {
		const t = ln.trim();
		if (!t || t.startsWith("#") || /^\|?[\s:|-]+\|?$/.test(t)) continue;
		if (t.startsWith("|")) out.push(...cells(t));
		else
			out.push(
				norm(
					t.replace(/^>\s*(⚠\s*)?/, "").replace(/^[-*]\s+(\[[ x]\]\s+)?/, ""),
				),
			);
	}
	return out.filter((n) => n.length > 0);
}
function count(hay: string, needle: string): number {
	let n = 0;
	for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + 1)) n++;
	return n;
}

describe("R-11-html: HTML report keeps every Markdown fact", () => {
	const full = buildFullReport(compare, version);
	const md = renderMarkdown(full);

	test("[R-11-html] every Markdown content line and table cell appears in the visible HTML text, at least as often", async () => {
		const page = visible((await loadRenderHtml())(full));
		const want = new Map<string, number>();
		// row keys (slot:..., node:...) are deliberately not shown in the HTML (kept in Markdown/JSON)
		const keys = new Set(rows.map((r) => norm(r.key)));
		for (const n of needles(md))
			if (!keys.has(n)) want.set(n, (want.get(n) ?? 0) + 1);
		const missing = [...want]
			.filter(([n, k]) => count(page, n) < k)
			.map(([n]) => n);
		expect(missing).toEqual([]);
	});

	test("[R-11-html] each ranked row is one data-row element holding its own Markdown cells (attribution)", async () => {
		const html = (await loadRenderHtml())(full);
		const mdLines = md.split("\n").filter((l) => l.startsWith("|"));
		for (const r of rows) {
			const line = mdLines.find((l) => cells(l)[0] === norm(r.key));
			expect(line, `md row ${r.key}`).toBeDefined();
			const attr = r.key
				.replace(/&/g, "&amp;")
				.replace(/"/g, "&quot;")
				.replace(/</g, "&lt;")
				.replace(/>/g, "&gt;");
			const start = html.indexOf(`data-row="${attr}"`);
			expect(start, `data-row for ${r.key}`).toBeGreaterThan(-1);
			const open = html.lastIndexOf("<", start);
			const tag = /^<([a-z0-9]+)/i.exec(html.slice(open))?.[1] ?? "";
			const end = html.indexOf(`</${tag}>`, start); // row elements must not nest their own tag
			const text = visible(html.slice(open, end));
			for (const c of cells(line ?? "").slice(1)) // cell 0 is the key: hidden in HTML
				expect(text, `${r.key} cell "${c}"`).toContain(c);
		}
	});

	test("[R-11-html] warnings and the scenario are visible before any collapsible section, the GGG notice outside all of them", async () => {
		const html = (await loadRenderHtml())(full);
		// R-11-first-screen-words: above the cards the only folded text is a warning's full wording, under its short line
		const cut = html.indexOf('<section class="top-wrap">');
		expect(cut).toBeGreaterThan(-1);
		const head = html.slice(0, cut);
		const open = head.replace(
			/<details class="att-more"><summary[^>]*>([\s\S]*?)<\/summary>[\s\S]*?<\/details>/g,
			"$1",
		);
		expect(open).not.toMatch(/<details\b/i);
		for (const w of version.warnings)
			expect(visible(open)).toContain(norm(shortWarning(w) ?? w));
		expect(head).not.toMatch(/\shidden(\s|=|>)|display\s*:\s*none/i);
		const text = visible(head);
		for (const w of version.warnings) expect(text).toContain(norm(w));
		for (const l of md
			.split("\n")
			.filter((x) => /^(Preset|Rows measured under): /.test(x)))
			expect(visible(open)).toContain(norm(l));
		// R-11-first-screen: the Config line is in its section, the notice in the footer; neither is lost or folded with others
		const config = md.split("\n").find((x) => x.startsWith("Config: "));
		const fold = /<section class="measured"[\s\S]*?<\/section>/.exec(html)?.[0];
		expect(visible(fold ?? "")).toContain(norm(config ?? "missing"));
		const footer = /<footer>[\s\S]*<\/footer>/.exec(html)?.[0] ?? "";
		expect(visible(footer)).toContain(norm(GGG_NOTICE));
		expect(footer).not.toMatch(
			/<details\b|\shidden(\s|=|>)|display\s*:\s*none/i,
		);
		const before = html.slice(0, html.indexOf("<footer>"));
		expect(count(before, "<details")).toBe(count(before, "</details>"));
	});

	test("[R-11-html] hostile names stay inert (markup and embedded JSON) and the page loads nothing from the network", async () => {
		const html = (await loadRenderHtml())(full);
		expect(html).not.toContain("<script>alert(1)");
		expect(html).not.toContain("<img src=x");
		expect(count(html.toLowerCase(), "<script")).toBe(
			count(html.toLowerCase(), "</script"),
		);
		expect(html).not.toMatch(/\b(src|href)\s*=\s*["']?\s*(https?:)?\/\//i);
		expect(html).not.toMatch(/url\(\s*["']?\s*(https?:)?\/\//i);
		expect(html).not.toMatch(/@import|<link\b[^>]*stylesheet/i);
		expect(visible(html)).toContain(norm(EVIL));
	});
});
