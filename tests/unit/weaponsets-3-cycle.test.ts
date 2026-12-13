import { describe, expect, test } from "vitest";
import { diffAnoints } from "../../src/diff/anoints.ts";
import { diffFacts } from "../../src/diff/index.ts";
import { diffItems } from "../../src/diff/items.ts";
import type { SkillGroupFact } from "../../src/diff/skills-types.ts";
import type { BuildFacts, NodeFact } from "../../src/diff/types.ts";
import {
	diffWeaponSets,
	guideSlotFor,
	userSlotFor,
	weaponSetMapping,
} from "../../src/diff/weaponsets.ts";

// R-33 (slice S1): a non-involutive mapping checks the direction of every slot and group lookup.

const node = (id: number, allocMode: number): NodeFact => ({
	id,
	name: `N${id}`,
	type: "Normal",
	ascendancy: null,
	attribute: null,
	allocMode,
	linked: [],
});
const group = (
	skillId: string,
	set1: boolean,
	set2: boolean,
	set3?: boolean,
): SkillGroupFact => ({
	label: null,
	source: null,
	set1,
	set2,
	...(set3 === undefined ? {} : { set3 }),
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
const item = (name: string, anoint?: string) => ({
	name,
	rarity: "RARE",
	text: `Rarity: RARE\n${name}\nWand\nImplicits: ${anoint ? 1 : 0}${anoint ? `\n{enchant}Allocates ${anoint}` : ""}`,
});
const build = (
	nodes: NodeFact[],
	groups: SkillGroupFact[],
	slots: Record<string, ReturnType<typeof item> | null>,
): BuildFacts => ({
	tree: {
		treeVersion: "1_0",
		className: "Duelist",
		ascendClassName: "",
		nodes,
	},
	items: {
		slots: Object.entries(slots).map(([slot, it]) => ({ slot, item: it })),
		jewels: [],
	},
	skills: { groups },
	config: { configSetId: "1", options: [], customMods: [] },
});

describe("three weapon sets: cycle direction (R-33)", () => {
	test("[R-33] slot helpers invert each other under cycle-231", () => {
		// cycle-231: user set 1 -> guide set 2, user 2 -> guide 3, user 3 -> guide 1.
		expect(guideSlotFor("Weapon 1", "cycle-231")).toBe("Weapon 1 Swap");
		expect(guideSlotFor("Weapon 2 Swap", "cycle-231")).toBe("Weapon 2 Set 3");
		expect(guideSlotFor("Weapon 1 Set 3", "cycle-231")).toBe("Weapon 1");
		expect(userSlotFor("Weapon 1 Swap", "cycle-231")).toBe("Weapon 1");
		expect(userSlotFor("Weapon 1", "cycle-231")).toBe("Weapon 1 Set 3");
		expect(userSlotFor("Helmet", "cycle-231")).toBe("Helmet");
	});

	test("[R-33] nodes, groups and weapons cycled together: cycle-231, no units", () => {
		const g = build(
			[node(1, 1), node(2, 2), node(3, 3), node(4, 0)],
			[group("A", true, false, false), group("B", false, true, true)],
			{
				"Weapon 1": item("Bow1", "Warlord Berserker"),
				"Weapon 1 Swap": item("Staff2"),
				"Weapon 1 Set 3": item("Wand3", "Heavy Buffer"),
			},
		);
		// User set k holds what the guide has in set perm[k-1] = [2, 3, 1][k-1].
		const u = build(
			[node(1, 3), node(2, 1), node(3, 2), node(4, 0)],
			[group("A", false, false, true), group("B", true, true, false)],
			{
				"Weapon 1": item("Staff2"),
				"Weapon 1 Swap": item("Wand3", "Heavy Buffer"),
				"Weapon 1 Set 3": item("Bow1", "Warlord Berserker"),
			},
		);
		expect(weaponSetMapping(g, u)).toBe("cycle-231");
		expect(diffWeaponSets(g, u, "cycle-231")).toEqual([]);
		expect(diffItems(g.items, u.items, "cycle-231")).toEqual([]);
		// Neither anoint is on the user's active set 1 ("Weapon 1" holds Staff2), so both are units,
		// each pointing at the user slot that holds the guide set's weapon.
		expect(diffAnoints(g.items, u.items, u.tree, "cycle-231")).toMatchObject([
			{
				slot: "Weapon 1",
				userSlot: "Weapon 1 Set 3",
				notable: "Warlord Berserker",
			},
			{
				slot: "Weapon 1 Set 3",
				userSlot: "Weapon 1 Swap",
				notable: "Heavy Buffer",
			},
		]);
	});

	test("[R-33] three-set group units map user sets into guide numbering", () => {
		const g = build(
			[node(1, 1), node(2, 2), node(3, 3)],
			[group("A", true, false, false)],
			{},
		);
		const u = build(
			[node(1, 3), node(2, 1), node(3, 2)],
			[group("A", true, false, false)],
			{},
		);
		expect(weaponSetMapping(g, u)).toBe("cycle-231");
		// User set 1 is guide set 2.
		expect(diffWeaponSets(g, u, "cycle-231")).toEqual([
			expect.objectContaining({
				kind: "weapon-set-group",
				guide: { set1: true, set2: false, set3: false },
				user: { set1: false, set2: true, set3: false },
			}),
		]);
	});

	test("[R-33] two-set units carry no set3 key", () => {
		const g = build([node(1, 1)], [group("A", true, false, true)], {});
		const u = build([node(1, 1)], [group("A", false, true, true)], {});
		expect(weaponSetMapping(g, u)).toBe("identity");
		const units = diffWeaponSets(g, u, "identity");
		expect(units).toHaveLength(1);
		const unit = units[0];
		if (unit?.kind !== "weapon-set-group")
			throw new Error("expected group unit");
		expect(Object.keys(unit.guide)).toEqual(["set1", "set2"]);
		expect(Object.keys(unit.user)).toEqual(["set1", "set2"]);
	});
	test("[R-33] two-set comparison: leftover Set 3 items and their anoints give no units", () => {
		const shared = {
			"Weapon 1": item("Bow1"),
			"Weapon 1 Swap": item("Staff2"),
		};
		const g = build([node(1, 1)], [], {
			...shared,
			"Weapon 1 Set 3": item("Wand3", "Warlord Berserker"),
		});
		const u = build([node(1, 1)], [], {
			...shared,
			"Weapon 2 Set 3": item("Leftover"),
		});
		const units = diffFacts(g, u);
		expect(
			units.filter((x) => x.kind === "item" || x.kind === "anoint"),
		).toEqual([]);
		// Direct callers with a two-set mapping get the same.
		expect(diffItems(g.items, u.items, "swapped")).toEqual([]);
		expect(diffAnoints(g.items, u.items, u.tree, "identity")).toEqual([]);
	});

	test("[R-33] three-set comparison: Set 3 items and anoints still give units", () => {
		const g = build([node(1, 1)], [], {
			"Weapon 1 Set 3": item("Wand3", "Warlord Berserker"),
		});
		const u = build([node(1, 1)], [], { "Weapon 2 Set 3": item("Leftover") });
		const three = { ...u, items: { ...u.items, weaponSetCount: 3 as const } };
		const units = diffFacts(g, three);
		expect(
			units.filter((x) => x.kind === "item" || x.kind === "anoint"),
		).toMatchObject([
			{ kind: "item", slot: "Weapon 2 Set 3", guide: null },
			{ kind: "item", slot: "Weapon 1 Set 3", user: null },
			{ kind: "anoint", slot: "Weapon 1 Set 3", notable: "Warlord Berserker" },
		]);
		expect(diffItems(g.items, u.items, "identity", true)).toHaveLength(2);
	});
});
