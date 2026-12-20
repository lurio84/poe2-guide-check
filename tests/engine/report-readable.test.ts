import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import type { FullReport } from "../../src/report/render.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-31 (spec/R-31.md). Target tests written before the implementation: `test.fails` until the
// implementer removes `.fails`. Fixture facts: F1, preset pinnacle-boss, PoB2 601768b (probe 2026-12-11).
// Probed at 868135a (2026-12-13, the tool's report output, 1.0 data; not an independent read). The user's EHP rests on a tree
// PoB2 868135a truncates on load (Leather Bound Gauntlets, a set-1 notable reached through From Nothing, is
// unallocated: -13.6 % set-1 EHP on its own at 601768b), which the report warns about (R-35). That explains
// only part of the EHP ratio move 1.27 -> 0.87 (deleting those nodes at 601768b gives about 1.10); the rest
// comes with 1.0 data and the realistic profile at 868135a (user resists lower, no Blind uptime).
// PoB2 3d6df1a (2026-12-14): PoB2 #2739 parses charm "Also grants N Guard". The guide's Charm 3 (46 Guard) raises its
// realistic EHP 245188 -> 246018 (ratio 0.8689 -> 0.866, summary still "87 %"), and that charm becomes a ranked
// Item row (EHP +0.378 %), so the ranked list has 46 entries (probed, tool output).

const WARNING = "Tree version differs between the two builds (test warning).";
const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [WARNING],
};

// fe64d19 (#2951): quest rewards gone on this 0_5 tree, so the guide has 0 Spirit too (over budget) and the
// user DPS falls (3540.68 -> 3317.79).
const SUMMARY_LINE =
	"In short: your build has 4.9× the guide's Frostbolt DPS and 87 % of its EHP (effective HP), realistic profile, preset pinnacle-boss. Spirit is over budget in both your build and the guide's, so the DPS and EHP shown for both may be higher than in game.";
// JSON ratios (user / guide, 4 decimals): F1 realistic, from the unrounded engine values (about 3540.68 / 683.16 and
// 213040 / 246018 at 3d6df1a; 213040 / 245188 at 868135a; 2570.96 / 642.5 and 311163 / 245188 at 601768b).
// fe64d19 (#2951): 3317.79 / 683.16 and 181651 / 209123 (was 5.1828 / 0.866).
const DPS_RATIO = 4.8565;
const EHP_RATIO = 0.8686;
const SORT_LINE =
	"Ranked by the size of the change, DPS or EHP, whichever is bigger — not by gain; see each verdict";
const LEGEND_LINE =
	"Flags: `loop` = measured by this tool re-running Path of Building with the change applied, not read from PoB's Compare tab; `supports swapped together` = several supports of one skill replaced as one change; `slots swapped together` = several slots swapped together as one change.";
const NOT_MEASURED = "EHP not measured (weapon set 2)"; // assumed: N = user's set 2 (guide set 1 maps to user set 2, R-17k)
const WIDOWHAIL_SET = "slotset:Weapon 1+Weapon 2";

// Ranked order of F1 pinnacle-boss today: source|category|dps|ehp (relabelling-proof). Probed at 868135a (tool output snapshot);
// at 3d6df1a the only change is the new Charm 3 row (compare|Item|0.000|0.378, PoB2 #2739).
// fe64d19 (#2951): the three compare|Config rows were config:quest rows and are gone; the other 43 keep their
// categories, their numbers move with the lost quest Life/resistances/Spirit.
const TODAY_ORDER = [
	"compare|Item|-6.706|182.651",
	"compare|Item|0.842|-85.572",
	"compare|Item|0.000|27.161",
	"compare|Item|-26.541|11.697",
	"compare|Item|-6.500|-19.192",
	"loop|skill-group|-16.457|0.000",
	"compare|Skill gem|15.710|0.000",
	"loop|item|-14.454|0.000",
	"compare|Item|-3.250|-12.910",
	"compare|Support gem|11.735|0.000",
	"loop|item|-11.538|0.270",
	"compare|Item|-11.353|1.933",
	"loop|gem-level|-10.484|0.000",
	"compare|Item|-8.778|0.035",
	"loop|skill-group|-7.794|0.000",
	"loop|skill-group|-7.596|0.000",
	"compare|Tree|6.895|0.000",
	"compare|Item|0.000|5.843",
	"compare|Item|-5.291|-4.968",
	"compare|Tree|3.913|0.000",
	"compare|Tree|2.935|0.000",
	"compare|Item|2.850|2.091",
	"compare|Item|-2.517|0.235",
	"compare|Item|-2.222|-0.400",
	"compare|Item|-2.222|-0.322",
	"compare|Tree|1.943|0.000",
	"compare|Tree|1.943|0.000",
	"compare|Tree|0.000|1.933",
	"compare|Tree|0.000|1.933",
	"loop|item|0.000|-1.609",
	"compare|Tree|1.562|0.000",
	"compare|Tree|1.562|0.000",
	"compare|Tree|1.562|0.000",
	"compare|Tree|1.562|0.000",
	"loop|support|-1.559|0.000",
	"compare|Tree|1.364|0.000",
	"compare|Tree|1.364|0.000",
	"compare|Tree|1.129|0.000",
	"compare|Tree|1.129|0.000",
	"compare|Tree|0.911|0.000",
	"compare|Tree|0.911|0.000",
	"compare|Tree|0.000|0.418",
	"compare|Item|0.000|0.400",
];

type Entry = {
	source: string;
	key: string;
	name: string;
	category: string;
	dpsPercent: number;
	ehpPercent: number;
	flags: string[];
	ehpNotMeasured?: boolean;
	ehpNotMeasuredSet?: number;
};
type Unit = {
	measuredBy: string;
	setKey?: string;
	ehpPct?: number;
	ehpNotMeasured?: boolean;
};
type Plain = {
	dpsRatio: number | null;
	ehpRatio: number | null;
	profile: string;
	preset: string;
	skill?: string;
	spiritOver?: { guide: boolean; user: boolean };
};

const decode = (s: string) =>
	s
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;|&apos;/g, "'")
		.replace(/&amp;/g, "&");
const visible = (h: string) =>
	decode(
		h
			.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")
			.replace(/<[^>]+>/g, " "),
	).replace(/\s+/g, " ");

let full: FullReport;
let md: string;
let html: string;

beforeAll(async () => {
	full = buildFullReport(await fixtureReport("F1", "pinnacle-boss"), version);
	md = renderMarkdown(full);
	html = renderHtml(full, NO_ART);
}, 600_000);

afterAll(async () => {
	await shutdownReportHost();
});

const ranked = () => full.rankedDifferences as unknown as Entry[];
const widowhail = () => {
	const e = ranked().find((x) => x.flags.includes(WIDOWHAIL_SET));
	if (!e) throw new Error("F1 Widowhail slotset entry not found");
	return e;
};
const mdRow = (needle: string) => {
	const l = md
		.split("\n")
		.find((x) => x.startsWith("| ") && x.includes(needle));
	if (!l) throw new Error(`Markdown ranked row not found: ${needle}`);
	return l;
};

describe("R-31 plain summary", () => {
	test("[R-31] F1: plainSummary JSON field", () => {
		const p = (full as unknown as { plainSummary?: Plain }).plainSummary;
		expect(p).toEqual({
			dpsRatio: DPS_RATIO,
			ehpRatio: EHP_RATIO,
			profile: "realistic",
			preset: "pinnacle-boss",
			skill: "Frostbolt",
			spiritOver: { guide: true, user: true }, // fe64d19 (#2951): guide Spirit 100 -> 0
		});
	});

	test("[R-31] F1: Markdown line sits in the header block, before ## Summary", () => {
		const lines = md.split("\n");
		const at = lines.indexOf(SUMMARY_LINE);
		expect(at).toBeGreaterThan(lines.findIndex((l) => l.startsWith("Preset:")));
		expect(at).toBeLessThan(lines.indexOf("## Summary"));
		expect(at).toBeLessThan(lines.findIndex((l) => l.startsWith("## ")));
	});

	test("[R-31] F1: HTML line before the first <details>, numbers equal the JSON", () => {
		const head = visible(html.slice(0, html.indexOf("<details")));
		expect(head).toContain(SUMMARY_LINE);
		const p = (full as unknown as { plainSummary?: Plain }).plainSummary;
		// the text derives from the JSON ratio alone: >= 1 one decimal with x, below 1 an integer percent
		const text = (r: number) =>
			r >= 1
				? `${r.toFixed(1)}×`
				: Math.round(r * 100) < 1
					? "under 1 %"
					: `${Math.round(r * 100)} %`;
		const nums = (s: string) =>
			[
				...(/In short:.*?profile/.exec(s)?.[0] ?? "").matchAll(
					/(\d+\.\d×|\d+ %|under 1 %)/g,
				),
			].map((m) => m[1]);
		const expected = [text(p?.dpsRatio as number), text(p?.ehpRatio as number)];
		expect(nums(head)).toEqual(expected);
		expect(
			nums(md.split("\n").find((l) => l.startsWith("In short:")) ?? ""),
		).toEqual(expected);
	});
});

describe("R-31 existing warnings stay", () => {
	test("[R-31] F1: version warning, header lines and GGG notice unchanged, summary does not replace them", () => {
		expect(md).toContain(SUMMARY_LINE);
		expect(md).toContain(`> ⚠ ${WARNING}`);
		expect(md).toContain("Config: each build's own active set");
		expect(md).toContain("Preset: pinnacle-boss");
		expect(md).toContain(
			"Rows measured under: realistic profile (both builds)",
		);
		expect(md).toContain(GGG_NOTICE);
		const text = visible(html);
		expect(text).toContain(SUMMARY_LINE);
		expect(text).toContain(WARNING);
		expect(text).toContain(visible(GGG_NOTICE));
	});
});

describe("R-31 ranked list", () => {
	test("[R-31] F1: sort-rule line above the table, in Markdown and HTML", () => {
		const lines = md.split("\n");
		const head = lines.indexOf("## Ranked differences");
		const at = lines.indexOf(SORT_LINE);
		expect(at).toBeGreaterThan(head);
		expect(at).toBeLessThan(
			lines.findIndex((l, i) => i > head && l.startsWith("| Key")),
		);
		expect(visible(html)).toContain(SORT_LINE);
	});

	test("[R-31] F1: ranked order is today's order", () => {
		const sig = ranked().map(
			(x) =>
				`${x.source}|${x.category}|${x.dpsPercent.toFixed(3)}|${x.ehpPercent.toFixed(3)}`,
		);
		expect(sig).toEqual(TODAY_ORDER);
	});
});

describe("R-31 same-name swap units", () => {
	test("[R-31] F1 Widowhail unit: label says the versions differ", () => {
		const e = widowhail();
		for (const item of ["Widowhail", "Drillneck"])
			expect(e.name).toContain(`${item} -> ${item} (guide's version)`);
		expect(mdRow("slots swapped together: Weapon 1 + Weapon 2")).toContain(
			"Widowhail -> Widowhail (guide's version)",
		);
		expect(visible(html)).toContain("Widowhail -> Widowhail (guide's version)");
		expect(visible(html)).not.toMatch(
			/Widowhail -> Widowhail(?! \(guide's version\))/,
		);
	});

	test("[R-31] F1 Widowhail unit: EHP not measured, ehpPct kept numeric (Markdown, HTML, JSON)", () => {
		const e = widowhail();
		expect(e.ehpNotMeasured).toBe(true);
		expect(e.ehpNotMeasuredSet).toBe(2); // assumed: user's weapon set 2
		expect(e.ehpPercent).toBe(0);
		const units = full.compare.units as unknown as Unit[];
		const u = units.filter((x) => x.setKey === WIDOWHAIL_SET);
		expect(u.length).toBeGreaterThan(0);
		for (const x of u) {
			expect(x.ehpNotMeasured).toBe(true);
			expect(x.ehpPct).toBe(0);
		}
		const row = mdRow("slots swapped together: Weapon 1 + Weapon 2");
		expect(row).toContain(NOT_MEASURED);
		expect(row).not.toContain("EHP +0.0 %");
		expect(row.split("|")[5]).toContain("not measured");
		const text = visible(html);
		expect(text).toContain(NOT_MEASURED);
		expect(text).not.toContain("loop (DPS -14.5 %, EHP +0.0 %)"); // probed at 868135a (601768b: -15.2 %)
	});

	test("[R-31] F1: other rows keep their numeric EHP, no stray flag", () => {
		const others = ranked().filter((x) => !x.flags.includes(WIDOWHAIL_SET));
		expect(others.some((x) => x.ehpNotMeasured === true)).toBe(false);
		expect(mdRow("`slot:Body Armour`")).toContain("+182.7 %"); // fe64d19 (#2951): was +181.8 %; probed at 868135a (601768b: +166.3 %)
	});

	test("[R-31] F1: Unranked rows mark EHP not measured on both Weapon rows, in Markdown and JSON", () => {
		const rows = full.compare.rows as unknown as {
			key: string;
			ehpPercent: number;
			ehpNotMeasured?: true;
			ehpNotMeasuredSet?: number;
		}[];
		for (const key of ["slot:Weapon 1", "slot:Weapon 2"]) {
			const line = mdRow(`\`${key}\``);
			expect(line, key).toContain(NOT_MEASURED);
			expect(line.split("|")[4], key).not.toMatch(/\d %/);
			const row = rows.find((r) => r.key === key);
			expect(row?.ehpNotMeasured, key).toBe(true);
			expect(row?.ehpNotMeasuredSet, key).toBe(2);
			expect(typeof row?.ehpPercent, key).toBe("number");
		}
	});
});

describe("R-31 rule 4 in the MCP summary", () => {
	test("[R-31] F1: Widowhail/Drillneck units carry ehpNotMeasured, set N and the guide's-version label", () => {
		const out = JSON.parse(summarize(full.compare, "r.json")) as {
			units: {
				id: string;
				setKey?: string;
				ehpPct?: number;
				ehpNotMeasured?: boolean;
				ehpNotMeasuredSet?: number;
				guide?: { name: string };
				user?: { name: string };
			}[];
		};
		const u = out.units.filter((x) => x.setKey === WIDOWHAIL_SET);
		expect(u.map((x) => x.id)).toEqual(["item:Weapon 1", "item:Weapon 2"]);
		for (const x of u) {
			expect(x.ehpNotMeasured).toBe(true);
			expect(x.ehpNotMeasuredSet).toBe(2);
			expect(x.ehpPct).toBe(0);
		}
		const w = u[0];
		expect(w?.user?.name).toBe("Widowhail");
		expect(w?.guide?.name).toBe("Widowhail (guide's version)");
		expect(u[1]?.guide?.name).toBe("Drillneck (guide's version)");
		// no stray flag elsewhere
		expect(
			out.units.filter((x) => x.ehpNotMeasured && x.setKey !== WIDOWHAIL_SET),
		).toEqual([]);
	});
});

describe("R-31 flags legend", () => {
	test("[R-31] F1: one legend line for loop and slotset, in Markdown and HTML", () => {
		const lines = md.split("\n");
		expect(lines.filter((l) => l === LEGEND_LINE)).toHaveLength(1);
		const sort = lines.indexOf(SORT_LINE);
		expect(lines.indexOf(LEGEND_LINE)).toBeGreaterThan(sort);
		// HTML shows code elements, not literal backticks (visual review 2026-12-11)
		expect(visible(html)).toContain(visible(LEGEND_LINE.replaceAll("`", "")));
	});
});

describe("R-31 Spirit over-reservation", () => {
	test("[R-31] F1: Spirit line keeps both numbers and says PoB counts them all as active", () => {
		const line = md.split("\n").find((l) => l.startsWith("User reserves"));
		expect(line).toBeDefined();
		expect(line).toContain("347"); // probed at 868135a (601768b: 344)
		expect(line).toContain("has 0 (347 over)"); // fe64d19 (#2951): quest Spirit gone (was 100)
		expect(line).toContain(
			"Path of Building counts all of these as active, so your DPS and EHP may be higher than in game",
		);
		const text = visible(html);
		expect(text).toMatch(
			/User reserves 347 Spirit but has 0[^.]*\. Path of Building counts all of these as active/,
		);
	});
});
