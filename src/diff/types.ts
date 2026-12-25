/** R-07: normalized per-build facts read from PoB2 by the Lua `facts` method. */
import type { ConfigFacts } from "./config-types.ts";
import type { SkillsFacts } from "./skills-types.ts";

export type Attribute = "Strength" | "Dexterity" | "Intelligence";

/** One allocated passive node, as PoB2 holds it after loading the build. */
export type NodeFact = {
	id: number;
	/** PoB2 display name (`node.dn`). */
	name: string;
	/** PoB2 `node.type`: Normal, Notable, Keystone, Socket, ClassStart, AscendClassStart, ... */
	type: string;
	/** `node.ascendancyName`, or null for main-tree nodes. */
	ascendancy: string | null;
	/** Attribute chosen on a Str/Dex/Int node (`hashOverrides[id].dn`), else null. */
	attribute: Attribute | null;
	/** PoB2 `node.allocMode`: 0 = every weapon set, 1/2/3 = weapon-set passive (3: R-33 third set). */
	allocMode: number;
	/** Ids of every node linked to this one in the tree (allocated or not), ascending. */
	linked: number[];
	/**
	 * R-09q: a 1_0 quest-reward node (free: PoB2 `CountAllocNodes` skips `isFreeAllocate`). "fixed" ones
	 * are allocated on both builds under the realistic profile, so they never become diff units;
	 * "choice" (`isMultipleChoiceVariant`) ones stay build-specific. Absent on every other node.
	 */
	questReward?: "fixed" | "choice";
	/**
	 * R-07-choice: the option saved on a multiple-choice node, with the node's own tree name (`name`
	 * above is the option's). Absent on every other node and when the build saved no option.
	 */
	choice?: { node: string } & ChoiceOption;
	/** R-08-path: the passives that unlock this one, all of them needed (PoB2 `unlockConstraint`); absent when none. */
	needs?: { id: number; name: string }[];
	/** R-11m: the lines Path of Building marks as not counted, whole sentences; absent when none. */
	uncounted?: string[];
};

/** R-07-choice: one option; `name` also carries its stats when another option of the node has the same name. */
export type ChoiceOption = { effectId: number; name: string };

export type TreeFacts = {
	treeVersion: string;
	className: string;
	ascendClassName: string;
	/** Allocated nodes, ascending by id (item-granted free nodes and cluster ids >= 65536 excluded). */
	nodes: NodeFact[];
	/** R-08-path: passives this build may take with no path to them (PoB2 `intuitiveLeapLikesAffecting`); absent when none. */
	freeNodes?: number[];
	/** R-08-path: other classes' starts this build may also start from; absent when none. */
	otherStarts?: number[];
};

/** An equipped item: PoB2 `item.name`, `item.rarity` and its text in two forms. */
export type ItemFact = {
	name: string;
	rarity: string;
	/** R-11-item-lines: the text to show: only the mod lines PoB applies, with their rolls. Never equip it. */
	text: string;
	/** PoB2 `item:BuildRaw()`, every variant and range included; absent when equal to `text`. Read it through `rawItemText`. */
	raw?: string;
	/** R-11m: the lines Path of Building marks as not counted, whole sentences; absent when none. */
	uncounted?: string[];
};

/** The text that equips, rebuilds or compares an item; `text` when the fact has no separate raw text. */
export const rawItemText = (item: ItemFact): string => item.raw ?? item.text;

export type JewelFact = {
	nodeId: number;
	item: ItemFact;
	/** Socket node IDs granted by this jewel (e.g. Voices), ascending, when non-empty. */
	grantedSockets?: number[];
	/** PoB2 base type (`item.baseName`). */
	base?: string;
	socketClass?: SocketClass;
	/** The jewel's position changes what PoB counts (a radius, distance to the class start). */
	perSocket?: true;
};

/** `sinister`: granted by Voices; `phylactery`: the Lich's Crystalline Phylactery. */
export type SocketClass = "normal" | "sinister" | "phylactery" | "charm";

/** A worn charm; `counts`: ticked and within the build's charm limit, in slot order. */
export type CharmFact = {
	slot: string;
	base: string;
	counts: boolean;
	unticked?: true;
};

export type ItemsFacts = {
	/** Every non-socket slot of the active item set, in PoB2's slot order. */
	slots: { slot: string; item: ItemFact | null }[];
	/** Socketed jewels, ascending by socket node id. */
	jewels: JewelFact[];
	/** R-33 / R-33c: PoB2 `GetWeaponSetCount()` (`Classes/ItemsTab.lua:1607-1611`); absent means 2. */
	weaponSetCount?: 2 | 3;
	/** Allocated jewel sockets, filled or not, ascending by node id. */
	sockets?: { nodeId: number; socketClass?: SocketClass }[];
	/** PoB2 `output.CharmLimit` and the worn charms, under the config the facts were read with. */
	charmLimit?: number;
	charms?: CharmFact[];
};

export type BuildFacts = {
	tree: TreeFacts;
	items: ItemsFacts;
	skills: SkillsFacts;
	config: ConfigFacts;
};
