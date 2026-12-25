import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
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

// R-31 (spec/R-31.md). Fixture facts re-derived on the 1.0 pairs (probe 2026-12-21, tool output at the
// current pin, preset pinnacle-boss unless noted):
// - Plain summary, header, ranked order: F5 (Eviscerate, both builds measured in their saved weapon set).
//   Both ratios are below 1 and neither side's Spirit is over budget under pinnacle-boss, so the summary has no
//   Spirit sentence (F1, the 0.5 pair this replaced, had 4.9x DPS and both sides over).
// - Spirit line: F5 under preset none (both sides over; the user's line is checked).
// - Same-name swap units, unranked weapon rows, the MCP rule-4 units and the flags legend: no 1.0 pair has a
//   swapped weapon-set mapping, so they run on a synthetic pair built in-test from F4 (see `synthUserXml`):
//   guide = F4 guide; user = F4 user renumbered (weapon sets 1 and 2 swapped, saved on set 2) whose set-2 staff
//   is the guide's Ghoul Pile with one roll changed. Mapping swapped; user EHP measured in set 1 (saved 2); the
//   guide's set-1 weapons land in the user's set 2, so their slotset unit and the `slot:Weapon 1` row are
//   "EHP not measured (weapon set 2)". A staff fills Weapon 1 only, so there is one slotset unit and one
//   unranked weapon row (F1 had two: Widowhail and Drillneck).

const WARNING = "Tree version differs between the two builds (test warning).";
const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [WARNING],
};

const SUMMARY_LINE =
	"In short: your build has 48 % of the guide's Eviscerate DPS and 54 % of its EHP (effective HP), realistic profile, preset pinnacle-boss.";
// JSON ratios (user / guide, 4 decimals): F5 realistic, from the unrounded engine values
// (dpsStat CombinedDPS 156901.12 / 326963.79 since R-17x, both ignite; the guide with Armour Broken on since R-09t;
// TotalEHP 17703.22 / 32755.96).
const DPS_RATIO = 0.4799;
const EHP_RATIO = 0.5405;
const SORT_LINE =
	"Ranked by the size of the change, DPS or EHP, whichever is bigger — not by gain; see each verdict";
const LEGEND_LINE =
	"Flags: `loop` = measured by this tool re-running Path of Building with the change applied, not read from PoB's Compare tab; `supports swapped together` = several supports of one skill replaced as one change; `slots swapped together` = several slots swapped together as one change.";
const NOT_MEASURED = "EHP not measured (weapon set 2)"; // synthetic: guide set 1 maps to user set 2, EHP measured in user set 1 (R-17k)
const SWAP_SET = "slotset:Weapon 1+Weapon 2";
const SWAP_ITEM = "Ghoul Pile";

// Ranked order of F5 pinnacle-boss today: source|category|dps|ehp (relabelling-proof). Probed 2026-12-21 (tool output snapshot);
// without the Armour Broken config row (-29.946) since R-09t: both builds have the condition on. DPS with the ignite since
// R-17x: each figure is a fresh load of the player's XML with that change written into it (2026-12-25; the two nodes that
// do not connect alone, as their stat line in the custom mods). At 60e8e7c4: PoB2 #2995 makes Eviscerate hit with both
// weapons, which doubles the hits but not the ignite, so every share moves a little.
const TODAY_ORDER = [
	"compare|Item|13.839|54.091",
	"compare|Support gem|34.835|0.000",
	"compare|Item|20.892|-2.452",
	"compare|Item|15.980|0.000",
	"compare|Item|0.000|13.259",
	"compare|Item|13.076|-1.007",
	"compare|Item|2.681|-12.425",
	"compare|Item|-2.302|-12.375",
	"compare|Item|0.000|-10.356",
	"loop|gem-level|10.021|0.000",
	"loop|skill-group|-7.995|-3.400",
	"loop|support|7.656|0.000",
	"compare|Item|0.000|-7.456",
	"compare|Skill gem|7.071|0.000",
	"compare|Item|0.000|-6.106",
	"compare|Tree|4.135|0.000",
	"loop|support|0.000|3.958",
	"compare|Tree|3.228|0.000",
	"compare|Tree|3.228|0.000",
	"compare|Item|1.707|0.000",
	"compare|Item|1.548|-1.564",
];

const f4Xml = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8"));

/** Applies a string/regex replacement and asserts it actually changed the XML. */
function replaceChecked(
	xml: string,
	pattern: string | RegExp,
	replacement: string,
	label: string,
): string {
	const next = xml.replace(pattern, replacement);
	expect(next, `expected XML replace to match: ${label}`).not.toBe(xml);
	return next;
}

/**
 * Synthetic user: the F4 user renumbered (weapon sets 1 and 2 swapped, saved on set 2, item-granted groups
 * moved with their weapon), its set-2 staff replaced by the F4 guide's Ghoul Pile with "87% more Spell
 * Damage" rolled to 77 % (same name, different version) and that staff's granted Consecrate group.
 */
function synthUserXml(): string {
	const guide = f4Xml("guide");
	let xml = f4Xml("user");
	const guideStaff = /<Item id="4">([\s\S]*?)<\/Item>/.exec(guide)?.[1] ?? "";
	expect(guideStaff, "F4 guide item 4 is Ghoul Pile").toContain("Ghoul Pile");
	const staff = replaceChecked(
		guideStaff,
		"87% more Spell Damage",
		"77% more Spell Damage",
		"Ghoul Pile roll",
	);
	xml = replaceChecked(
		xml,
		/<Item id="1">[\s\S]*?<\/Item>/,
		`<Item id="1">${staff}</Item>`,
		"user item 1 -> Ghoul Pile",
	);
	const guideGroup =
		/<Skill [^>]*source="Item:4:Ghoul Pile, Sanctified Staff">[\s\S]*?<\/Skill>/.exec(
			guide,
		)?.[0] ?? "";
	const userGroup = replaceChecked(
		guideGroup,
		'set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:4:',
		'set1="false" set2="true" set3="false" slot="Weapon 1 Swap" source="Item:1:',
		"Consecrate group -> user set 2",
	);
	xml = replaceChecked(
		xml,
		/<Skill [^>]*source="Item:1:Screamcatcher, Roaring Staff">[\s\S]*?<\/Skill>/,
		userGroup,
		"user staff group",
	);
	xml = replaceChecked(
		xml,
		'set1="false" set2="true" set3="false" slot="Weapon 1 Swap" source="Item:2:',
		'set1="true" set2="false" set3="false" slot="Weapon 1" source="Item:2:',
		"wand group -> set 1",
	);
	for (const [a, b] of [
		["Weapon 1", "Weapon 1 Swap"],
		["Weapon 2", "Weapon 2 Swap"],
	] as const) {
		xml = replaceChecked(
			xml,
			`name="${a}"/>`,
			'name="__TMP__"/>',
			`${a} -> tmp`,
		);
		xml = replaceChecked(xml, `name="${b}"/>`, `name="${a}"/>`, `${b} -> ${a}`);
		xml = replaceChecked(
			xml,
			'name="__TMP__"/>',
			`name="${b}"/>`,
			`tmp -> ${b}`,
		);
	}
	xml = replaceChecked(
		xml,
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="1">',
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="2">',
		"Items weaponSet 1 -> 2",
	);
	return replaceChecked(
		xml,
		'<ItemSet id="1" title="Default" weaponSet="1">',
		'<ItemSet id="1" title="Default" weaponSet="2">',
		"ItemSet weaponSet 1 -> 2",
	);
}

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
const measuredSection = (h: string) =>
	/<section class="measured"[\s\S]*?<\/section>/.exec(h)?.[0] ?? "";
const visible = (h: string) =>
	decode(
		h
			.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")
			.replace(/<[^>]+>/g, " "),
	).replace(/\s+/g, " ");

let full: FullReport;
let md: string;
let html: string;
let swap: FullReport;
let swapMd: string;
let swapHtml: string;
let spiritMd: string;
let spiritHtml: string;
let host: EngineHost | undefined;

beforeAll(async () => {
	full = buildFullReport(await fixtureReport("F5", "pinnacle-boss"), version);
	md = renderMarkdown(full);
	html = renderHtml(full, NO_ART);
	const spirit = buildFullReport(await fixtureReport("F5"), version);
	spiritMd = renderMarkdown(spirit);
	spiritHtml = renderHtml(spirit, NO_ART);
	host = new EngineHost();
	const compare = await compareReport(host, f4Xml("guide"), synthUserXml(), {
		preset: "pinnacle-boss",
	});
	// Preconditions of the synthetic pair (R-17k / R-31): swapped mapping, user saved on set 2, measured on set 1.
	expect(compare.weaponSetMapping).toBe("swapped");
	expect(compare.basis.ehpWeaponSet?.user).toMatchObject({
		saved: 2,
		measured: 1,
	});
	swap = buildFullReport(compare, version);
	swapMd = renderMarkdown(swap);
	swapHtml = renderHtml(swap, NO_ART);
}, 900_000);

afterAll(async () => {
	await host?.shutdown();
	await shutdownReportHost();
});

const ranked = () => full.rankedDifferences as unknown as Entry[];
const swapRanked = () => swap.rankedDifferences as unknown as Entry[];
const swapUnit = () => {
	const e = swapRanked().find((x) => x.flags.includes(SWAP_SET));
	if (!e) throw new Error("synthetic slotset entry not found");
	return e;
};
const mdRow = (doc: string, needle: string) => {
	const l = doc
		.split("\n")
		.find((x) => x.startsWith("| ") && x.includes(needle));
	if (!l) throw new Error(`Markdown ranked row not found: ${needle}`);
	return l;
};

describe("R-31 plain summary", () => {
	test("[R-31] F5: plainSummary JSON field", () => {
		const p = (full as unknown as { plainSummary?: Plain }).plainSummary;
		expect(p).toEqual({
			dpsRatio: DPS_RATIO,
			ehpRatio: EHP_RATIO,
			profile: "realistic",
			preset: "pinnacle-boss",
			skill: "Eviscerate",
			spiritOver: { guide: false, user: false },
		});
	});

	test("[R-31] F5: Markdown line sits in the header block, before ## Summary", () => {
		const lines = md.split("\n");
		const at = lines.indexOf(SUMMARY_LINE);
		expect(at).toBeGreaterThan(lines.findIndex((l) => l.startsWith("Preset:")));
		expect(at).toBeLessThan(lines.indexOf("## Summary"));
		expect(at).toBeLessThan(lines.findIndex((l) => l.startsWith("## ")));
	});

	test("[R-31] F5: HTML line in How this was measured, the headline before the first <details>, numbers equal the JSON", () => {
		const head = visible(measuredSection(html));
		expect(head).toContain(SUMMARY_LINE);
		expect(visible(html.slice(0, html.indexOf("<details")))).toContain(
			"You deal 48 % of the guide's damage and have 54 % of its survival.",
		);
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

// Other summary branches on 1.0 pairs (pinnacle-boss, probe 2026-12-21): F4 has the guide-only Spirit
// sentence, F7 the "under 1 %" and "×" ratio texts.
const OTHER_SUMMARIES = [
	{
		id: "F4",
		line: "In short: your build has 8 % of the guide's Thrashing Vines DPS and 18 % of its EHP (effective HP), realistic profile, preset pinnacle-boss. The guide reserves 201 Spirit but has only 160 available (Cast on Critical 91, Blink 60, Convalescence 50), so only the guide's DPS and EHP may be higher than in game (yours are not affected).",
		headline:
			"You deal 8 % of the guide's damage and have 18 % of its survival. The guide's numbers may be too high.",
		plain: {
			// CombinedDPS, fresh loads at 60e8e7c4: 9,186.27 / 108,163.74. 0.0758 at v0.27.0, where the guide still poisoned a poisoned enemy (PoB2 #3059).
			dpsRatio: 0.0849,
			ehpRatio: 0.1775,
			profile: "realistic",
			preset: "pinnacle-boss",
			skill: "Thrashing Vines",
			spiritOver: { guide: true, user: false },
		},
	},
	{
		id: "F7",
		line: "In short: your build has under 1 % of the guide's Spark DPS and 1.1× its EHP (effective HP), realistic profile, preset pinnacle-boss.",
		headline:
			"You deal under 1 % of the guide's damage and have 1.1× its survival.",
		plain: {
			dpsRatio: 0,
			ehpRatio: 1.1433,
			profile: "realistic",
			preset: "pinnacle-boss",
			skill: "Spark",
			spiritOver: { guide: false, user: false },
		},
	},
] as const;

describe("R-31 plain summary, other branches", () => {
	test.each(OTHER_SUMMARIES)(
		"[R-31] $id: plainSummary JSON field and the Markdown/HTML line",
		async ({ id, line, headline, plain }) => {
			const f = buildFullReport(
				await fixtureReport(id, "pinnacle-boss"),
				version,
			);
			expect((f as unknown as { plainSummary?: Plain }).plainSummary).toEqual(
				plain,
			);
			const lines = renderMarkdown(f).split("\n");
			const at = lines.indexOf(line);
			expect(at).toBeGreaterThan(lines.indexOf("Preset: pinnacle-boss"));
			expect(at).toBeLessThan(lines.indexOf("## Summary"));
			const h = renderHtml(f, NO_ART);
			expect(visible(measuredSection(h))).toContain(line);
			expect(visible(h.slice(0, h.indexOf("<details")))).toContain(headline);
		},
		600_000,
	);
});

// R-11-rows-profile (2026-12-21, 1.0 walkthrough): F4 pinnacle-boss showed the main-skill DPS (102,302, saved
// settings) and three CombinedDPS profile rows with nothing naming the one the ranked rows use.
const ROWS_PROFILE_LINE =
	"The ranked rows below are measured under the Realistic profile.";

describe("R-11 rows profile line", () => {
	test("[R-11] [R-11-rows-profile] F4 pinnacle-boss: the line follows the Profiles table in Markdown and HTML", async () => {
		const f = buildFullReport(
			await fixtureReport("F4", "pinnacle-boss"),
			version,
		);
		const lines = renderMarkdown(f).split("\n");
		const at = lines.indexOf(ROWS_PROFILE_LINE);
		expect(lines[at - 2]).toMatch(/^\| Path of Building defaults \| /);
		// R-11-first-screen: the Profiles are below the cards, still above the rows the line speaks of
		expect(at).toBeGreaterThan(lines.indexOf("### Top differences"));
		expect(at).toBeLessThan(lines.indexOf("## Ranked differences"));
		expect(
			lines.some((l) =>
				l.startsWith(
					"- **Guide main skill:** Thrashing Vines (group 5, CombinedDPS: 108,164 under Realistic; 112,148 with its own saved settings)",
				),
			),
		).toBe(true);
		const h = renderHtml(f, NO_ART);
		const table = h.indexOf("tbl-profiles hl-realistic");
		expect(table).toBeGreaterThan(-1);
		expect(visible(h.slice(table))).toContain(ROWS_PROFILE_LINE);
	}, 600_000);

	test("[R-11] [R-11-rows-profile] F4 preset none: no Profiles table and no line (rows use each build's loaded config)", async () => {
		const md = renderMarkdown(
			buildFullReport(await fixtureReport("F4"), version),
		);
		expect(md).toContain("Rows measured under: each build's loaded config");
		expect(md).not.toContain("### Profiles");
		expect(md).not.toContain("measured under the Realistic profile");
	}, 600_000);
});

describe("R-31 existing warnings stay", () => {
	test("[R-31] F5: version warning, header lines and GGG notice unchanged, summary does not replace them", () => {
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
	test("[R-31] F5: sort-rule line above the table, in Markdown and HTML", () => {
		const lines = md.split("\n");
		const head = lines.indexOf("## Ranked differences");
		const at = lines.indexOf(SORT_LINE);
		expect(at).toBeGreaterThan(head);
		expect(at).toBeLessThan(
			lines.findIndex((l, i) => i > head && l.startsWith("| Key")),
		);
		expect(visible(html)).toContain(SORT_LINE);
	});

	test("[R-31] F5: ranked order is today's order", () => {
		const sig = ranked().map(
			(x) =>
				`${x.source}|${x.category}|${x.dpsPercent.toFixed(3)}|${x.ehpPercent.toFixed(3)}`,
		);
		expect(sig).toEqual(TODAY_ORDER);
	});
});

describe("R-31 same-name swap units", () => {
	test("[R-31] synthetic Ghoul Pile unit: label says the versions differ", () => {
		const e = swapUnit();
		expect(e.name).toContain(`${SWAP_ITEM} -> ${SWAP_ITEM} (guide's version)`);
		expect(
			mdRow(swapMd, "slots swapped together: Weapon 1 + Weapon 2"),
		).toContain("Ghoul Pile -> Ghoul Pile (guide's version)");
		expect(visible(swapHtml)).toContain(
			"Ghoul Pile -> Ghoul Pile (guide's version)",
		);
		expect(visible(swapHtml)).not.toMatch(
			/Ghoul Pile -> Ghoul Pile(?! \(guide's version\))/,
		);
	});

	test("[R-31] synthetic Ghoul Pile unit: EHP not measured, ehpPct kept numeric (Markdown, HTML, JSON)", () => {
		const e = swapUnit();
		expect(e.ehpNotMeasured).toBe(true);
		expect(e.ehpNotMeasuredSet).toBe(2); // the user's weapon set 2 holds the guide's set-1 weapons
		expect(e.ehpPercent).toBe(0);
		const units = swap.compare.units as unknown as Unit[];
		const u = units.filter((x) => x.setKey === SWAP_SET);
		expect(u.length).toBeGreaterThan(0);
		for (const x of u) {
			expect(x.ehpNotMeasured).toBe(true);
			expect(x.ehpPct).toBe(0);
		}
		const row = mdRow(swapMd, "slots swapped together: Weapon 1 + Weapon 2");
		expect(row).toContain(NOT_MEASURED);
		expect(row).not.toContain("EHP +0.0 %");
		expect(row.split("|")[5]).toContain("not measured");
		const text = visible(swapHtml);
		expect(text).toContain(NOT_MEASURED);
		expect(text).not.toContain("loop (DPS +6.1 %, EHP +0.0 %)"); // probed 2026-12-21: the unit is DPS +6.1 %
	});

	test("[R-31] synthetic: other rows keep their numeric EHP, no stray flag", () => {
		const others = swapRanked().filter((x) => !x.flags.includes(SWAP_SET));
		expect(others.some((x) => x.ehpNotMeasured === true)).toBe(false);
		expect(mdRow(swapMd, "`slot:Body Armour`")).toContain("+32.4 %"); // probed 2026-12-21
	});

	test("[R-31] synthetic: Unranked rows mark EHP not measured on the Weapon row, in Markdown and JSON", () => {
		const rows = swap.compare.rows as unknown as {
			key: string;
			ehpPercent: number;
			ehpNotMeasured?: true;
			ehpNotMeasuredSet?: number;
		}[];
		expect(swap.compare.unrankedRows).toEqual([
			{ key: "slot:Weapon 1", reason: "swap-slot" },
		]);
		for (const key of ["slot:Weapon 1"]) {
			const line = mdRow(swapMd, `\`${key}\``);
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
	test("[R-31] synthetic: the Ghoul Pile unit carries ehpNotMeasured, set N and the guide's-version label", () => {
		const out = JSON.parse(summarize(swap.compare, "r.json")) as {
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
		const u = out.units.filter((x) => x.setKey === SWAP_SET);
		expect(u.map((x) => x.id)).toEqual(["item:Weapon 1"]);
		for (const x of u) {
			expect(x.ehpNotMeasured).toBe(true);
			expect(x.ehpNotMeasuredSet).toBe(2);
			expect(x.ehpPct).toBe(0);
		}
		const w = u[0];
		expect(w?.user?.name).toBe("Ghoul Pile");
		expect(w?.guide?.name).toBe("Ghoul Pile (guide's version)");
		// no stray flag elsewhere
		expect(
			out.units.filter((x) => x.ehpNotMeasured && x.setKey !== SWAP_SET),
		).toEqual([]);
	});
});

describe("R-31 flags legend", () => {
	test("[R-31] synthetic: one legend line for loop and slotset, in Markdown and HTML", () => {
		const lines = swapMd.split("\n");
		expect(lines.filter((l) => l === LEGEND_LINE)).toHaveLength(1);
		const sort = lines.indexOf(SORT_LINE);
		expect(lines.indexOf(LEGEND_LINE)).toBeGreaterThan(sort);
		// HTML shows code elements, not literal backticks (visual review 2026-12-11)
		expect(visible(swapHtml)).toContain(
			visible(LEGEND_LINE.replaceAll("`", "")),
		);
	});
});

describe("R-31 Spirit over-reservation", () => {
	test("[R-31] F5 (preset none): Spirit line keeps both numbers and says PoB counts them all as active", () => {
		const line = spiritMd
			.split("\n")
			.find((l) => l.startsWith("User reserves"));
		expect(line).toBeDefined();
		expect(line).toContain("147"); // probed 2026-12-21
		expect(line).toContain("has 48 (99 over)");
		expect(line).toContain(
			"Path of Building still counts every skill that reserves Spirit as active, so your DPS and EHP may be higher than in game",
		);
		const text = visible(spiritHtml);
		expect(text).toMatch(
			/User reserves 147 Spirit but has 48[^.]*\. Path of Building still counts every skill that reserves Spirit as active/,
		);
	});
});
