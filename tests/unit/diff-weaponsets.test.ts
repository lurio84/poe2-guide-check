import { describe, expect, test } from "vitest";
import { diffItems, type ItemDiffUnit } from "../../src/diff/items.ts";
import type { SkillGroupFact } from "../../src/diff/skills-types.ts";
import type { BuildFacts, NodeFact } from "../../src/diff/types.ts";
import {
	diffWeaponSets,
	type WeaponSetMapping,
	weaponSetMapping,
} from "../../src/diff/weaponsets.ts";

// R-07 weapon sets on synthetic facts (no engine). Contract: contracts/R-07-weaponsets.md.

const node = (
	id: number,
	allocMode: number,
	o: Partial<NodeFact> = {},
): NodeFact => ({
	id,
	name: `N${id}`,
	type: "Normal",
	ascendancy: null,
	attribute: null,
	allocMode,
	linked: [],
	...o,
});
const group = (
	skillId: string,
	set1: boolean,
	set2: boolean,
): SkillGroupFact => ({
	label: null,
	source: null,
	set1,
	set2,
	enabled: true,
	gems: [
		{
			skillId,
			name: skillId,
			support: false,
			enabled: true,
			level: 20,
			corruptLevel: 0,
			quality: 0,
		},
	],
});
const item = (name: string) => ({
	name,
	rarity: "UNIQUE",
	text: `Rarity: UNIQUE\n${name}\nBase`,
});
type Weapons = Partial<
	Record<"Weapon 1" | "Weapon 2" | "Weapon 1 Swap" | "Weapon 2 Swap", string>
>;
const build = (
	nodes: NodeFact[],
	groups: SkillGroupFact[] = [],
	weapons: Weapons = {},
): BuildFacts => ({
	tree: { treeVersion: "0_5", className: "Witch", ascendClassName: "", nodes },
	items: {
		slots: (
			["Weapon 1", "Weapon 2", "Weapon 1 Swap", "Weapon 2 Swap"] as const
		).map((slot) => ({
			slot,
			item: weapons[slot] ? item(weapons[slot]) : null,
		})),
		jewels: [],
	},
	skills: { groups },
	config: { configSetId: "1", options: [], customMods: [] },
});
const diffItems3 = diffItems as unknown as (
	g: BuildFacts["items"],
	u: BuildFacts["items"],
	m: WeaponSetMapping,
) => ItemDiffUnit[];

describe("weapon sets (R-07)", () => {
	test("[R-07] equal builds: identity mapping, no units", () => {
		const g = build(
			[node(1, 0), node(2, 1), node(3, 2)],
			[group("BowPlayer", true, false)],
			{
				"Weapon 1": "Bow",
			},
		);
		expect(weaponSetMapping(g, structuredClone(g))).toBe("identity");
		expect(diffWeaponSets(g, structuredClone(g), "identity")).toEqual([]);
	});

	test("[R-07] a shared node in another set is one node unit; nodes in one build only give none", () => {
		const g = build([node(1, 0), node(2, 1), node(5, 2)]);
		const u = build([node(1, 1), node(2, 1), node(6, 1)]);
		expect(weaponSetMapping(g, u)).toBe("identity");
		expect(diffWeaponSets(g, u, "identity")).toEqual([
			{ kind: "weapon-set-node", nodeId: 1, name: "N1", guide: 0, user: 1 },
		]);
	});

	test("[R-07] a mirrored build maps as swapped and gives no units; a leftover difference is in the guide's numbering", () => {
		const g = build(
			[node(1, 1), node(2, 1), node(3, 2), node(4, 0), node(7, 1)],
			[group("BowPlayer", true, false), group("CursePlayer", false, true)],
			{ "Weapon 1": "Bow", "Weapon 1 Swap": "Wand" },
		);
		const u = build(
			[node(1, 2), node(2, 2), node(3, 1), node(4, 0), node(7, 1)],
			[group("BowPlayer", false, true), group("CursePlayer", true, false)],
			{ "Weapon 1": "Wand", "Weapon 1 Swap": "Bow" },
		);
		expect(weaponSetMapping(g, u)).toBe("swapped");
		// Node 7: guide set 1, user set 1 = guide's set 2 after mapping.
		expect(diffWeaponSets(g, u, "swapped")).toEqual([
			{ kind: "weapon-set-node", nodeId: 7, name: "N7", guide: 1, user: 2 },
		]);
	});

	test("[R-07] ties keep identity", () => {
		const g = build([node(1, 0), node(2, 0)]);
		const u = build([node(1, 1), node(2, 2)]);
		expect(weaponSetMapping(g, u)).toBe("identity");
	});

	test("[R-07] ascendancy nodes never count for the mapping", () => {
		const asc = { ascendancy: "Smith of Kitava" };
		const g = build([node(1, 2, asc), node(2, 1, asc)]);
		const u = build([node(1, 1, asc), node(2, 2, asc)]);
		expect(weaponSetMapping(g, u)).toBe("identity");
	});

	test("[R-07] an ascendancy node in another set is one node unit (Weapon Mastery)", () => {
		const asc = { ascendancy: "Master at Arms", name: "Weapon Mastery" };
		const g = build([node(1, 2, asc)]);
		const u = build([node(1, 1, asc)]);
		expect(diffWeaponSets(g, u, "identity")).toEqual([
			{
				kind: "weapon-set-node",
				nodeId: 1,
				name: "Weapon Mastery",
				guide: 2,
				user: 1,
			},
		]);
	});

	test("[R-07] a paired group bound to other sets is one group unit", () => {
		const g = build([], [group("BowPlayer", true, true)]);
		const u = build([], [group("BowPlayer", true, false)]);
		expect(diffWeaponSets(g, u, "identity")).toEqual([
			{
				kind: "weapon-set-group",
				key: "BowPlayer",
				name: "BowPlayer",
				occurrence: 1,
				guide: { set1: true, set2: true },
				user: { set1: true, set2: false },
			},
		]);
	});

	test("[R-07] items under swapped mapping compare across sets, name the guide slot and carry userSlot", () => {
		const g = build([], [], { "Weapon 1": "Bow", "Weapon 1 Swap": "Wand" });
		const u = build([], [], {
			"Weapon 1": "Wand",
			"Weapon 1 Swap": "Crossbow",
		});
		const units = diffItems3(g.items, u.items, "swapped");
		expect(units).toHaveLength(1);
		expect(units[0]).toMatchObject({
			kind: "item",
			slot: "Weapon 1",
			userSlot: "Weapon 1 Swap",
		});
		// Identity: no userSlot key at all.
		const id = diffItems3(g.items, u.items, "identity");
		expect(id.length).toBe(2);
		for (const x of id) expect(Object.hasOwn(x, "userSlot")).toBe(false);
	});
});
