/** R-07 weapon-set mapping and units. Contract: contracts/R-07-weaponsets.md. */
import { maskXmlNoise } from "../parse.ts";
import { normalizeWeaponSetFormat } from "../weapon-set-format.ts";
import { normalizeItemText } from "./items.ts";
import { type IndexedGroup, indexGroups, pairGroups } from "./skills.ts";
import type { SkillGroupFact } from "./skills-types.ts";
import type { BuildFacts, ItemFact, NodeFact } from "./types.ts";

export type WeaponSetMapping = "identity" | "swapped";
export type AllocMode = 0 | 1 | 2;
export type GroupSets = { set1: boolean; set2: boolean };

export const WEAPON_SWAP: Readonly<Record<string, string>> = {
	"Weapon 1": "Weapon 1 Swap",
	"Weapon 2": "Weapon 2 Swap",
	"Weapon 1 Swap": "Weapon 1",
	"Weapon 2 Swap": "Weapon 2",
};

/**
 * A build's active weapon set: 2 when its `<Items useSecondWeaponSet="true">`, else 1. Reads the
 * real `<Items>` element: comments, CDATA and `<Notes>` text are skipped; either quote is accepted.
 */
export function activeWeaponSet(xml: string): 1 | 2 {
	const clean = maskXmlNoise(normalizeWeaponSetFormat(xml));
	const tag = /<Items(?:\s[^<>]*)?>/.exec(clean)?.[0] ?? "";
	return /\suseSecondWeaponSet\s*=\s*(["'])true\1/.test(tag) ? 2 : 1;
}

/** The two weapon slots of a weapon set, in that set's own numbering. */
export function weaponSetSlots(set: 1 | 2): [string, string] {
	return set === 2
		? ["Weapon 1 Swap", "Weapon 2 Swap"]
		: ["Weapon 1", "Weapon 2"];
}

/** A shared node allocated to a different weapon set (user value in the guide's numbering). */
export type WeaponSetNodeUnit = {
	kind: "weapon-set-node";
	nodeId: number;
	name: string;
	guide: AllocMode;
	user: AllocMode;
};

/** A paired skill group bound to different weapon sets (user value in the guide's numbering). */
export type WeaponSetGroupUnit = {
	kind: "weapon-set-group";
	key: string | null;
	name: string;
	occurrence: number;
	guide: GroupSets;
	user: GroupSets;
};

export type WeaponSetDiffUnit = WeaponSetNodeUnit | WeaponSetGroupUnit;

/** A user `allocMode` in the guide's set numbering. */
export function mapMode(mode: AllocMode, mapping: WeaponSetMapping): AllocMode {
	if (mapping === "identity" || mode === 0) return mode;
	return mode === 1 ? 2 : 1;
}

/** A user group's sets in the guide's set numbering. */
export function mapSets(sets: GroupSets, mapping: WeaponSetMapping): GroupSets {
	return mapping === "swapped"
		? { set1: sets.set2, set2: sets.set1 }
		: { set1: sets.set1, set2: sets.set2 };
}

const WEAPON_SLOTS = ["Weapon 1", "Weapon 2", "Weapon 1 Swap", "Weapon 2 Swap"];

function asMode(n: number): AllocMode {
	return n === 1 || n === 2 ? n : 0;
}

function sameSets(a: GroupSets, b: GroupSets): boolean {
	return a.set1 === b.set1 && a.set2 === b.set2;
}

function setsOf(group: SkillGroupFact): GroupSets {
	return { set1: group.set1, set2: group.set2 };
}

type SharedNode = { user: NodeFact; guide: AllocMode; userMode: AllocMode };

/** Main-tree nodes allocated in both builds, ascending by id. */
function sharedNodes(guide: BuildFacts, user: BuildFacts): SharedNode[] {
	const guideModes = new Map<number, AllocMode>();
	for (const n of guide.tree.nodes) {
		if (n.ascendancy === null) guideModes.set(n.id, asMode(n.allocMode));
	}
	const shared: SharedNode[] = [];
	for (const n of user.tree.nodes) {
		const g = n.ascendancy === null ? guideModes.get(n.id) : undefined;
		if (g !== undefined) {
			shared.push({ user: n, guide: g, userMode: asMode(n.allocMode) });
		}
	}
	return shared.sort((a, b) => a.user.id - b.user.id);
}

type GroupPair = { guide: IndexedGroup; user: IndexedGroup };

/** Paired skill groups (the skills part's pairing), in user group order. */
function groupPairs(guide: BuildFacts, user: BuildFacts): GroupPair[] {
	const userGroups = indexGroups(user.skills.groups);
	const { guideForUser } = pairGroups(
		indexGroups(guide.skills.groups),
		userGroups,
	);
	const pairs: GroupPair[] = [];
	for (const u of userGroups) {
		const g = guideForUser.get(u.index);
		if (g) pairs.push({ guide: g, user: u });
	}
	return pairs;
}

function slotItem(facts: BuildFacts, slot: string): ItemFact | null {
	return facts.items.slots.find((s) => s.slot === slot)?.item ?? null;
}

function sameItem(a: ItemFact | null, b: ItemFact | null): boolean {
	if (a === null || b === null) return a === b;
	return normalizeItemText(a.text) === normalizeItemText(b.text);
}

function mappingCost(
	guide: BuildFacts,
	user: BuildFacts,
	nodes: SharedNode[],
	pairs: GroupPair[],
	mapping: WeaponSetMapping,
): number {
	let cost = 0;
	for (const n of nodes) {
		if (n.guide !== mapMode(n.userMode, mapping)) cost += 1;
	}
	for (const p of pairs) {
		const g = setsOf(p.guide.group);
		const u = mapSets(setsOf(p.user.group), mapping);
		if (!sameSets(g, u)) cost += 1;
	}
	for (const slot of WEAPON_SLOTS) {
		const userSlot = mapping === "swapped" ? (WEAPON_SWAP[slot] ?? slot) : slot;
		if (!sameItem(slotItem(guide, slot), slotItem(user, userSlot))) cost += 1;
	}
	return cost;
}

/** "swapped" iff numbering the user's sets the other way round costs strictly less. */
export function weaponSetMapping(
	guide: BuildFacts,
	user: BuildFacts,
): WeaponSetMapping {
	const nodes = sharedNodes(guide, user);
	const pairs = groupPairs(guide, user);
	const identity = mappingCost(guide, user, nodes, pairs, "identity");
	const swapped = mappingCost(guide, user, nodes, pairs, "swapped");
	return swapped < identity ? "swapped" : "identity";
}

/** Node units, then group units, user values in the guide's numbering. */
export function diffWeaponSets(
	guide: BuildFacts,
	user: BuildFacts,
	mapping: WeaponSetMapping,
): WeaponSetDiffUnit[] {
	const nodeUnits: WeaponSetNodeUnit[] = [];
	for (const n of sharedNodes(guide, user)) {
		const mapped = mapMode(n.userMode, mapping);
		if (n.guide !== mapped) {
			nodeUnits.push({
				kind: "weapon-set-node",
				nodeId: n.user.id,
				name: n.user.name,
				guide: n.guide,
				user: mapped,
			});
		}
	}
	const groupUnits: WeaponSetGroupUnit[] = [];
	for (const p of groupPairs(guide, user)) {
		const g = setsOf(p.guide.group);
		const u = mapSets(setsOf(p.user.group), mapping);
		if (!sameSets(g, u)) {
			groupUnits.push({
				kind: "weapon-set-group",
				key: p.user.key,
				name: p.user.name,
				occurrence: p.user.occurrence,
				guide: g,
				user: u,
			});
		}
	}
	return [...nodeUnits, ...groupUnits];
}
