import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import {
	applyGuideSets,
	guideStages,
	linkedStages,
	stageNameOf,
} from "../../src/guide-sets.ts";
import { type BuildInfo, parseBuild } from "../../src/parse.ts";
import { guideStageLine } from "../../src/report/render.ts";
import { multisetXml } from "../engine/_multiset.ts";

// R-19 "Guide stages" (spec/R-19.md): sets linked the way PoB links loadouts.

type Titles = Partial<Record<"tree" | "skills" | "items" | "config", string[]>>;
/** Sets with ids 1..n; the ids of skills start at 11, items at 21, config at 31, so a mix-up shows. */
const lists = (t: Titles) => {
	const refs = (titles: string[] = [""], from = 1) =>
		titles.map((title, i) => ({ id: String(from + i), title }));
	return {
		tree: refs(t.tree),
		skills: refs(t.skills, 11),
		items: refs(t.items, 21),
		config: refs(t.config, 31),
	};
};
const build = (t: Titles, treeVersions: string[] = []): BuildInfo => {
	const l = lists(t);
	return {
		level: 90,
		className: "Monk",
		ascendClassName: "None",
		targetVersion: "0_1",
		mainSocketGroup: 1,
		specs: l.tree.map((s, i) => ({
			...s,
			treeVersion: treeVersions[i] ?? "1_0",
		})),
		skillSets: l.skills,
		itemSets: l.items,
		configSets: l.config,
		active: {
			specId: "1",
			skillSetId: "11",
			itemSetId: "21",
			configSetId: "31",
		},
	};
};

describe("R-19 linked stages", () => {
	test("[R-19] sets with the same title are one stage, whatever their order or id", () => {
		expect(
			linkedStages(
				lists({
					tree: ["Act 1", "Endgame"],
					skills: ["Endgame", "Act 1"],
					items: [" act 1 ", "ENDGAME"],
				}),
			),
		).toEqual([
			{ name: "Act 1", sets: { tree: "1", skills: "12", items: "21" } },
			{ name: "Endgame", sets: { tree: "2", skills: "11", items: "22" } },
		]);
	});

	test("[R-19] sets are linked by PoB's {link}, one stage per link", () => {
		expect(
			linkedStages(
				lists({
					tree: ["Early {1}", "Final {2,3}"],
					skills: ["Starter gems {1}", "Final gems {2,3}"],
					items: ["Cheap {1}", "Boss {2}", "Map {3}"],
				}),
			),
		).toEqual([
			{ name: "Early", sets: { tree: "1", skills: "11", items: "21" } },
			{ name: "Final {2}", sets: { tree: "2", skills: "12", items: "22" } },
			{ name: "Final {3}", sets: { tree: "2", skills: "12", items: "23" } },
		]);
	});

	test("[R-19] a title without a partner, or shared by two sets, links nothing", () => {
		expect(
			linkedStages(
				lists({
					tree: ["Act 1", "Endgame", "Budget"],
					skills: ["Act 1", "Endgame", "Endgame"],
				}),
			),
		).toEqual([{ name: "Act 1", sets: { tree: "1", skills: "11" } }]);
		expect(
			linkedStages(lists({ tree: ["A", "B"], items: ["C", "D"] })),
		).toEqual([]);
	});

	test("[R-19] a kind with a single set goes with every stage; with one tree the next kind names them", () => {
		expect(linkedStages(lists({ tree: ["", "^7Endgame"] }))).toEqual([
			{ name: "Default", sets: { tree: "1" } },
			{ name: "Endgame", sets: { tree: "2" } },
		]);
		expect(
			linkedStages(
				lists({ items: ["Budget", "Mirror"], config: ["Mirror", "Budget"] }),
			),
		).toEqual([
			{ name: "Budget", sets: { items: "21", config: "32" } },
			{ name: "Mirror", sets: { items: "22", config: "31" } },
		]);
		expect(linkedStages(lists({}))).toEqual([]);
	});

	test("[R-19] stages with the same name are told apart by their tree", () => {
		expect(
			linkedStages(lists({ tree: ["", "", "Endgame"] })).map((s) => s.name),
		).toEqual([
			"Default (passive tree 1)",
			"Default (passive tree 2)",
			"Endgame",
		]);
	});
});

describe("R-19 stages to offer", () => {
	test("[R-19] a guide with one set of each kind, or with Early Access trees only, offers nothing", () => {
		expect(guideStages(build({}))).toBeUndefined();
		expect(
			guideStages(build({ tree: ["A", "B"] }, ["0_5", "0_4"])),
		).toBeUndefined();
		const f4 = decodeShareCode(
			readFileSync("tests/fixtures/F4/guide.txt", "utf8"),
		);
		expect(guideStages(parseBuild(f4))).toBeUndefined();
	});

	test("[R-19] the synthetic guide: five stages by title, the active sets are the saved one", () => {
		const list = guideStages(parseBuild(multisetXml));
		expect(list?.stages.map((s) => [s.name, s.saved])).toEqual([
			["Act1", false],
			["Act2", false],
			["Act3", true],
			["Act4", false],
			["Act5", false],
		]);
		// item set 3 is titled "Act4": by title, never by position
		expect(list?.stages[3]?.sets).toEqual({
			tree: "4",
			skills: "3",
			items: "3",
			config: "3",
		});
		expect(list?.pickEach).toBe(false);
	});

	test("[R-19] F6: only the 1.0 stage can be compared, the rest is still reachable part by part", () => {
		const f6 = decodeShareCode(
			readFileSync("tests/fixtures/F6/guide.txt", "utf8"),
		);
		const list = guideStages(parseBuild(f6));
		expect(
			list?.stages.filter((s) => !s.earlyAccess).map((s) => s.name),
		).toEqual(["Level 1-6"]);
		expect(list?.stages.find((s) => s.name === "Endgame")?.sets).toEqual({
			tree: "6",
			skills: "5",
			items: "5",
			config: "5",
		});
		expect(list?.pickEach).toBe(true);
	});

	test("[R-19] active sets of different stages are saved as a mix; loose sets ask for part by part", () => {
		const list = guideStages(
			build({ tree: ["A", "B"], items: ["B", "A", "Spare"] }),
		);
		expect(list?.saved).toEqual({ tree: "1", items: "21" });
		expect(list?.stages.some((s) => s.saved)).toBe(false);
		expect(list?.pickEach).toBe(true);
		expect(
			guideStages(build({ tree: ["A", "B"], items: ["B", "A"] }))?.pickEach,
		).toBe(false);
	});

	test("[R-19] every stage's sets are a selection applyGuideSets takes", () => {
		for (const stage of guideStages(parseBuild(multisetXml))?.stages ?? []) {
			const { active } = parseBuild(applyGuideSets(multisetXml, stage.sets));
			expect({
				tree: active.specId,
				skills: active.skillSetId,
				items: active.itemSetId,
				config: active.configSetId,
			}).toEqual(stage.sets);
		}
	});
});

describe("R-19 the report names the compared stage", () => {
	const line = (t: Titles, used: Record<string, string>) =>
		guideStageLine({
			basis: { guideSets: { used, available: lists(t) } },
		} as unknown as CompareReport);
	const titles = { tree: ["Act 1", "^2Endgame"], items: ["Endgame", "Act 1"] };

	test("[R-19] a stage by its name, other sets as a mix", () => {
		const rest = { skills: "11", config: "31" };
		expect(line(titles, { tree: "2", items: "21", ...rest })).toBe(
			"Guide stage compared: Endgame",
		);
		expect(line(titles, { tree: "1", items: "21", ...rest })).toBe(
			'Guide stage compared: a mix of passive tree "Act 1", item set "Endgame"',
		);
		expect(
			stageNameOf(lists(titles), { tree: "1", items: "21", ...rest }),
		).toBeUndefined();
	});

	test("[R-19] the stages left out for their Early Access tree are counted beside it", () => {
		const said = (
			trees: string[],
			refusedTrees: string[],
			used: { tree: string; items: string },
		) =>
			guideStageLine({
				basis: {
					guideSets: {
						used: { skills: "11", config: "31", ...used },
						available: lists({ tree: trees, items: trees }),
						refusedTrees,
					},
				},
			} as unknown as CompareReport)?.replace("Guide stage compared: ", "");
		const three = ["Early", "Mid", "End"];
		const mid = { tree: "2", items: "22" };
		expect(said(three, ["1", "3"], mid)).toBe(
			"Mid (the other 2 are on an Early Access passive tree, which can't be compared)",
		);
		expect(said(["Early", "Mid"], ["1"], mid)).toBe(
			"Mid (the other is on an Early Access passive tree, which can't be compared)",
		);
		expect(said(three, ["1"], mid)).toBe(
			"Mid (1 of the others is on an Early Access passive tree, which can't be compared)",
		);
		expect(said(three, ["1"], { tree: "2", items: "23" })).toBe(
			'a mix of passive tree "Mid", item set "End" (1 of its stages is on an Early Access passive tree, which can\'t be compared)',
		);
	});

	test("[R-19] no line for a guide with one set of each kind", () => {
		expect(
			line({}, { tree: "1", skills: "11", items: "21", config: "31" }),
		).toBeUndefined();
		expect(
			guideStageLine({ basis: {} } as unknown as CompareReport),
		).toBeUndefined();
	});
});
