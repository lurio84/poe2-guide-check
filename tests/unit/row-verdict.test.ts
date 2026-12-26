import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	type RankedDifference,
	renderMarkdown,
} from "../../src/report/render.ts";
import { rowVerdict } from "../../src/report/row-verdict.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-row-verdict (spec/R-11.md): every row of Ranked differences says what to do with it.

const version: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const row = (
	key: string,
	dpsPercent: number,
	ehpPercent = 0,
	extra: object = {},
): Row =>
	({
		key,
		category: "Item",
		name: `${key} name`,
		dps: dpsPercent,
		dpsPercent,
		ehp: ehpPercent,
		ehpPercent,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
		...extra,
	}) as Row;

const report = (rows: Row[]) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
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
		rows,
		unmappedRows: [],
	}) as unknown as CompareReport;

const entry = (extra: Partial<RankedDifference>): RankedDifference => ({
	source: "compare",
	key: "slot:Belt",
	name: "Belt",
	category: "Item",
	dpsPercent: 10,
	ehpPercent: 0,
	flags: [],
	...extra,
});
const needs: RankedDifference["needs"] = [
	{ what: "Int", piece: "Spark", need: 157, have: 140 },
];
const usableNow = { level: 18, dpsPct: 5, ehpPct: 0 };

describe("R-11-row-verdict: the words of a row", () => {
	test.each<[string, string, string | undefined, Partial<RankedDifference>]>([
		["a gain", "Adopt", undefined, {}],
		["a loss", "Keep yours", undefined, { dpsPercent: -10 }],
		["a gain out of reach", "Not usable yet", undefined, { needs }],
		[
			"a gem whose guide level is out of reach",
			"Not usable yet",
			"level 18 works now",
			{ needs, usableNow },
		],
		[
			"the same with a corrupted gem: the level it really has",
			"Not usable yet",
			"level 19 works now",
			{ needs, usableNow: { ...usableNow, corruptLevel: 1 } },
		],
		[
			"a loss stays one when it is out of reach too",
			"Keep yours",
			undefined,
			{ dpsPercent: -10, needs },
		],
		[
			"a support of another skill of the guide's",
			"Worth trying",
			undefined,
			{ guideSkill: "Orb of Storms" },
		],
		[
			"a card checked under other conditions",
			"Depends",
			"on the fight",
			{ verdict: "depends", depends: "it depends on the fight." },
		],
		[
			"a line Path of Building leaves out",
			"No verdict",
			"part not counted",
			{ verdict: "not-counted", dpsPercent: -10 },
		],
		[
			"one of several guide jewels for the same socket",
			"Only one fits",
			"11 jewels for one socket",
			{ oneOf: 11 },
		],
		[
			"one of them that is out of reach",
			"Not usable yet",
			undefined,
			{ oneOf: 11, needs },
		],
		["a flagged row", "Unclear", undefined, { flags: ["illegal"] }],
		["a tie", "Unclear", undefined, { ehpPercent: -10 }],
		[
			"a quest reward the guide does not name",
			"Not compared",
			undefined,
			{ key: "config:questAct1", quest: "guide-unset" },
		],
		[
			"a quest reward the guide names is a change",
			"Adopt",
			undefined,
			{ key: "config:questAct1", quest: "guide-sets" },
		],
		[
			"a setting saved in Path of Building",
			"Check it",
			undefined,
			{ key: "config:conditionMoving" },
		],
	])("[R-11] %s: %s", (_n, label, detail, extra) => {
		expect(rowVerdict(entry(extra))).toMatchObject({ label });
		expect(rowVerdict(entry(extra)).detail).toBe(detail);
	});

	// the words the config cards start with (R-11-condition)
	test.each([
		["keep it. Your build meets it (Rage); the guide does not", "Keep it"],
		["not a setting to tick. The guide gets this from Spark", "Don't tick it"],
		[
			"not a setting to change. Both builds meet this condition, with a different value",
			"Don't change it",
		],
	])("[R-11] a condition whose card says %s", (verdict, label) => {
		const e = entry({
			key: "config:multiplierRage",
			condition: { verdict, remarks: [] },
		});
		expect(rowVerdict(e).label).toBe(label);
	});
});

describe("R-11-row-verdict: the table", () => {
	const full = buildFullReport(
		report([
			row("slot:Helmet", 40, 0, { needs }),
			row("slot:Gloves", 30),
			row("slot:Boots", -20),
		]),
		version,
	);
	const md = renderMarkdown(full);
	const table = md.slice(md.indexOf("\n## Ranked differences"));

	test("[R-11] Markdown: a Verdict column, one label per row", () => {
		const cells = table
			.split("\n")
			.filter((l) => l.startsWith("| "))
			.map((l) => l.split(" | ").at(-1));
		expect(cells).toEqual([
			"Verdict |",
			"--- |",
			"Not usable yet |",
			"Adopt |",
			"Keep yours |",
		]);
	});

	test("[R-11] HTML: the same labels, after the name", () => {
		const html = renderHtml(full, NO_ART);
		expect(
			[...html.matchAll(/<span class="cv-w">([^<]*)<\/span>/g)].map(
				(m) => m[1],
			),
		).toEqual(["Not usable yet", "Adopt", "Keep yours"]);
		expect(html).toMatch(
			/class="row-name"[^>]*>.*?<\/button><\/span>\s*<span class="c-verdict cv-/,
		);
		expect(html).toContain("<div>Verdict</div>");
	});

	test("[R-11] a gain without a card: the text says once that its dependence on the fight was not checked", () => {
		const line =
			"Verdicts: a gain that is not under Top differences may also depend on the fight; that was not checked.";
		expect(table.split("\n").filter((l) => l === line)).toHaveLength(1);
		expect(renderHtml(full, NO_ART).split(line)).toHaveLength(2);
	});
});

test("[R-11-row-verdict] a piece that only pays off with the whole change does not say Keep yours", () => {
	const piece = (instead: string, verdict: "keep-yours" | "adopt") =>
		rowVerdict(entry({ verdict, instead }));
	expect(
		piece("Do this instead: change both rings together", "keep-yours"),
	).toEqual({ kind: "wait", label: "Not alone", detail: "change both rings" });
	expect(
		piece("Do this instead: make the whole support swap", "keep-yours").detail,
	).toBe("make the whole support swap");
	expect(
		piece("Do this instead: change both rings together", "adopt").label,
	).toBe("Adopt");
	expect(
		piece("Careful: changing Ring 1 alone gains more", "keep-yours").label,
	).toBe("Keep yours");
});
