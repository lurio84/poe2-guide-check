/** R-07 weapon-set mapping and units; R-33 third weapon set. Contracts: contracts/R-07-weaponsets.md, spec/R-33.md. */
import { maskXmlNoise } from "../parse.ts";
import { normalizeWeaponSetFormat } from "../weapon-set-format.ts";
import { normalizeItemText } from "./items.ts";
import {
	type IndexedGroup,
	indexGroups,
	pairGroups,
	type UserFlags,
} from "./skills.ts";
import type { SkillGroupFact } from "./skills-types.ts";
import {
	type BuildFacts,
	type ItemFact,
	type NodeFact,
	rawItemText,
} from "./types.ts";

export type WeaponSetMapping =
	| "identity"
	| "swapped"
	| "swap-2-3"
	| "swap-1-3"
	| "cycle-231"
	| "cycle-312";
export type WeaponSet = 1 | 2 | 3;
export type AllocMode = 0 | WeaponSet;
/** A group's weapon sets; `set3` only in three-set comparisons (R-33 rule 5). */
export type GroupSets = { set1: boolean; set2: boolean; set3?: boolean };

/**
 * Entry k is the guide set that user set k+1 maps to (R-33 rule 3). Order matters: a cost tie that
 * R-07b's main-skill and active-set preferences leave open keeps the earliest, so `identity` first.
 */
const PERMUTATIONS: Readonly<
	Record<WeaponSetMapping, readonly [WeaponSet, WeaponSet, WeaponSet]>
> = {
	identity: [1, 2, 3],
	swapped: [2, 1, 3],
	"swap-2-3": [1, 3, 2],
	"swap-1-3": [3, 2, 1],
	"cycle-231": [2, 3, 1],
	"cycle-312": [3, 1, 2],
};
const ALL_MAPPINGS = Object.keys(PERMUTATIONS) as WeaponSetMapping[];
const TWO_SET_MAPPINGS: WeaponSetMapping[] = ["identity", "swapped"];

/** The guide set that user set `set` maps to. */
function guideSetOf(set: WeaponSet, mapping: WeaponSetMapping): WeaponSet {
	return PERMUTATIONS[mapping][set - 1] as WeaponSet;
}

/**
 * R-07: what a report says once about the numbering, naming each set that changes number;
 * undefined under `identity`.
 */
export function weaponSetMappingNote(
	mapping: WeaponSetMapping,
): string | undefined {
	if (mapping === "identity") return undefined;
	const pairs = ([1, 2, 3] as const)
		.filter((set) => guideSetOf(set, mapping) !== set)
		.map((set) => `set ${set} is the guide's set ${guideSetOf(set, mapping)}`);
	const how =
		mapping === "swapped" ? "the other way round from" : "differently from";
	return `Your weapon sets are numbered ${how} the guide's. Your ${pairs.slice(0, -1).join(", your ")} and your ${pairs.at(-1)}.`;
}

/** The user set that maps to guide set `set` (the inverse permutation). */
export function userSetOf(
	set: WeaponSet,
	mapping: WeaponSetMapping,
): WeaponSet {
	return (PERMUTATIONS[mapping].indexOf(set) + 1) as WeaponSet;
}

export const WEAPON_SWAP: Readonly<Record<string, string>> = {
	"Weapon 1": "Weapon 1 Swap",
	"Weapon 2": "Weapon 2 Swap",
	"Weapon 1 Swap": "Weapon 1",
	"Weapon 2 Swap": "Weapon 2",
};

/** PoB2 weapon-slot suffix per weapon set (`Common.lua:604`). */
const SET_SUFFIX: Readonly<Record<WeaponSet, string>> = {
	1: "",
	2: " Swap",
	3: " Set 3",
};
const WEAPON_SLOT_RE = /^(Weapon [12])( Swap| Set 3)?$/;

/** Moves a weapon slot to the set `toSet` gives for its own set; other slots stay. */
function moveWeaponSlot(
	slot: string,
	toSet: (set: WeaponSet) => WeaponSet,
): string {
	const m = WEAPON_SLOT_RE.exec(slot);
	if (!m) return slot;
	const set: WeaponSet = m[2] === " Swap" ? 2 : m[2] === " Set 3" ? 3 : 1;
	return `${m[1]}${SET_SUFFIX[toSet(set)]}`;
}

/** The user slot whose item is compared with guide slot `slot` under `mapping`. */
export function userSlotFor(slot: string, mapping: WeaponSetMapping): string {
	return moveWeaponSlot(slot, (set) => userSetOf(set, mapping));
}

/** True for the mappings a two-set comparison considers (`identity`, `swapped`). */
export function isTwoSetMapping(mapping: WeaponSetMapping): boolean {
	return TWO_SET_MAPPINGS.includes(mapping);
}

/**
 * The item slots a comparison looks at: two-set comparisons drop the " Set 3" weapon slots, whose
 * leftover items are inactive (R-33 rule 2); three-set comparisons keep every slot.
 */
export function comparedSlots<T extends { slot: string }>(
	slots: readonly T[],
	threeSets: boolean,
): readonly T[] {
	return threeSets ? slots : slots.filter((e) => !/ Set 3$/.test(e.slot));
}

/** The guide-numbered name of user slot `slot` under `mapping`. */
export function guideSlotFor(slot: string, mapping: WeaponSetMapping): string {
	return moveWeaponSlot(slot, (set) => guideSetOf(set, mapping));
}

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
export function weaponSetSlots(set: WeaponSet): [string, string] {
	if (set === 3) return ["Weapon 1 Set 3", "Weapon 2 Set 3"];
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
	return mode === 0 ? 0 : guideSetOf(mode, mapping);
}

/** A user group's sets in the guide's set numbering (`set3` kept only when present). */
export function mapSets(sets: GroupSets, mapping: WeaponSetMapping): GroupSets {
	const userSets = [sets.set1, sets.set2, sets.set3];
	const at = (set: WeaponSet): boolean =>
		userSets[userSetOf(set, mapping) - 1] !== false;
	return sets.set3 === undefined
		? { set1: at(1), set2: at(2) }
		: { set1: at(1), set2: at(2), set3: at(3) };
}

const TWO_SET_SLOTS = [
	"Weapon 1",
	"Weapon 2",
	"Weapon 1 Swap",
	"Weapon 2 Swap",
];
const THREE_SET_SLOTS = [...TWO_SET_SLOTS, "Weapon 1 Set 3", "Weapon 2 Set 3"];

/** A build has three sets iff its item set says so or a main-tree node is in set 3 (R-33 rule 1). */
export function hasThreeSets(facts: BuildFacts): boolean {
	return (
		facts.items.weaponSetCount === 3 ||
		facts.tree.nodes.some((n) => n.ascendancy === null && n.allocMode === 3)
	);
}

/** A comparison is three-set iff either build has three sets. */
export function isThreeSetComparison(
	guide: BuildFacts,
	user: BuildFacts,
): boolean {
	return hasThreeSets(guide) || hasThreeSets(user);
}

function asMode(n: number): AllocMode {
	return n === 1 || n === 2 || n === 3 ? n : 0;
}

function sameSets(a: GroupSets, b: GroupSets): boolean {
	return a.set1 === b.set1 && a.set2 === b.set2 && a.set3 === b.set3;
}

/** A group's sets; with three sets a missing `set3` counts as true, as in PoB. */
function setsOf(group: SkillGroupFact, threeSets: boolean): GroupSets {
	return threeSets
		? { set1: group.set1, set2: group.set2, set3: group.set3 !== false }
		: { set1: group.set1, set2: group.set2 };
}

type SharedNode = { user: NodeFact; guide: AllocMode; userMode: AllocMode };

/** Main-tree nodes allocated in both builds (with `ascendancy`, its nodes too), ascending by id. */
function sharedNodes(
	guide: BuildFacts,
	user: BuildFacts,
	ascendancy = false,
): SharedNode[] {
	const counts = (n: NodeFact) => ascendancy || n.ascendancy === null;
	const guideModes = new Map<number, AllocMode>();
	for (const n of guide.tree.nodes) {
		if (counts(n)) guideModes.set(n.id, asMode(n.allocMode));
	}
	const shared: SharedNode[] = [];
	for (const n of user.tree.nodes) {
		const g = counts(n) ? guideModes.get(n.id) : undefined;
		if (g !== undefined) {
			shared.push({ user: n, guide: g, userMode: asMode(n.allocMode) });
		}
	}
	return shared.sort((a, b) => a.user.id - b.user.id);
}

type GroupPair = { guide: IndexedGroup; user: IndexedGroup };

/** User flags in the guide's numbering under `mapping`, for the pairing tie-break. */
export function userFlagsFor(
	mapping: WeaponSetMapping,
	threeSets: boolean,
): UserFlags {
	const flags = (s: GroupSets): [boolean, boolean, boolean] => [
		s.set1,
		s.set2,
		s.set3 !== false,
	];
	return {
		guide: (g) => flags(setsOf(g.group, threeSets)),
		user: (g) => flags(mapSets(setsOf(g.group, threeSets), mapping)),
	};
}

/** Paired skill groups (the skills part's pairing under `mapping`), in user group order. */
function groupPairs(
	guide: BuildFacts,
	user: BuildFacts,
	mapping: WeaponSetMapping,
	threeSets: boolean,
): GroupPair[] {
	const userGroups = indexGroups(user.skills.groups);
	const { guideForUser } = pairGroups(
		indexGroups(guide.skills.groups),
		userGroups,
		userFlagsFor(mapping, threeSets),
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
	return (
		normalizeItemText(rawItemText(a)) === normalizeItemText(rawItemText(b))
	);
}

function mappingCost(
	guide: BuildFacts,
	user: BuildFacts,
	nodes: SharedNode[],
	mapping: WeaponSetMapping,
	threeSets: boolean,
): number {
	let cost = 0;
	for (const n of nodes) {
		if (n.guide !== mapMode(n.userMode, mapping)) cost += 1;
	}
	for (const p of groupPairs(guide, user, mapping, threeSets)) {
		const g = setsOf(p.guide.group, threeSets);
		const u = mapSets(setsOf(p.user.group, threeSets), mapping);
		if (!sameSets(g, u)) cost += 1;
	}
	for (const slot of threeSets ? THREE_SET_SLOTS : TWO_SET_SLOTS) {
		const userSlot = userSlotFor(slot, mapping);
		if (!sameItem(slotItem(guide, slot), slotItem(user, userSlot))) cost += 1;
	}
	return cost;
}

/** What R-07b reads beyond the facts being diffed. */
export type MappingTieInput = {
	/** The guide's main-skill set after R-17l aligned it; default: the guide facts' own. */
	guideMainSet?: WeaponSet;
	/** Both builds' saved active sets; step 2 is skipped unless both are given. */
	guideActiveSet?: WeaponSet;
	userActiveSet?: WeaponSet;
};
export type MappingChoice = {
	mapping: WeaponSetMapping;
	/** R-07b step 1 decided: the costs tied and the main skills' sets ruled out some mapping. */
	byMainSkill: boolean;
};

/** The mappings that send user set `from` to guide set `to`; all of them when none does or a set is unknown. */
function preferSending(
	mappings: WeaponSetMapping[],
	from: WeaponSet | undefined,
	to: WeaponSet | undefined,
): WeaponSetMapping[] {
	if (from === undefined || to === undefined) return mappings;
	const fits = mappings.filter((m) => guideSetOf(from, m) === to);
	return fits.length > 0 ? fits : mappings;
}

/**
 * The cheapest numbering of the user's sets: two-set comparisons try `identity` and `swapped`,
 * three-set ones all six. A cost tie (R-07b) prefers the main skill's set on the guide's, then the
 * saved active set on the guide's, then the earliest candidate.
 */
export function chooseWeaponSetMapping(
	guide: BuildFacts,
	user: BuildFacts,
	tie: MappingTieInput = {},
): MappingChoice {
	const threeSets = isThreeSetComparison(guide, user);
	const nodes = sharedNodes(guide, user);
	let cheapest: WeaponSetMapping[] = [];
	let bestCost = Number.POSITIVE_INFINITY;
	for (const mapping of threeSets ? ALL_MAPPINGS : TWO_SET_MAPPINGS) {
		const cost = mappingCost(guide, user, nodes, mapping, threeSets);
		if (cost < bestCost) {
			cheapest = [mapping];
			bestCost = cost;
		} else if (cost === bestCost) {
			cheapest.push(mapping);
		}
	}
	const byMain = preferSending(
		cheapest,
		user.skills.mainSkillWeaponSet,
		tie.guideMainSet ?? guide.skills.mainSkillWeaponSet,
	);
	const [mapping = "identity"] = preferSending(
		byMain,
		tie.userActiveSet,
		tie.guideActiveSet,
	);
	return { mapping, byMainSkill: byMain.length < cheapest.length };
}

/** The mapping `chooseWeaponSetMapping` picks. */
export function weaponSetMapping(
	guide: BuildFacts,
	user: BuildFacts,
	tie?: MappingTieInput,
): WeaponSetMapping {
	return chooseWeaponSetMapping(guide, user, tie).mapping;
}

/** Node units, then group units, user values in the guide's numbering. */
export function diffWeaponSets(
	guide: BuildFacts,
	user: BuildFacts,
	mapping: WeaponSetMapping,
): WeaponSetDiffUnit[] {
	const threeSets = isThreeSetComparison(guide, user);
	const nodeUnits: WeaponSetNodeUnit[] = [];
	// Master at Arms' Weapon Mastery passives can be in one set too. They have their line here, but no say in
	// the mapping, which every number depends on.
	for (const n of sharedNodes(guide, user, true)) {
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
	for (const p of groupPairs(guide, user, mapping, threeSets)) {
		const g = setsOf(p.guide.group, threeSets);
		const u = mapSets(setsOf(p.user.group, threeSets), mapping);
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
