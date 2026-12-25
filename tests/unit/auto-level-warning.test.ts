import { describe, expect, test } from "vitest";
import { isAutoLevel, savedAtLevel } from "../../src/auto-level.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { autoLevelWarning } from "../../src/report/auto-level.ts";
import { buildFullReport, reportJson } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-06-auto-level (spec/R-06.md): the numbers are for another level than the one the player's code says.
// tests/unit/report-first-screen-words.test.ts has the Markdown and the HTML, tests/engine/auto-level.test.ts a real build.

const TEXT =
	"Your code says level 90, but Path of Building sets your level from your passives, so your numbers are for level 57. If that is not your level, set it by hand in Path of Building and copy the code again.";
const VERSION = {
	tree: { guide: "1_0", user: "1_0" },
	target: { guide: "0_1", user: "0_1" },
	warnings: [],
} as unknown as VersionCheck;

const side = (level: number) => ({
	level,
	passivePoints: 60,
	ascendancyPoints: 4,
	weaponSet1Points: 0,
	weaponSet2Points: 0,
});
const skill = {
	group: 1,
	gem: "Spark",
	CombinedDPS: 1,
	FullDPS: 0,
	TotalDPS: 1,
};
const compare = (user: object, guide: object = side(95)) =>
	({
		basis: { config: "x", preset: "none", configSetId: {} },
		tree: { guide, user },
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill, user: skill },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
	}) as unknown as CompareReport;

describe("[R-06-auto-level] the level of the numbers is not the one in the player's code", () => {
	test("[R-06-auto-level] says both levels and what to do", () => {
		expect(autoLevelWarning(compare({ ...side(57), savedLevel: 90 }))).toBe(
			TEXT,
		);
	});

	test("[R-06-auto-level] nothing when the code's level is the one used, nor for the guide's", () => {
		expect(autoLevelWarning(compare(side(57)))).toBeUndefined();
		expect(
			autoLevelWarning(compare(side(57), { ...side(57), savedLevel: 90 })),
		).toBeUndefined();
		expect(autoLevelWarning({})).toBeUndefined();
	});

	test("[R-06-auto-level] the MCP summary and report.json carry it, only then", () => {
		const other = compare({ ...side(57), savedLevel: 90 });
		const mcp = (c: CompareReport) => JSON.parse(summarize(c, "r.json"));
		const json = (c: CompareReport) =>
			reportJson(c, buildFullReport(c, VERSION)).warnings ?? [];
		expect(mcp(other).autoLevelWarning).toBe(TEXT);
		expect(json(other)).toContain(TEXT);
		expect(mcp(compare(side(57)))).not.toHaveProperty("autoLevelWarning");
		expect(json(compare(side(57)))).not.toContain(TEXT);
	});
});

describe("[R-06-auto-level] the code saved at the level Path of Building shows", () => {
	const rest = '<Notes><Build level="3"/></Notes></PathOfBuilding2>';

	test("[R-06-auto-level] only the level and who sets it change", () => {
		const xml = `<PathOfBuilding2><!-- <Build level="1"/> --><Build ascendClassName="Oracle" characterLevelAutoMode="true" level='90' mainSocketGroup="2"><PlayerStat stat="Life" value="1"/></Build>${rest}`;
		const out = savedAtLevel(xml, 57);
		expect(out).toBe(
			`<PathOfBuilding2><!-- <Build level="1"/> --><Build level="57" characterLevelAutoMode="false" ascendClassName="Oracle" mainSocketGroup="2"><PlayerStat stat="Life" value="1"/></Build>${rest}`,
		);
		expect([isAutoLevel(xml), isAutoLevel(out)]).toEqual([true, false]);
	});

	test("[R-06-auto-level] a code without those attributes has a level of its own", () => {
		const xml = `<PathOfBuilding2><Build/>${rest}`;
		expect(isAutoLevel(xml)).toBe(false);
		expect(savedAtLevel(xml, 57)).toBe(
			`<PathOfBuilding2><Build level="57" characterLevelAutoMode="false"/>${rest}`,
		);
	});
});
