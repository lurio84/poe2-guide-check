import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";

// R-18 citation checker & shipped prompt. Rules: spec/R-18.md (contract archived in contracts/archive/R-18-cite.md);
//
// Target tests written before the implementation.
// src/explain/citations.ts does not exist yet, so it is loaded with a dynamic import inside each
// test (a missing module fails the test at runtime, not `npm run typecheck`).

type CheckLetter = "a" | "b" | "c" | "d" | "e" | "f";
type Violation = {
	check: CheckLetter;
	line: number;
	text: string;
};

type SummaryRow = {
	key: string;
	name: string;
	category: string;
	dpsPct: number;
	ehpPct: number;
};

type SummaryUnit = {
	id: string;
	kind: string;
	op?: string;
	slot?: string;
	name?: string;
	target?: number | null;
	measuredBy?: "compare";
	rowKeys?: string[];
	reason?: string;
	note?: string;
};

type Summary = {
	basis: CompareReport["basis"];
	dpsStat: CompareReport["dpsStat"];
	weaponSetMapping: CompareReport["weaponSetMapping"];
	mainSkill: CompareReport["mainSkill"];
	dpsComparable: boolean;
	unmappedRows: string[];
	path: string;
	rows: SummaryRow[];
	zeroRows: string[];
	config: CompareReport["config"];
	units: SummaryUnit[];
	itemMods: Record<string, { guide: string[]; user: string[] }>;
	dropped: { itemModSlots: number };
};

type CheckInput = {
	guideText: string;
	report: CompareReport;
	summary: Summary;
};

const CITATIONS_TS = "../../src/explain/citations.ts";
const loadCitations = async () =>
	(await import(/* @vite-ignore */ CITATIONS_TS)) as {
		checkExplanation: (md: string, input: CheckInput) => Violation[];
	};

const SYNTHETIC_GUIDE = [
	"[00] Welcome to the synthetic frost build overview for testing.",
	"[02] Take the Iron Will keystone early because it scales spell power cleanly.",
	"[05] Your helmet needs cold resistance and life before entering high maps.",
	"[10] Swap the secondary wand only during boss phases for curse uptime.",
].join("\n");

const makeRow = (
	key: string,
	category: string,
	name: string,
	dpsPercent: number,
	ehpPercent: number,
	zero = false,
): Row => ({
	key,
	category,
	name,
	dps: zero ? 0 : dpsPercent * 100,
	dpsPercent: zero ? 0 : dpsPercent,
	ehp: zero ? 0 : ehpPercent * 100,
	ehpPercent: zero ? 0 : ehpPercent,
	perPoint: zero ? null : dpsPercent * 100,
	ehpPerPoint: zero ? null : ehpPercent * 100,
	zero,
});

function buildFixture(opts: { dpsComparable?: boolean } = {}): CheckInput {
	const dpsComparable = opts.dpsComparable ?? true;
	const rows: Row[] = [
		makeRow("node:101", "Tree", "Iron Will", 12.5, 1.2),
		makeRow("node:202", "Tree", "Minor Travel", 0, 0, true),
	];
	const config: CompareReport["config"] = [
		{
			key: "conditionEnemyBlinded",
			label: "Enemy is Blinded",
			guide: true,
			user: null,
			setBy: "guide",
			same: false,
		},
	];
	const mainSkill: CompareReport["mainSkill"] = {
		guide: {
			group: 1,
			gem: "Frostbolt",
			CombinedDPS: 123456.78,
			FullDPS: 0,
			TotalDPS: 123456.78,
		},
		user: {
			group: 1,
			gem: dpsComparable ? "Frostbolt" : "Spark",
			CombinedDPS: 98765.43,
			FullDPS: 0,
			TotalDPS: 98765.43,
		},
	};
	const basis: CompareReport["basis"] = {
		config: "each build's own active set",
		preset: "none",
		configSetId: { guide: "1", user: "1" },
	};
	const report: CompareReport = {
		basis,
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill,
		dpsComparable,
		config,
		units: [
			{
				kind: "tree",
				op: "add",
				target: 101,
				name: "Iron Will",
				nodes: [101],
				shared: [],
				orphans: [],
				measuredBy: "compare",
				rowKeys: ["node:101"],
			},
			{
				kind: "item",
				slot: "Helmet",
				user: {
					name: "Synthetic Crown",
					rarity: "RARE",
					text: "Rarity: RARE\nSynthetic Crown\nIron Circlet\n+40 to maximum Life",
				},
				guide: {
					name: "Synthetic Crown",
					rarity: "RARE",
					text: "Rarity: RARE\nSynthetic Crown\nIron Circlet\n+80 to maximum Life\n+30% to Cold Resistance",
				},
				sameName: true,
				measuredBy: "none",
				reason: "same-name-item",
			},
		],
		rows,
		unmappedRows: [],
	};

	const summary: Summary = {
		basis,
		dpsStat: report.dpsStat,
		weaponSetMapping: report.weaponSetMapping,
		mainSkill,
		dpsComparable,
		unmappedRows: [],
		path: "/tmp/synthetic-compare.json",
		rows: [
			{
				key: "node:101",
				name: "Iron Will",
				category: "Tree",
				dpsPct: 12.5,
				ehpPct: 1.2,
			},
		],
		zeroRows: ["node:202"],
		config,
		units: [
			{
				id: "tree:Iron Will",
				kind: "tree",
				op: "add",
				target: 101,
				name: "Iron Will",
				measuredBy: "compare",
				rowKeys: ["node:101"],
			},
			{
				id: "item:Helmet",
				kind: "item",
				slot: "Helmet",
				reason: "same-name-item",
			},
		],
		itemMods: {
			Helmet: {
				guide: ["+80 to maximum Life", "+30% to Cold Resistance"],
				user: ["+40 to maximum Life"],
			},
		},
		dropped: { itemModSlots: 0 },
	};

	return { guideText: SYNTHETIC_GUIDE, report, summary };
}

describe("R-18 citation checker & shipped prompt", () => {
	test("[R-18] a verbatim guide quote within its marker passes and a misspelled or off-marker quote fails (a)", async () => {
		const { checkExplanation } = await loadCitations();
		const input = buildFixture();

		// Passing: exact marker [02], marker ±1 (03 covers [02]), and marker "-" (whole text),
		// with case/punctuation differences normalized away.
		const passing = [
			"## Top changes",
			"- Allocate `Iron Will` {{row:node:101}} {{guide:02|Take the Iron Will keystone early}}",
			"- Keep spell scaling {{row:node:101}} {{guide:03|take the iron will keystone early, because it scales}}",
			"- Check resistances {{unit:item:Helmet}} {{guide:-|your helmet needs cold resistance and life}}",
		].join("\n");
		expect(checkExplanation(passing, input)).toEqual([]);

		// Failing: misspelled word in quote.
		const misspelled = [
			"## Top changes",
			"- Allocate `Iron Will` {{row:node:101}} {{guide:02|Take the Iron Wyll keystone early}}",
		].join("\n");
		const misspelledViolations = checkExplanation(misspelled, input);
		expect(misspelledViolations.some((v) => v.check === "a")).toBe(true);

		// Failing: verbatim quote, but marker [10] is outside [02] ±1.
		const offMarker = [
			"## Top changes",
			"- Allocate `Iron Will` {{row:node:101}} {{guide:10|Take the Iron Will keystone early}}",
		].join("\n");
		const offMarkerViolations = checkExplanation(offMarker, input);
		expect(offMarkerViolations.some((v) => v.check === "a")).toBe(true);

		// Failing: quote under 4 words.
		const tooShort = [
			"## Top changes",
			"- Allocate `Iron Will` {{row:node:101}} {{guide:02|Iron Will keystone}}",
		].join("\n");
		const tooShortViolations = checkExplanation(tooShort, input);
		expect(tooShortViolations.some((v) => v.check === "a")).toBe(true);
	});

	test("[R-18] a row of loopRows, or one a headline list names, can be cited (b)", async () => {
		const { checkExplanation } = await loadCitations();
		const input = buildFixture();
		const summary = {
			...input.summary,
			loopRows: [{ key: "loop:item set", name: "Weapons", units: [] }],
			top: ["loop:item set", "loop:gem"],
			keepYours: ["loop:charm"],
		};
		const cite = (key: string) =>
			checkExplanation(`## Top changes\n- Change it {{row:${key}}}`, {
				...input,
				summary: summary as typeof input.summary,
			});
		for (const key of ["loop:item set", "loop:gem", "loop:charm"])
			expect(cite(key), key).toEqual([]);
		expect(cite("loop:other").map((v) => v.check)).toEqual(["b"]);
	});

	test("[R-18] an unknown row key, unit id or unresolvable field path fails (b)", async () => {
		const { checkExplanation } = await loadCitations();
		const input = buildFixture();

		// Passing: valid row, unit, config, and field tags.
		const passing = [
			"## Top changes",
			"- Allocate `Iron Will` {{row:node:101}} {{unit:tree:Iron Will}}",
			"## Numbers to distrust",
			"- Guide enables blind {{config:conditionEnemyBlinded}} on `Frostbolt` {{field:mainSkill.guide.gem}}",
		].join("\n");
		expect(checkExplanation(passing, input)).toEqual([]);

		// Failing: unknown row key.
		const badRow = [
			"## Top changes",
			"- Allocate missing node {{row:node:99999}}",
		].join("\n");
		expect(checkExplanation(badRow, input).some((v) => v.check === "b")).toBe(
			true,
		);

		// Failing: unknown unit id.
		const badUnit = [
			"## Not measured",
			"- Missing slot {{unit:item:Nonexistent}}",
		].join("\n");
		expect(checkExplanation(badUnit, input).some((v) => v.check === "b")).toBe(
			true,
		);

		// Failing: unknown config key.
		const badConfig = [
			"## Numbers to distrust",
			"- Unknown config flag {{config:notARealConfigKey}}",
		].join("\n");
		expect(
			checkExplanation(badConfig, input).some((v) => v.check === "b"),
		).toBe(true);

		// Failing: unresolvable dotted field path.
		const badField = [
			"## Numbers to distrust",
			"- Missing stat {{field:mainSkill.guide.nonexistentField}}",
		].join("\n");
		expect(checkExplanation(badField, input).some((v) => v.check === "b")).toBe(
			true,
		);
	});

	test("[R-18] a top change without a tag fails (c)", async () => {
		const { checkExplanation } = await loadCitations();
		const input = buildFixture();

		// assumed: list items under "## Top changes" are markdown bullet ("- ") lines.
		const passing = [
			"## Top changes",
			"- Allocate `Iron Will` for +12.5% DPS {{row:node:101}}",
			"- Upgrade helmet resistances {{guide:05|Your helmet needs cold resistance and life}}",
		].join("\n");
		expect(checkExplanation(passing, input)).toEqual([]);

		const failing = [
			"## Top changes",
			"- Allocate `Iron Will` for +12.5% DPS {{row:node:101}}",
			"- Upgrade your helmet for better survivability.",
		].join("\n");
		const violations = checkExplanation(failing, input);
		expect(violations.some((v) => v.check === "c")).toBe(true);
	});

	test('[R-18] a distrust item without a tag or "to review" fails (d)', async () => {
		const { checkExplanation } = await loadCitations();
		const input = buildFixture();

		// assumed: list items under "## Numbers to distrust" are markdown bullet ("- ") lines.
		const passing = [
			"## Numbers to distrust",
			"- Guide sets blind enabled {{config:conditionEnemyBlinded}}",
			"- Movement speed is not modeled in PoB: to review",
		].join("\n");
		expect(checkExplanation(passing, input)).toEqual([]);

		const failing = [
			"## Numbers to distrust",
			"- Guide sets blind enabled {{config:conditionEnemyBlinded}}",
			"- Movement speed feels inflated in this comparison.",
		].join("\n");
		const violations = checkExplanation(failing, input);
		expect(violations.some((v) => v.check === "d")).toBe(true);
	});

	test("[R-18] a number on an item citing only unmeasured units fails (e)", async () => {
		const { checkExplanation } = await loadCitations();
		const input = buildFixture();

		// Passing: item citing only an unmeasured unit carries no number;
		// item citing a measured row alongside it may carry a number.
		// assumed: markdown bullet prefix "- " is used so numbers appear only in item body text.
		const passing = [
			"## Top changes",
			"- Allocate `Iron Will` (+12.5% DPS) and check helmet {{row:node:101}} {{unit:item:Helmet}}",
			"## Not measured",
			"- `Helmet` is not measured by PoB {{unit:item:Helmet}}",
		].join("\n");
		expect(checkExplanation(passing, input)).toEqual([]);

		// Failing: item cites only an unmeasured unit and includes a number.
		const failing = [
			"## Not measured",
			"- `Helmet` adds +15% EHP and is not measured {{unit:item:Helmet}}",
		].join("\n");
		const violations = checkExplanation(failing, input);
		expect(violations.some((v) => v.check === "e")).toBe(true);
	});

	test("[R-18] a main-skill DPS value fails (f) only when dpsComparable is false", async () => {
		const { checkExplanation } = await loadCitations();

		const comparable = buildFixture({ dpsComparable: true });
		const notComparable = buildFixture({ dpsComparable: false });

		// Passing when dpsComparable is true: mainSkill DPS values are allowed.
		const withMainSkillDps = [
			"## Top changes",
			"- Allocate `Iron Will` (+12.5% DPS; guide 123,456.78 vs user 98,765.43) {{row:node:101}}",
		].join("\n");
		expect(checkExplanation(withMainSkillDps, comparable)).toEqual([]);

		// Passing when dpsComparable is false: per-row DPS % is allowed when no mainSkill DPS value appears.
		const perRowOnly = [
			"## Top changes",
			"- Allocate `Iron Will` (+12.5% DPS) {{row:node:101}}",
		].join("\n");
		expect(checkExplanation(perRowOnly, notComparable)).toEqual([]);

		// Failing when dpsComparable is false: exact JSON value appears.
		const rawValue = [
			"## Top changes",
			"- Guide `Frostbolt` sits at 123456.78 DPS {{row:node:101}}",
		].join("\n");
		expect(
			checkExplanation(rawValue, notComparable).some((v) => v.check === "f"),
		).toBe(true);

		// Failing when dpsComparable is false: rounded with thousands separators (0 and 1 decimals).
		const roundedWithCommas = [
			"## Top changes",
			"- Guide DPS is 123,457 versus user 98,765.4 {{row:node:101}}",
		].join("\n");
		expect(
			checkExplanation(roundedWithCommas, notComparable).some(
				(v) => v.check === "f",
			),
		).toBe(true);
	});

	test("[R-18] the shipped prompt names every tag kind and the four headings", () => {
		const prompt = readFileSync("prompts/r18-explain.md", "utf8");
		for (const tag of [
			"{{guide:",
			"{{row:",
			"{{unit:",
			"{{config:",
			"{{field:",
		]) {
			expect(prompt).toContain(tag);
		}
		for (const heading of [
			"## Top changes",
			"## Not measured",
			"## Numbers to distrust",
			"## Guide breakpoints",
		]) {
			expect(prompt).toContain(heading);
		}
	});
});
