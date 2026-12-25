import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { type SummarizableReport, summarize } from "../../src/mcp/summary.ts";
import {
	looksLikeLevelingStage,
	stageWarning,
} from "../../src/report/stage-warning.ts";

const sets = (...titles: string[]) =>
	titles.map((title, i) => ({ id: String(i + 1), title }));

const basis = (titles: Record<string, string[]>): CompareReport["basis"] => ({
	config: "each build's own active set",
	preset: "none",
	configSetId: { guide: "1", user: "1" },
	guideSets: {
		used: { tree: "1", skills: "1", items: "1", config: "1" },
		available: {
			tree: sets(...(titles.tree ?? [""])),
			skills: sets(...(titles.skills ?? [""])),
			items: sets(...(titles.items ?? [""])),
			config: sets(...(titles.config ?? [""])),
		},
	},
});

const tree = (level: number) =>
	({ user: { level } }) as unknown as CompareReport["tree"];

const all = ["Level 1-6", "Level 6-14", "^7Endgame"];
const f6 = () => basis({ tree: all, skills: all, items: all, config: all });

describe("levelling-stage titles", () => {
	test.each([
		"Level 1-6",
		"Lvl 14 - 31",
		"1-31",
		"1-31 Bow",
		"1-31: Bow",
		"up to 45",
		"^xFF9922Level ^71-6",
		"Levelling",
		"leveling gear",
		"Campaign",
		"Act4",
		"Act 2",
	])("[R-19] %s is a stage for a level 90 character", (title) => {
		expect(looksLikeLevelingStage(title, 90)).toBe(true);
	});

	test.each([
		"T15 maps",
		"T15-16 maps",
		"0.5",
		"Budget 10 div",
		"Budget 10-20 div",
		"10-20 div budget",
		"T1-15 maps",
		"31-1 Bow",
		"0-5 Bow",
		"1-31x",
		"up to 45 div",
		"Level 90+",
		"Level 85-100",
		"Gem level 20",
		"Endgame",
		"Post-campaign",
		"",
	])("[R-19] %s is not", (title) => {
		expect(looksLikeLevelingStage(title, 90)).toBe(false);
	});

	test("[R-19] the range is measured against the user's level", () => {
		expect(looksLikeLevelingStage("Level 14-31", 20)).toBe(false);
		expect(looksLikeLevelingStage("Level 14-31", 36)).toBe(false);
		expect(looksLikeLevelingStage("Level 14-31", 37)).toBe(true);
		expect(looksLikeLevelingStage("Campaign", 67)).toBe(false);
	});

	test("[R-19] a set for level 80 or more, or named endgame, is never a levelling stage", () => {
		expect(looksLikeLevelingStage("Level 79", 98)).toBe(true);
		for (const title of [
			"Level 80",
			"Level 85 gear",
			"Level 92 Endgame",
			"End-game (level 70)",
		])
			expect(looksLikeLevelingStage(title, 98)).toBe(false);
	});
});

describe("levelling-stage notice", () => {
	test("[R-19] one notice naming the endgame set", () => {
		expect(stageWarning({ basis: f6(), tree: tree(90) })).toBe(
			'This guide is compared on its "Level 1-6" sets, but your character is level 90, so the advice below may not fit you. The guide\'s code also has "Endgame" and 1 more. To compare one of those: open the guide in Path of Building, select those sets, and copy its code again (on the command line: --guide-tree, --guide-skills, --guide-items, --guide-config).',
		);
	});

	test("[R-19] [R-06-auto-level] a level Path of Building took from the passives is not called the character's", () => {
		const auto = {
			user: { level: 57, savedLevel: 90 },
		} as unknown as CompareReport["tree"];
		expect(stageWarning({ basis: f6(), tree: auto })).toMatch(
			/^This guide is compared on its "Level 1-6" sets, but your numbers are for level 57, so the advice below may not fit you\. /,
		);
	});

	test("[R-19] none at level 20 on Level 14-31, or without another set", () => {
		const stage = basis({ tree: ["Level 14-31", "Endgame"] });
		expect(stageWarning({ basis: stage, tree: tree(20) })).toBeUndefined();
		const only = basis({ tree: ["Level 1-6"] });
		expect(stageWarning({ basis: only, tree: tree(90) })).toBeUndefined();
	});

	test("[R-19] different titles are each named", () => {
		const b = basis({
			tree: ["Level 1-6", "Endgame"],
			items: ["Act 3", "Endgame"],
		});
		expect(stageWarning({ basis: b, tree: tree(90) })).toContain(
			'its passive tree "Level 1-6" and item set "Act 3", but',
		);
	});

	test("[R-19] .build guides are skipped", () => {
		expect(
			stageWarning({
				basis: { ...f6(), guideSource: "build-file" },
				tree: tree(90),
			}),
		).toBeUndefined();
	});

	test("[R-19] the MCP summary carries the notice", () => {
		const report: SummarizableReport = {
			basis: f6(),
			tree: tree(90),
			dpsStat: "CombinedDPS",
			weaponSetMapping: "identity",
			mainSkill: {
				guide: {
					group: 1,
					gem: "Spark",
					CombinedDPS: 1,
					FullDPS: 0,
					TotalDPS: 1,
				},
				user: {
					group: 1,
					gem: "Spark",
					CombinedDPS: 1,
					FullDPS: 0,
					TotalDPS: 1,
				},
			},
			dpsComparable: true,
			config: [],
			units: [],
			rows: [],
			unmappedRows: [],
		} as SummarizableReport;
		const out = JSON.parse(summarize(report, "/tmp/r.json"));
		expect(out.levelStageWarning).toContain('"Level 1-6" sets');
	});
});
