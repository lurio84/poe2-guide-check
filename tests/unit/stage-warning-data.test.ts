import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import {
	levelForPassivePoints,
	stageWarning,
} from "../../src/report/stage-warning.ts";

// R-19 levelling-stage notice, the part that is read from the data and not from a title: the points of
// the compared tree, and the trees a comparison refuses (spec/R-19.md).

const sets = (...titles: string[]) =>
	titles.map((title, i) => ({ id: String(i + 1), title }));
type Titles = Partial<Record<"tree" | "skills" | "items" | "config", string[]>>;

const compare = (
	titles: Titles,
	{
		points,
		level = 90,
		refusedTrees,
		used = {},
	}: {
		points: number;
		level?: number;
		refusedTrees?: string[];
		used?: Record<string, string>;
	},
) =>
	({
		basis: {
			guideSets: {
				used: { tree: "1", skills: "1", items: "1", config: "1", ...used },
				available: {
					tree: sets(...(titles.tree ?? [""])),
					skills: sets(...(titles.skills ?? [""])),
					items: sets(...(titles.items ?? [""])),
					config: sets(...(titles.config ?? [""])),
				},
				...(refusedTrees ? { refusedTrees } : {}),
			},
		},
		tree: { guide: { passivePoints: points }, user: { level } },
	}) as unknown as CompareReport;

const all = (...titles: string[]): Titles => ({
	tree: titles,
	skills: titles,
	items: titles,
	config: titles,
});
const F6 = all(
	"Level 1-6",
	"Level 6-14",
	"Level 14-31",
	"Level 31-45",
	"Level 45-68",
	"Endgame",
);

describe("the level a tree needs", () => {
	test("[R-19] PoB's own estimate: one point a level plus the quest points of the acts so far", () => {
		// by hand from Build.lua: points + 1 - quest points of the act, never below the act's level
		for (const [points, level] of [
			[0, 1],
			[5, 6],
			[15, 16],
			[16, 16],
			[36, 33],
			[99, 76],
			[117, 94],
			[123, 100],
			[140, 100],
		] as const)
			expect(levelForPassivePoints(points), `${points} points`).toBe(level);
	});
});

describe("levelling-stage notice: the tree's points decide, not its title alone", () => {
	test("[R-19] a tree more than 5 levels behind the character is a stage, one 5 behind is not", () => {
		const titles = all("Level 1-6", "Endgame");
		// level 80 character: 97 points need level 74, 98 need 75
		expect([97, 98].map(levelForPassivePoints)).toEqual([74, 75]);
		const at = (points: number) =>
			stageWarning(compare(titles, { points, level: 80 }));
		expect(at(97)).toContain('its "Level 1-6" sets, but');
		expect(at(98)).toBeUndefined();
	});

	test("[R-19] a tree that needs level 80 is a finished build for any character", () => {
		const titles = all("Level 1-6", "Endgame");
		expect([102, 103].map(levelForPassivePoints)).toEqual([79, 80]);
		const at = (points: number) =>
			stageWarning(compare(titles, { points, level: 100 }));
		expect(at(102)).toContain('its "Level 1-6" sets, but');
		expect(at(103)).toBeUndefined();
	});

	test("[R-19] F6: its 117-point tree is the finished build, so its sets give no notice", () => {
		const refusedTrees = ["2", "3", "4", "5", "6"];
		expect(
			stageWarning(compare(F6, { points: 117, refusedTrees })),
		).toBeUndefined();
	});

	test("[R-19] sets of another stage next to a finished tree are still named", () => {
		const titles = { ...all("Level 1-6", "Endgame"), config: [""] };
		const text = stageWarning(
			compare(titles, { points: 117, used: { tree: "2" } }),
		);
		expect(text).toContain('its "Level 1-6" sets, but');
		const items = { items: ["Level 1-6", "Endgame"] };
		expect(stageWarning(compare(items, { points: 117 }))).toContain(
			'its "Level 1-6" item set, but',
		);
	});
});

describe("levelling-stage notice: never a stage the comparison refuses", () => {
	test("[R-19] refused trees and the sets that go with them are not suggested", () => {
		const titles = all("Level 1-6", "Level 45-68", "Endgame", "Bossing");
		const text = stageWarning(
			compare(titles, { points: 5, refusedTrees: ["2", "3"] }),
		);
		expect(text).toContain('The guide\'s code also has "Bossing". To compare');
		expect(text).not.toMatch(/Endgame|45-68/);
	});

	test("[R-19] when every other stage is refused it says so and suggests none", () => {
		const text = stageWarning(
			compare(F6, { points: 5, refusedTrees: ["2", "3", "4", "5", "6"] }),
		);
		expect(text).toMatch(/^This guide is compared on its "Level 1-6" sets/);
		expect(text).toContain("which cannot be compared");
		expect(text).not.toMatch(/Endgame|To compare one of those/);
	});

	test("[R-19] a set that goes with no tree can still be suggested", () => {
		const text = stageWarning(
			compare(
				{ tree: ["Main", "Old"], items: ["Level 1-6", "Mirror gear"] },
				{ points: 117, refusedTrees: ["2"] },
			),
		);
		expect(text).toContain('also has "Mirror gear".');
	});
});
