import { describe, expect, test } from "vitest";
import type { BuildFacts } from "../../src/diff/types.ts";
import {
	chooseWeaponSetMapping,
	type MappingTieInput,
	type WeaponSet,
} from "../../src/diff/weaponsets.ts";

// R-07b (spec/R-07.md): the order of the tie-break steps, on synthetic facts. Builds with no shared node,
// group or weapon cost 0 under every mapping, so all candidates tie.

const facts = (
	mainSkillWeaponSet?: WeaponSet,
	threeSets = false,
	nodes: [id: number, allocMode: number][] = [],
): BuildFacts => ({
	tree: {
		treeVersion: "1_0",
		className: "Witch",
		ascendClassName: "",
		nodes: nodes.map(([id, allocMode]) => ({
			id,
			name: `N${id}`,
			type: "Normal",
			ascendancy: null,
			attribute: null,
			allocMode,
			linked: [],
		})),
	},
	items: {
		slots: [],
		jewels: [],
		...(threeSets ? { weaponSetCount: 3 as const } : {}),
	},
	skills: {
		groups: [],
		...(mainSkillWeaponSet ? { mainSkillWeaponSet } : {}),
	},
	config: { configSetId: "1", options: [], customMods: [] },
});
const active = (guide: WeaponSet, user: WeaponSet): MappingTieInput => ({
	guideActiveSet: guide,
	userActiveSet: user,
});

describe("weapon-set mapping ties (R-07b)", () => {
	test("[R-07b] step 1: the main skills' sets decide, whatever the saved active sets say", () => {
		expect(chooseWeaponSetMapping(facts(2), facts(1), active(1, 1))).toEqual({
			mapping: "swapped",
			byMainSkill: true,
		});
		expect(chooseWeaponSetMapping(facts(1), facts(1), active(2, 1))).toEqual({
			mapping: "identity",
			byMainSkill: true,
		});
		// The guide's set after R-17l alignment replaces the one its facts were read with.
		expect(
			chooseWeaponSetMapping(facts(1), facts(1), { guideMainSet: 2 }).mapping,
		).toBe("swapped");
	});

	test("[R-07b] step 2: facts without a main-skill set fall back to the saved active sets", () => {
		expect(chooseWeaponSetMapping(facts(), facts(), active(1, 2))).toEqual({
			mapping: "swapped",
			byMainSkill: false,
		});
		expect(
			chooseWeaponSetMapping(facts(2), facts(), active(2, 2)).mapping,
		).toBe("identity");
	});

	test("[R-07b] step 2 also picks among the several three-set mappings step 1 leaves", () => {
		// Main 1 -> 1 leaves identity and swap-2-3; active 2 -> 3 leaves the second.
		expect(
			chooseWeaponSetMapping(facts(1, true), facts(1, true), active(3, 2)),
		).toEqual({ mapping: "swap-2-3", byMainSkill: true });
	});

	test("[R-07b] step 3: with nothing to go by the earliest mapping wins", () => {
		expect(chooseWeaponSetMapping(facts(), facts())).toEqual({
			mapping: "identity",
			byMainSkill: false,
		});
		// Main 2 -> 1 leaves swapped and cycle-312, in that order.
		expect(chooseWeaponSetMapping(facts(1, true), facts(2, true)).mapping).toBe(
			"swapped",
		);
	});

	test("[R-07b] a cheaper mapping wins whatever the main skills use", () => {
		const nodes: [number, number][] = [
			[1, 1],
			[2, 2],
		];
		expect(
			chooseWeaponSetMapping(
				facts(2, false, nodes),
				facts(1, false, nodes),
				active(2, 1),
			),
		).toEqual({ mapping: "identity", byMainSkill: false });
	});
});
