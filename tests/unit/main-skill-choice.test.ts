import { describe, expect, test } from "vitest";
import { parseCliArgs } from "../../src/cli.ts";
import type { DpsSetReading } from "../../src/compare/dps-stat.ts";
import {
	mainSkillNotice,
	playerSkills,
	resolveMainSkill,
	type SelectableSkill,
	selectableSkills,
} from "../../src/compare/main-skill-choice.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import {
	mainSkillChoiceLine,
	mainSkillNoticeText,
} from "../../src/report/main-skill-choice.ts";

// R-17w (spec/R-17.md): the pure rules and the texts; tests/engine/main-skill-choice.test.ts has the reports.

const skill = (
	name: string,
	dps: number | undefined,
	over: Partial<SelectableSkill> = {},
): SelectableSkill => ({
	group: 1,
	skill: 1,
	name,
	...(dps !== undefined ? { dps } : {}),
	basic: false,
	usable: true,
	...over,
});

const inSet = (set: 1 | 2, skills: SelectableSkill[]): DpsSetReading => ({
	set,
	shown: [],
	average: false,
	countsFull: false,
	infinite: [],
	sidebar: { FullDPS: 0, CombinedDPS: 0, TotalDPS: 0, AverageDamage: 0 },
	skills,
});

describe("[R-17w] picking the main skill", () => {
	const skills = selectableSkills({
		saved: 1,
		sets: [
			inSet(1, [
				skill("Ice Shot", 10, { group: 1 }),
				skill("Ice Shot", 50, { group: 4, skill: 3 }),
				skill("Ice Strike", 30, { group: 2 }),
				skill("Liberator's Chariot", 5, { group: 3 }),
				skill("Ice", 1, { group: 5 }),
			]),
			inSet(2, [skill("Ice Strike", 90, { group: 2 })]),
		],
	});

	test("[R-17w] lists them by DPS in the better weapon set", () => {
		expect(playerSkills(skills, { group: 4, gem: "Ice Shot" })).toEqual([
			{ group: 2, skill: 1, name: "Ice Strike" },
			{ group: 4, skill: 3, name: "Ice Shot", main: true },
			{ group: 1, skill: 1, name: "Ice Shot" },
			{ group: 3, skill: 1, name: "Liberator's Chariot" },
			{ group: 5, skill: 1, name: "Ice" },
		]);
	});

	test("[R-17w] a whole name wins, and the group with most DPS", () => {
		expect(resolveMainSkill(skills, " ice shot ").group).toBe(4);
		expect(resolveMainSkill(skills, "ICE").group).toBe(5);
		expect(resolveMainSkill(skills, "liberator’s").group).toBe(3);
	});

	test("[R-17w] equal DPS: the lowest group", () => {
		const tie = selectableSkills({
			saved: 1,
			sets: [
				inSet(1, [
					skill("Arc", 7, { group: 6 }),
					skill("Arc", 7, { group: 2 }),
				]),
			],
		});
		expect(resolveMainSkill(tie, "arc").group).toBe(2);
	});

	test("[R-17w] without a number: a usable skill goes first, any other last", () => {
		const slash = { basic: true, usable: false };
		const list = selectableSkills({
			saved: 1,
			sets: [
				inSet(1, [
					skill("Sword Slash", undefined, { group: 1, ...slash }),
					skill("Eviscerate", 80, { group: 2 }),
					skill("Freezing Trap", undefined, { group: 3 }),
					skill("Sword Slash", 40, { group: 4, ...slash }),
				]),
			],
		});
		expect(list.map((s) => s.group)).toEqual([3, 2, 4, 1]);
		expect(resolveMainSkill(list, "sword slash").group).toBe(4);
	});

	test("[R-17w] an ambiguous or unknown name lists the skills", () => {
		expect(() => resolveMainSkill(skills, "ice s")).toThrow(
			'"ice s" fits several of your skills: Ice Strike, Ice Shot. Give the full name.',
		);
		expect(() => resolveMainSkill(skills, "Arc")).toThrow(
			`Your build has no skill named "Arc". Its skills: Ice Strike, Ice Shot, Liberator's Chariot, Ice.`,
		);
	});

	test("[R-17w] the CLI flag", () => {
		expect(
			parseCliArgs(["g.txt", "m.txt", "--main-skill", "Ice Shot"]),
		).toMatchObject({ kind: "run", mainSkill: "Ice Shot" });
		expect(parseCliArgs(["g.txt", "m.txt"])).not.toHaveProperty("mainSkill");
	});
});

describe("[R-17w] the notice", () => {
	const sunder = skill("Sunder", 15);
	const quake = skill("Earthshatter", 50, { group: 2 });
	const user = { gem: "Sunder", skills: [quake, sunder] };

	test("[R-17w] the guide is saved on another skill the player has", () => {
		expect(
			mainSkillNotice({ gem: "Earthshatter", skills: [quake, sunder] }, user),
		).toEqual({ saved: "Sunder", guide: "Earthshatter" });
	});

	test("[R-17w] both are saved on it, and the guide does more with another", () => {
		expect(
			mainSkillNotice({ gem: "Sunder", skills: [quake, sunder] }, user),
		).toEqual({
			saved: "Sunder",
			guide: "Earthshatter",
			guideSaved: "Sunder",
		});
	});

	test.each([
		["the same skill", "Sunder", [sunder]],
		["a skill the player lacks", "Arc", [skill("Arc", 90)]],
		["a guide on a skill without damage", "Banner", [skill("Banner", 0)]],
		[
			"a guide whose basic attack does most",
			"Mace Strike",
			[skill("Mace Strike", 99, { basic: true, usable: false }), quake],
		],
		[
			"a triggered or unlinked skill with more DPS",
			"Sunder",
			[{ ...quake, usable: false }, sunder],
		],
	])("[R-17w] quiet: %s", (_why, gem, skills) => {
		expect(mainSkillNotice({ gem, skills }, user)).toBeUndefined();
	});

	test.each([
		["half", 7.5, {}, true],
		["less than half", 7.4, {}, false],
		["less than half of a basic attack", 7.4, { basic: true }, true],
		["whatever, the saved one has no number", 7.4, { dps: undefined }, true],
	])("[R-17w] the player's one does %s", (_why, dps, over, fires) => {
		const notice = mainSkillNotice(
			{ gem: "Earthshatter", skills: [quake] },
			{
				gem: "Sunder",
				skills: [
					{ ...quake, dps },
					{ ...sunder, ...over },
				],
			},
		);
		expect(notice !== undefined).toBe(fires);
	});

	test.each([
		["not usable", { usable: false }],
		["without damage", { dps: 0 }],
	])("[R-17w] quiet: the player's one is %s", (_why, over) => {
		expect(
			mainSkillNotice(
				{ gem: "Earthshatter", skills: [quake] },
				{ gem: "Sunder", skills: [sunder, { ...quake, ...over }] },
			),
		).toBeUndefined();
	});

	test("[R-17w] names both skills and how to pick in each channel", () => {
		const text = (n: CompareReport["mainSkillNotice"], pick?: "cli" | "mcp") =>
			mainSkillNoticeText({ ...(n ? { mainSkillNotice: n } : {}) }, pick);
		const own = { saved: "Sunder", guide: "Earthshatter" };
		expect(text(undefined, "cli")).toBeUndefined();
		expect(text(own, "cli")).toBe(
			`This report is about Sunder, the main skill your code was saved with. The guide's main skill is Earthshatter, which you have too. To compare on Earthshatter, run the same command with --main-skill "Earthshatter".`,
		);
		expect(text({ ...own, guideSaved: "Sunder" }, "mcp")).toBe(
			`This report is about Sunder, the main skill your code was saved with. Path of Building shows more DPS for the guide with Earthshatter, which you have too. To compare on Earthshatter, call compare_builds again with main_skill "Earthshatter".`,
		);
		expect(text({ ...own, guideSaved: "Leap Slam" })).toBe(
			"This report is about Sunder, the main skill your code was saved with. Path of Building shows more DPS for the guide with Earthshatter, which you have too (the guide's code was saved with Leap Slam). To compare Earthshatter, select it as the main skill in Path of Building (top left), then copy the code and compare again.",
		);
	});

	test("[R-17w] the header says what was picked", () => {
		const choice = {
			group: 2,
			name: "Earthshatter",
			saved: { group: 1, name: "Sunder" },
		};
		expect(
			mainSkillChoiceLine({ mainSkillChoice: choice, dpsStat: "CombinedDPS" }),
		).toBe(
			"Your main skill: Earthshatter (your choice; the code was saved with Sunder).",
		);
		expect(
			mainSkillChoiceLine({ mainSkillChoice: choice, dpsStat: "FullDPS" }),
		).toBe(
			"Your main skill: Earthshatter (your choice; the code was saved with Sunder). DPS is still your Full DPS total.",
		);
		expect(
			mainSkillChoiceLine({
				mainSkillChoice: {
					...choice,
					saved: { group: 2, name: "Earthshatter" },
				},
				dpsStat: "CombinedDPS",
			}),
		).toBeUndefined();
	});
});
