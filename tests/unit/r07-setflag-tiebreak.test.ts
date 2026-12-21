import { describe, expect, test } from "vitest";
import { indexGroups, pairGroups } from "../../src/diff/skills.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { diffWeaponSets } from "../../src/diff/weaponsets.ts";

// R-07 skills pairing: overlap desc, then equal raw {set1,set2} flags, then guide/user index.

const gem = (id: string, support = false): GemFact => ({
	skillId: id,
	name: id,
	support,
	enabled: true,
	level: 20,
	corruptLevel: 0,
	quality: 0,
});
const grp = (
	gems: GemFact[],
	set1: boolean,
	set2: boolean,
): SkillGroupFact => ({
	label: null,
	source: null,
	set1,
	set2,
	enabled: true,
	gems,
});
const facts = (groups: SkillGroupFact[]): BuildFacts => ({
	tree: {
		treeVersion: "0_5",
		className: "Witch",
		ascendClassName: "",
		nodes: [],
	},
	items: { slots: [], jewels: [] },
	skills: { groups },
	config: { configSetId: "1", options: [], customMods: [] },
});
const pairs = (
	g: SkillGroupFact[],
	u: SkillGroupFact[],
): [number, number][] => {
	const { guideForUser } = pairGroups(indexGroups(g), indexGroups(u));
	return [...guideForUser.entries()]
		.map(([ui, ge]) => [ge.index, ui] as [number, number])
		.sort((a, b) => a[0] - b[0]);
};

describe("[R-07] set-flag tie-break in skill pairing", () => {
	test("[R-07] F5-shaped: two Default Attack groups pair set1<->set1, set2<->set2, no weapon-set-group unit", () => {
		const guide = [
			grp([gem("SwordSlash")], true, false),
			grp([gem("SwordSlash")], false, true),
		];
		const user = [
			grp([gem("SwordSlash")], false, true),
			grp([gem("SwordSlash")], true, false),
		];
		expect(pairs(guide, user)).toEqual([
			[0, 1],
			[1, 0],
		]);
		expect(diffWeaponSets(facts(guide), facts(user), "identity")).toEqual([]);
	});

	test("[R-07] overlap still wins over flags", () => {
		const guide = [
			grp([gem("A"), gem("S1"), gem("S2")], true, false),
			grp([gem("A")], false, true),
		];
		const user = [
			grp([gem("A")], true, false),
			grp([gem("A"), gem("S1"), gem("S2")], false, true),
		];
		// guide0 (overlap 3) pairs user1 despite flags differing.
		expect(pairs(guide, user)).toEqual([
			[0, 1],
			[1, 0],
		]);
	});

	test("[R-07] all-equal flags keep guide/user index order", () => {
		const guide = [grp([gem("A")], true, true), grp([gem("A")], true, true)];
		const user = [grp([gem("A")], true, true), grp([gem("A")], true, true)];
		expect(pairs(guide, user)).toEqual([
			[0, 0],
			[1, 1],
		]);
	});
});
