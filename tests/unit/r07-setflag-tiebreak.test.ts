import { describe, expect, test } from "vitest";
import { flagIllegalSupportRows } from "../../src/compare/rows.ts";
import type { Row } from "../../src/compare/types.ts";
import { indexGroups, pairGroups } from "../../src/diff/skills.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import {
	diffWeaponSets,
	userFlagsFor,
	weaponSetMapping,
} from "../../src/diff/weaponsets.ts";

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

	test("[R-07] (d) swapped numbering: groups pair under the swapped mapping, mapping stays swapped, no group unit", () => {
		const mk = (sets: [boolean, boolean][]) =>
			sets.map(([a, b]) => grp([gem("SwordSlash")], a, b));
		const withNodes = (f: BuildFacts, modes: number[]): BuildFacts => ({
			...f,
			tree: {
				...f.tree,
				nodes: modes.map((allocMode, i) => ({
					id: i + 1,
					name: `N${i + 1}`,
					type: "Normal",
					ascendancy: null,
					attribute: null,
					allocMode,
					linked: [],
				})),
			},
		});
		const guide = withNodes(
			facts(
				mk([
					[true, false],
					[false, true],
				]),
			),
			[1],
		);
		const user = withNodes(
			facts(
				mk([
					[false, true],
					[true, false],
				]),
			),
			[2],
		);
		expect(weaponSetMapping(guide, user)).toBe("swapped");
		expect(diffWeaponSets(guide, user, "swapped")).toEqual([]);
	});

	test("[R-07] (e) identity build keeps the F5-shaped result", () => {
		const guide = facts([
			grp([gem("SwordSlash")], true, false),
			grp([gem("SwordSlash")], false, true),
		]);
		const user = facts([
			grp([gem("SwordSlash")], false, true),
			grp([gem("SwordSlash")], true, false),
		]);
		expect(weaponSetMapping(guide, user)).toBe("identity");
		expect(diffWeaponSets(guide, user, "identity")).toEqual([]);
	});

	test("[R-07] (f) compare rows pair groups under the chosen mapping, as the diff does", () => {
		const supports = ["S1", "S2", "S3", "S4", "S5", "S6"].map((id) =>
			gem(id, true),
		);
		const guide = [
			grp([gem("SwordSlash")], true, false),
			grp([gem("SwordSlash")], false, true),
		];
		const user = [
			grp([gem("SwordSlash"), ...supports], false, true),
			grp([gem("SwordSlash")], true, false),
		];
		const flags = userFlagsFor("swapped", false);
		// The diff's pairing: guide 0 <-> user 0 (user set 2 is the guide's set 1).
		const diffPairs = pairGroups(indexGroups(guide), indexGroups(user), flags);
		expect(diffPairs.guideForUser.get(0)?.index).toBe(0);
		const row = {
			key: "support:1:S1",
			category: "support",
			name: "S1",
			dps: 0,
			dpsPercent: 0,
			ehp: 0,
			ehpPercent: 0,
		} as unknown as Row;
		// Guide group 1 (index 0) pairs the full user group only under the mapped pairing.
		expect(flagIllegalSupportRows([row], guide, user, flags)[0]?.illegal).toBe(
			true,
		);
		expect(
			flagIllegalSupportRows(
				[row],
				guide,
				user,
				userFlagsFor("identity", false),
			)[0]?.illegal,
		).not.toBe(true);
	});

	test("[R-07] (g) three weapon sets: the tie-break compares set3 too, mapping stays identity", () => {
		const g3 = (a: boolean, b: boolean, c: boolean): SkillGroupFact => ({
			...grp([gem("SwordSlash")], a, b),
			set3: c,
		});
		const guide = facts([g3(false, false, false), g3(false, false, true)]);
		const user = facts([g3(false, false, true), g3(false, false, false)]);
		guide.items.weaponSetCount = 3;
		user.items.weaponSetCount = 3;
		expect(weaponSetMapping(guide, user)).toBe("identity");
		expect(diffWeaponSets(guide, user, "identity")).toEqual([]);
	});
});
