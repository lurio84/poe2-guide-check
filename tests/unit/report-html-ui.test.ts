import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { HTML_JS } from "../../src/report/html-script.ts";
import { HTML_CSS } from "../../src/report/html-style.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// HTML-only UI changes: sort controls, collapsed keep-yours block, top-10 list, You/Guide mod columns.
// Markdown and JSON must not move; no row may leave the HTML (the script only hides).

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const item = (p: string, n: number) => ({
	name: "Test Belt",
	rarity: "UNIQUE",
	text: [
		"Rarity: UNIQUE",
		"Test Belt",
		"Leather Belt",
		"Implicits: 0",
		...Array.from({ length: n }, (_, i) => `${p} exp ${i + 1}`),
	].join("\n"),
});

const row = (o: Partial<Row> & { key: string }): Row => ({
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
});

// 13 rows: one item adopt (side-by-side mods), 5 adopt tree rows, 4 keep-yours, 3 more adopts
const rows: Row[] = [
	row({
		key: "slot:Belt",
		category: "Item",
		name: "Belt",
		dps: 9000,
		dpsPercent: 9,
	}),
	...[8, 7, 6, 5, 4].map((v) =>
		row({ key: `tree:a${v}`, dps: v * 100, dpsPercent: v, ehpPercent: v / 2 }),
	),
	...[-1, -2, -3, -4].map((v) =>
		row({ key: `tree:k${-v}`, dps: v * 100, dpsPercent: v, ehpPercent: v * 3 }),
	),
	...[3, 2, 1].map((v) =>
		row({ key: `tree:b${v}`, dps: v * 50, dpsPercent: v, ehpPercent: -v / 4 }),
	),
];

const compare = {
	basis: {
		config: "each build's own active set",
		preset: "none",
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
	config: [],
	units: [
		{ kind: "item", slot: "Belt", guide: item("G", 2), user: item("U", 2) },
	],
	rows,
	unmappedRows: [],
} as unknown as CompareReport;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

describe("report HTML UI", () => {
	// Fixed tool info so the pinned hashes don't move on every version bump.
	const full = {
		...buildFullReport(compare, version),
		tool: { version: "0.1.0-beta.4", pob2Commit: "601768b" },
	};
	const html = renderHtml(full);

	test("Markdown and JSON output are byte-identical to before the UI change", () => {
		const md = renderMarkdown(full);
		const json = JSON.stringify(full);
		renderHtml(full); // rendering HTML must not touch the report
		expect(renderMarkdown(full)).toBe(md);
		expect(JSON.stringify(full)).toBe(json);
		// markdown hash re-pinned 2026-12-11 (walkthrough wording: profile table, help line, Option fallback) , 2026-12-14 (R-11-walk3 wording) and 2026-12-20 (R-11-dps-side Limits line, JSON hash too: limits array)
		// R-34 item 7 (2026-12-21): the R-09q quest-tree warning block is gone, so the hash is the one
		// pinned without it.
		// 2026-12-24: re-pinned for the copy changes of the report review (R-11); the JSON hash did not move.
		// 2026-12-25: re-pinned for the new order (R-11-first-screen): the same lines plus one heading; the JSON hash did not move.
		// 2026-12-25: re-pinned for the preset's name ("Pinnacle boss"); with the key in its place the hash is the old one.
		// 2026-12-25: the Checklist's opening line is taken out first; without it the hash is still the same.
		const intro = /^Every difference between the two builds, .*\n\n/m;
		expect(md).toMatch(intro);
		// 2026-12-26: so are the ranked table's Verdict column and the line about it (R-11-row-verdict).
		const at = md.indexOf("## Ranked differences");
		const end = md.indexOf("\n## ", at);
		const before = md
			.slice(at, end)
			.replace(/^Verdicts: .*\n\n/m, "")
			.replace(/^(\|.*\|) [^|]* \|$/gm, "$1");
		expect(
			sha((md.slice(0, at) + before + md.slice(end)).replace(intro, "")),
		).toBe("e83514116e488795c3a62ff3b9111c836cc04bc9835a5d66183845609bbd4b16");
		expect(sha(json)).toBe(
			"3f0fc07a37a3cc5cbbc01c93a3d047ffb6173f4be354bcabb3725708dd1ae470",
		);
	});

	test("sort controls and per-row numeric data-* attributes exist", () => {
		expect(html).toContain('class="sort"');
		expect(html).toMatch(/data-sort="dps"/);
		expect(html).toMatch(/data-sort="ehp"/);
		const rowTags = [...html.matchAll(/<li class="row"[^>]*>/g)].map(
			(m) => m[0],
		);
		expect(rowTags).toHaveLength(rows.length);
		for (const t of rowTags) {
			expect(t).toMatch(/data-dps="-?[\d.]+"/);
			expect(t).toMatch(/data-ehp="-?[\d.]+"/);
		}
		expect(rowTags.find((t) => t.includes('data-row="slot:Belt"'))).toContain(
			'data-dps="9"',
		);
	});

	test("no row is removed or pre-hidden in the HTML; collapse state is applied by the script", () => {
		expect([...html.matchAll(/<li class="row"/g)]).toHaveLength(rows.length);
		expect(html).not.toMatch(/<li class="row"[^>]*\shidden/);
		const keep =
			/<section class="vgroup vg-keep"[\s\S]*?<\/section>/.exec(html)?.[0] ??
			"";
		expect(keep).toContain("vg-grid");
		expect(keep).not.toMatch(/hidden|display:none/);
		expect(keep.match(/class="vcard/g)?.length).toBeGreaterThan(0);
		// the "Show all" button is created by the script, so nothing before the first fold is hidden
		expect(html).not.toContain('class="more"');
		expect(HTML_JS).toContain('more.className = "more"');
		expect(HTML_JS).toContain("TOP_N = 10");
		expect(HTML_JS).toContain('"Show all "');
		expect(HTML_JS).toContain("vg-keep");
		expect(HTML_JS).toContain("grid.hidden = !open");
		expect(HTML_JS).not.toContain("`");
		expect(HTML_CSS).toContain(".no-js .sort{visibility:hidden;");
	});

	test("item mods render as Guide (left) and You (right) columns that stack on phones", () => {
		const ul =
			/<ul class="top-mods mods-2col">[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
		expect(ul).not.toBe("");
		const lis = [...ul.matchAll(/<li class="(mods-cap )?m-(you|guide)"/g)].map(
			(m) => m[2],
		);
		expect(lis.indexOf("guide")).toBeLessThan(lis.indexOf("you"));
		expect(ul).toContain("U exp 1");
		expect(ul).toContain("G exp 2");
		expect(HTML_CSS).toContain(".mods-2col .m-guide{grid-column:1}");
		expect(HTML_CSS).toContain(".mods-2col .m-you{grid-column:2}");
		const phone = HTML_CSS.slice(HTML_CSS.indexOf("@media (max-width:640px)"));
		expect(phone).toContain(".mods-2col{grid-template-columns:minmax(0,1fr)}");
	});

	test("row keys are not visible in the HTML; Guide is the left mod column without the prefix", () => {
		const visible = html
			.replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
			.replace(/<[^>]*>/g, " ");
		expect(html).not.toContain('class="row-key"');
		expect(visible).not.toMatch(/\b(node|slot):/);
		expect(HTML_JS).not.toContain("esc(r.key)");
		expect(html).toContain("data-row=");
		const ul =
			/<ul class="top-mods mods-2col">[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
		expect(ul.indexOf("Guide</li>")).toBeLessThan(ul.indexOf("You</li>"));
		expect(ul).not.toMatch(/Mod:|You have:|Guide has:/);
	});
});
