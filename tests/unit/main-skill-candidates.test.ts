import { describe, expect, test } from "vitest";
import { mainSkillCandidates } from "../../src/compare/report.ts";
import type { SkillGroupFact } from "../../src/diff/skills-types.ts";

// R-17m (spec/R-17.md, R-17l section): the guide group and skill are picked by selected-skill list.

const group = (
	skillNames: string[],
	selectedSkill = skillNames.length > 0 ? 1 : 0,
	enabled = true,
): SkillGroupFact => ({
	label: null,
	source: null,
	set1: true,
	set2: true,
	enabled,
	gems: [],
	skillNames,
	selectedSkill,
});

describe("R-17m: mainSkillCandidates", () => {
	test("[R-17m] a meta gem group is found by its second skill", () => {
		const groups = [
			group(["Mana Remnants"]),
			group(["Cast on Critical", "Ball Lightning"]),
		];
		expect(mainSkillCandidates(groups, "Ball Lightning", 1)).toEqual([
			{ group: 2, skill: 2 },
		]);
	});

	test("[R-17m] a group where the skill is already selected comes before a lower group index", () => {
		const groups = [
			group(["Cast on Critical", "Ball Lightning"], 1),
			group(["Mana Remnants"]),
			group(["Cast on Critical", "Ball Lightning"], 2),
		];
		expect(mainSkillCandidates(groups, "Ball Lightning", 2)).toEqual([
			{ group: 3, skill: 2 },
			{ group: 1, skill: 2 },
		]);
	});

	test("[R-17m] the saved main group is a candidate when its selected skill differs", () => {
		const groups = [group(["Cast on Critical", "Ball Lightning"], 1)];
		expect(mainSkillCandidates(groups, "Ball Lightning", 1)).toEqual([
			{ group: 1, skill: 2 },
		]);
		const selected = [group(["Cast on Critical", "Ball Lightning"], 2)];
		expect(mainSkillCandidates(selected, "Ball Lightning", 1)).toEqual([]);
	});

	test("[R-17m] disabled groups, empty names and missing lists never match; lowest skill index wins", () => {
		const groups = [
			group(["Ball Lightning"], 1, false),
			group(["Freezing Mark", ""]),
			{ ...group([]), skillNames: undefined, selectedSkill: undefined },
			group(["Blink", "Ball Lightning", "Ball Lightning"]),
		];
		expect(mainSkillCandidates(groups, "Ball Lightning", 9)).toEqual([
			{ group: 4, skill: 2 },
		]);
		expect(mainSkillCandidates(groups, "", 9)).toEqual([]);
	});
});
