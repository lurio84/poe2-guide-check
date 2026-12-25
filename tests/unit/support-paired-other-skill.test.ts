import { describe, expect, test } from "vitest";
import {
	otherSkillOf,
	supportRowGroup,
	unitsWithGuideSkill,
} from "../../src/compare/rows.ts";
import type { ClassifiedUnit } from "../../src/compare/types.ts";
import { indexGroups } from "../../src/diff/skills.ts";
import type { SkillGroupFact } from "../../src/diff/skills-types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";

// R-17s rule 4 (spec/R-17.md): a meta gem's group pairs by the meta gem, whatever skill is beside it.

const gem = (name: string, support = false, enabled = true) => ({
	name,
	support,
	enabled,
});
const group = (gems: object[], skillNames: string[] = []) =>
	({
		source: null,
		enabled: true,
		set1: true,
		set2: true,
		gems,
		skillNames,
	}) as unknown as SkillGroupFact;

const META = gem("Cast on Critical");
const user = group([META, gem("Thunderstorm")], ["Thunderstorm"]);
const guide = group([META, gem("Orb of Storms"), gem("A", true)]);

describe("[R-17s] a paired group that does not hold the main skill", () => {
	test("[R-17s] the skill is the active gem the user's group lacks", () => {
		expect(otherSkillOf(guide, user, "Thunderstorm")).toBe("Orb of Storms");
		const both = group([META, gem("Orb of Storms"), gem("Thunderstorm")]);
		expect(otherSkillOf(both, user, "Thunderstorm")).toBeUndefined();
		expect(otherSkillOf(group([META]), user, "Thunderstorm")).toBe(
			"Cast on Critical",
		);
	});

	test("[R-17s] a skill known only by its name in the group's list counts as held", () => {
		const spear = group([gem("Spear")], ["Spear Throw"]);
		expect(otherSkillOf(spear, spear, "Spear Throw")).toBeUndefined();
		// PoB listed nothing for the guide's group.
		expect(
			otherSkillOf(group([gem("Spear")]), spear, "Spear Throw"),
		).toBeUndefined();
	});

	test("[R-17s] the rows try the headline's group of the same skill, not the paired one", () => {
		const own = group([gem("Thunderstorm"), gem("B", true)]);
		const flags = userFlagsFor("identity", false);
		const pick = (same: boolean) =>
			supportRowGroup([guide, own], [user], flags, 1, 2, same);
		expect(pick(true)).toBe(2);
		expect(pick(false)).toBe(1);
	});

	test("[R-17s] the gem a swap takes out is marked with the one it puts in", () => {
		const unit = (op: string, setKey: string) =>
			({
				kind: "support",
				op,
				groupKey: indexGroups([user])[0]?.key,
				groupOccurrence: 1,
				measuredBy: "loop",
				setKey,
				guide: op === "add" ? gem("A", true) : null,
				user: op === "add" ? null : gem("B", true),
			}) as unknown as ClassifiedUnit;
		const units = unitsWithGuideSkill(
			[unit("add", "s1"), unit("remove", "s1"), unit("remove", "s2")],
			[user],
			1,
			"Orb of Storms",
		);
		expect(units.map((u) => "guideSkill" in u)).toEqual([true, true, false]);
	});

	test("[R-17s] only measured units that put a support on the main group are marked", () => {
		const unit = (over: object) =>
			({
				kind: "support",
				op: "add",
				groupKey: indexGroups([user])[0]?.key,
				groupOccurrence: 1,
				measuredBy: "loop",
				guide: gem("A", true),
				user: null,
				...over,
			}) as unknown as ClassifiedUnit;
		const marked = (over: object) => {
			const [u] = unitsWithGuideSkill([unit(over)], [user], 1, "Orb of Storms");
			return (u as { guideSkill?: string }).guideSkill;
		};
		expect(marked({})).toBe("Orb of Storms");
		expect(marked({ op: "remove", guide: null })).toBeUndefined();
		expect(marked({ groupOccurrence: 9 })).toBeUndefined();
		expect(marked({ measuredBy: "none" })).toBeUndefined();
	});
});
