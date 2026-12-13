import { describe, expect, test } from "vitest";
import { ownedNotables } from "../../src/diff/anoints.ts";
import { diffItems, type ItemDiffUnit } from "../../src/diff/items.ts";
import type { SkillGroupFact } from "../../src/diff/skills-types.ts";
import { countTreePoints } from "../../src/diff/tree.ts";
import type { BuildFacts, NodeFact, TreeFacts } from "../../src/diff/types.ts";
import {
	diffWeaponSets,
	type WeaponSetMapping,
	weaponSetMapping,
} from "../../src/diff/weaponsets.ts";

// R-33 (slice S1): three weapon sets in the diff layer, on synthetic facts (spec/R-33.md).

const M = (s: string) => s as WeaponSetMapping;
const node = (id: number, allocMode: number): NodeFact => ({
	id,
	name: `N${id}`,
	type: "Normal",
	ascendancy: null,
	attribute: null,
	allocMode,
	linked: [],
});
/** Three nodes per weapon set: nodes 1-3 in set a, 4-6 in set b, 7-9 in set c. */
const anchors = (a: number, b: number, c: number): NodeFact[] =>
	[a, a, a, b, b, b, c, c, c].map((mode, i) => node(i + 1, mode));
type Sets = { set1: boolean; set2: boolean; set3?: boolean };
const group = (skillId: string, sets: Sets): SkillGroupFact =>
	({
		label: null,
		source: null,
		...sets,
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
	}) as SkillGroupFact;
const SLOTS = [
	"Weapon 1",
	"Weapon 2",
	"Weapon 1 Swap",
	"Weapon 2 Swap",
	"Weapon 1 Set 3",
	"Weapon 2 Set 3",
] as const;
type Weapons = Partial<Record<(typeof SLOTS)[number], string>>;
const item = (name: string) => ({
	name,
	rarity: "UNIQUE",
	text: `Rarity: UNIQUE\n${name}\nBase`,
});
const build = (
	nodes: NodeFact[],
	groups: SkillGroupFact[] = [],
	weapons: Weapons = {},
	weaponSetCount?: 2 | 3,
): BuildFacts =>
	({
		tree: {
			treeVersion: "1_0",
			className: "Duelist",
			ascendClassName: "",
			nodes,
		},
		items: {
			slots: SLOTS.map((slot) => {
				const name = weapons[slot];
				return { slot, item: name ? item(name) : null };
			}),
			jewels: [],
			...(weaponSetCount ? { weaponSetCount } : {}),
		},
		skills: { groups },
		config: { configSetId: "1", options: [], customMods: [] },
	}) as BuildFacts;
const diffItems3 = diffItems as unknown as (
	g: BuildFacts["items"],
	u: BuildFacts["items"],
	m: WeaponSetMapping,
) => ItemDiffUnit[];
const tree = (nodes: NodeFact[]): TreeFacts => ({
	treeVersion: "1_0",
	className: "Duelist",
	ascendClassName: "",
	nodes,
});

describe("three weapon sets in the diff layer (R-33)", () => {
	test.fails("[R-33] user sets in a 3-cycle of the guide's: cycle mapping, no units", () => {
		// User set 1 holds the guide's set-2 nodes, set 2 the guide's set 3, set 3 the guide's set 1.
		const g = build(anchors(1, 2, 3));
		const u = build(anchors(3, 1, 2));
		expect(weaponSetMapping(g, u)).toBe("cycle-231");
		expect(diffWeaponSets(g, u, M("cycle-231"))).toEqual([]);
	});

	test.fails("[R-33] sets 1 and 3 swapped, found from the weapon slots (weaponSetCount 3)", () => {
		const g = build(
			[],
			[],
			{ "Weapon 1": "Bow", "Weapon 1 Set 3": "Staff" },
			3,
		);
		const u = build(
			[],
			[],
			{ "Weapon 1": "Staff", "Weapon 1 Set 3": "Bow" },
			3,
		);
		expect(weaponSetMapping(g, u)).toBe("swap-1-3");
		expect(diffItems3(g.items, u.items, M("swap-1-3"))).toEqual([]);
	});

	test.fails("[R-33] three-set group units carry set3; a missing set3 counts as true", () => {
		const g = build(anchors(1, 2, 3), [
			group("A", { set1: false, set2: false, set3: true }),
			group("B", { set1: true, set2: true }),
		]);
		const u = build(anchors(1, 2, 3), [
			group("A", { set1: true, set2: false, set3: false }),
			group("B", { set1: true, set2: true, set3: true }),
		]);
		expect(weaponSetMapping(g, u)).toBe("identity");
		const units = diffWeaponSets(g, u, M("identity"));
		expect(units).toHaveLength(1);
		expect(units[0]).toMatchObject({
			kind: "weapon-set-group",
			guide: { set1: false, set2: false, set3: true },
			user: { set1: true, set2: false, set3: false },
		});
	});

	test.fails("[R-33] tree points: a node in every set costs one point, the largest set counts", () => {
		const nodes = [
			...[1, 2, 3, 4].map((id) => node(id, 0)),
			...[5, 6, 7].map((id) => node(id, 1)),
			node(8, 2),
			...[9, 10, 11, 12, 13].map((id) => node(id, 3)),
		];
		// 13 main-tree nodes − (3 + 1 + 5 − 5) shared = 9.
		expect(countTreePoints(tree(nodes))).toMatchObject({
			passivePoints: 9,
			weaponSet1Points: 3,
			weaponSet2Points: 1,
			weaponSet3Points: 5,
		});
	});

	test.fails("[R-33] an anoint on a Set 3 weapon is not owned", () => {
		const wand = {
			name: "W",
			rarity: "RARE",
			text: "Rarity: RARE\nW\nWand\nImplicits: 1\n{enchant}Allocates Warlord Berserker",
		};
		const owned = ownedNotables(
			{ slots: [{ slot: "Weapon 1 Set 3", item: wand }], jewels: [] },
			tree([]),
		);
		expect(owned.has("warlord berserker")).toBe(false);
	});

	test("[R-33] ties in a three-set comparison keep identity", () => {
		const g = build([node(1, 3)]);
		const u = build([node(2, 0)]);
		expect(weaponSetMapping(g, u)).toBe("identity");
	});

	test("[R-33] two-set comparisons ignore set3 and keep the old point count", () => {
		const g = build(
			[node(1, 1), node(2, 2)],
			[group("A", { set1: true, set2: false, set3: false })],
		);
		const u = build(
			[node(1, 1), node(2, 2)],
			[group("A", { set1: true, set2: false, set3: true })],
		);
		expect(weaponSetMapping(g, u)).toBe("identity");
		expect(diffWeaponSets(g, u, M("identity"))).toEqual([]);
		const counts = countTreePoints(tree([node(1, 0), node(2, 1), node(3, 2)]));
		expect(counts).toEqual({
			passivePoints: 2,
			ascendancyPoints: 0,
			weaponSet1Points: 1,
			weaponSet2Points: 1,
		});
	});
});
