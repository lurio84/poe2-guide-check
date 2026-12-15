import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { configLabel } from "../../src/compare/report.ts";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { cleanPobLabel, parseConfigLabels } from "../../src/config/ifskill.ts";
import { renderHtml } from "../../src/report/html.ts";
import { HTML_JS } from "../../src/report/html-script.ts";
import {
	buildFullReport,
	flagsLegend,
	GGG_NOTICE,
	renderMarkdown,
	renderPlainSummary,
	renderProfiles,
} from "../../src/report/render.ts";
import {
	BUG_FORM_TEXT,
	BUG_FORM_URL,
	DISCUSSIONS_TEXT,
	DISCUSSIONS_URL,
	type VersionCheck,
} from "../../src/version.ts";

// First-visitor walkthrough (F2, mapping preset), 2026-12-11: wording and label fixes. No number changes.

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function row(o: Partial<Row> & { key: string }): Row {
	return {
		category: "Item",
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

const pair = {
	guide: { CombinedDPS: 100, TotalEHP: 1000 },
	user: { CombinedDPS: 250, TotalEHP: 1500 },
};

function makeCompare(rows: Row[]): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "mapping",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 100,
				FullDPS: 0,
				TotalDPS: 100,
			},
			user: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 250,
				FullDPS: 0,
				TotalDPS: 250,
			},
		},
		dpsComparable: true,
		config: [
			{
				key: "multiplierRage",
				label: "multiplierRage",
				guide: 20,
				user: null,
				setBy: "guide",
				same: false,
			},
		],
		profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
		units: [],
		rows,
		unmappedRows: [],
	} as unknown as CompareReport;
}

const adopt = row({
	key: "item:Amulet",
	name: "Amulet",
	dps: 5,
	dpsPercent: 5,
});
const illegal = row({
	key: "support:7:Minion Pact II",
	category: "Support",
	name: "Minion Pact II",
	dpsPercent: 35,
	illegal: true,
});
const tied = row({
	key: "item:Belt",
	name: "Belt",
	dpsPercent: 4,
	ehpPercent: -4,
});

describe("[R-11] walkthrough fixes", () => {
	test("[R-11] flags legend explains illegal, only when present", () => {
		const e = (flags: string[]) =>
			({ source: "compare", flags }) as unknown as Parameters<
				typeof flagsLegend
			>[0][number];
		expect(flagsLegend([e(["illegal"])])).toContain(
			"`illegal` = adds a support to a skill group that already has 5 supports in your build, so it can't be done as-is",
		);
		expect(flagsLegend([e([])])).toBeUndefined();
		expect(flagsLegend([e(["ambiguous"])])).toBeUndefined();
	});

	test("[R-11] detail-panel script gives known flags a readable explanation", () => {
		expect(HTML_JS).toContain("function flagHelp(");
		expect(HTML_JS).toContain("already has 5 supports in your build");
		expect(HTML_JS).toContain('title="');
	});

	test("[R-32e] detail-panel script explains the partial-guide flags in plain words", () => {
		expect(HTML_JS).toContain(
			'f === "partial-guide-skipped-support") return "',
		);
		expect(HTML_JS).toContain('f === "partial-guide-understated") return "');
		expect(HTML_JS).toContain("does not know yet");
		expect(HTML_JS).toContain('" txt"');
		expect(HTML_JS).toContain("without runes, quality or implicits");
	});

	test("[R-11] skipped-rows line appears only when rows were skipped", () => {
		const withSkipped = renderMarkdown(
			buildFullReport(makeCompare([adopt, illegal, tied]), version),
		);
		const line = withSkipped
			.split("\n")
			.find((l) => l.startsWith("Not shown above: "));
		expect(line).toBe(
			"Not shown above: 2 ranked rows are flagged (illegal or ambiguous) or mixed (tied DPS and EHP), so they are listed only in Ranked differences.",
		);
		const none = renderMarkdown(buildFullReport(makeCompare([adopt]), version));
		expect(none).not.toContain("Not shown above");
		const html = renderHtml(
			buildFullReport(makeCompare([adopt, illegal]), version),
		);
		expect(html).toContain("Not shown above: 1 ranked row is flagged");
	});

	test("[R-11] reports link to the bug form and Discussions, GGG notice kept", () => {
		expect(BUG_FORM_URL).toBe(
			"https://github.com/lurio84/poe2-guide-check/issues/new?template=bug.yml",
		);
		expect(DISCUSSIONS_URL).toBe(
			"https://github.com/lurio84/poe2-guide-check/discussions",
		);
		const full = buildFullReport(makeCompare([adopt]), version);
		const md = renderMarkdown(full);
		expect(md).toContain(BUG_FORM_TEXT);
		expect(md).toContain(DISCUSSIONS_TEXT);
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
		const html = renderHtml(full);
		// the report loads nothing over the network (R-11-html): the URLs are copyable text, not anchors
		expect(html).toContain(`<code>${BUG_FORM_TEXT}</code>`);
		expect(html).toContain(`<code>${DISCUSSIONS_TEXT}</code>`);
		expect(html).not.toMatch(/https?:\/\//);
		expect(html).toContain(
			"affiliated with or endorsed by Grinding Gear Games",
		);
	});

	test("[R-11] app footer links to the bug form and Discussions", () => {
		const page = readFileSync("browser/page/index.html", "utf8");
		expect(page).toContain(`href="${BUG_FORM_URL}"`);
		expect(page).toContain(`href="${DISCUSSIONS_URL}"`);
		expect(page).toContain(
			"This product isn't affiliated with or endorsed by Grinding Gear Games in any way.",
		);
	});

	test("[R-11] config labels come from PoB's ConfigOptions, colour codes stripped", () => {
		const src = [
			'\t{ var = "multiplierRage", type = "count", label = "^xFF9922Rage:", ifPlayerFlag = "x" },',
			'\t{ var = "enemyIsBoss", type = "list", label = "^7Enemy is a Boss:" },',
			'\t{ var = "noLabel", type = "check" },',
		].join("\n");
		const labels = parseConfigLabels(src);
		expect(labels.get("multiplierRage")).toBe("Rage");
		expect(labels.get("enemyIsBoss")).toBe("Enemy is a Boss");
		expect(labels.has("noLabel")).toBe(false);
		expect(cleanPobLabel("^x1234AB Foo ^7bar")).toBe("Foo bar");
		const none = new Map<string, Row>();
		expect(configLabel("multiplierRage", none, labels)).toBe("Rage");
		expect(configLabel("unknownKey", none, labels)).toBe("unknownKey");
	});

	test("[R-11] the Option cell is never blank", () => {
		const md = renderMarkdown(buildFullReport(makeCompare([adopt]), version));
		const line = md
			.split("\n")
			.find((l) => l.includes("`multiplierRage`") && l.startsWith("| "));
		expect(line).toBeDefined();
		expect(line?.split("|")[1]?.trim()).toBe("multiplierRage");
	});

	test("[R-31] Spirit summary names the side that is over", () => {
		const base = {
			dpsRatio: 2.5,
			ehpRatio: 1.5,
			profile: "realistic" as const,
			preset: "mapping",
		};
		const both = renderPlainSummary({
			...base,
			spiritOver: { guide: true, user: true },
		});
		expect(both).toContain(
			"Spirit is over budget in both your build and the guide's, so the DPS and EHP shown for both may be higher than in game.",
		);
		expect(
			renderPlainSummary({ ...base, spiritOver: { guide: false, user: true } }),
		).toContain(
			"Your Spirit is over budget, so only your DPS and EHP may be higher than in game (the guide's are not affected).",
		);
		expect(
			renderPlainSummary({ ...base, spiritOver: { guide: true, user: false } }),
		).toContain(
			"The guide's Spirit is over budget, so only the guide's DPS and EHP may be higher than in game (yours are not affected).",
		);
	});

	test("[R-11] profile table uses plain headers and row labels", () => {
		const text = renderProfiles(makeCompare([]).profiles as never).join("\n");
		expect(text).toContain(
			"| Profile | Guide DPS | Guide EHP | User DPS | User EHP |",
		);
		expect(text).toContain("| Guide's own settings |");
		expect(text).toContain("| Path of Building defaults |");
		expect(text).not.toContain("CombinedDPS |");
		expect(text).toContain("CombinedDPS and EHP is its TotalEHP");
	});
});
