/**
 * R-08-path: which passives the player can reach. Path of Building's own rules (PassiveSpec.lua). CanPathThroughAllocMode:
 * a passive of every weapon set hangs only from others of every set; one bound to a set, from those or from its own set's.
 * BuildNodePathsToRootNodes: nothing leads to a locked passive, or through it, until all that unlock it are taken.
 */
import type { TreeFacts } from "./types.ts";
import {
	userSetOf,
	type WeaponSet,
	type WeaponSetMapping,
} from "./weaponsets.ts";

/** 0: a passive of every weapon set. Else the one set it is bound to, in the player's numbering. */
type Mode = 0 | WeaponSet;

const asMode = (n: number): Mode => (n === 1 || n === 2 || n === 3 ? n : 0);

const hangsFrom = (mode: Mode, from: Mode): boolean =>
	from === 0 || from === mode;

/** Why the player cannot take some passives as they are. */
export type Apart = {
	/** The weapon sets of the player whose points they touch their tree through, ascending; none when they do not. */
	sets: WeaponSet[];
	/** They connect, but passives of theirs are locked. */
	locked?: Locked;
};

/**
 * The passives the player has to take first, by name; `way`: the notable is not locked, but a passive on the way is;
 * `only`: the ascendancy that alone can take them, when the player has another one; `orItem`: an item gives the same.
 */
export type Locked = {
	until: string[];
	way?: true;
	only?: string;
	orItem?: true;
};

export type TreeConnection = {
	/** Whether a guide-only passive may hang straight from the player's tree. */
	canStart(id: number): boolean;
	/** From one guide-only passive to the next one of a path. */
	canStep(from: number, to: number): boolean;
	/** Whether the player's passives and `taken` hold all that unlock it. */
	isOpen(id: number, taken: () => Iterable<number>): boolean;
	/** A jewel or keystone of the player's lets them take it with no path to it. */
	isFree(id: number): boolean;
	/** Undefined when the player can take all of `nodes` together. `target`: the notable they lead to. */
	apart(nodes: readonly number[], target?: number | null): Apart | undefined;
};

/** The player's passives that connect to their class's start, with their modes. */
function playerTree(user: TreeFacts): Map<number, Mode> {
	const byId = new Map(
		user.nodes.filter((n) => n.ascendancy === null).map((n) => [n.id, n]),
	);
	const starts = [...byId.values()].filter((n) => n.type === "ClassStart");
	const inTree = new Map<number, Mode>(
		(starts.length > 0 ? starts : [...byId.values()]).map((n) => [
			n.id,
			asMode(n.allocMode),
		]),
	);
	for (const id of user.otherStarts ?? []) inTree.set(id, 0);
	const near = new Map<number, number[]>();
	for (const n of byId.values())
		for (const l of n.linked) {
			near.set(n.id, [...(near.get(n.id) ?? []), l]);
			near.set(l, [...(near.get(l) ?? []), n.id]);
		}
	const queue = [...inTree.keys()];
	for (let i = 0; i < queue.length; i++) {
		const from = queue[i] as number;
		for (const id of near.get(from) ?? []) {
			const n = byId.get(id);
			if (!n || inTree.has(id)) continue;
			const mode = asMode(n.allocMode);
			if (!hangsFrom(mode, inTree.get(from) as Mode)) continue;
			inTree.set(id, mode);
			queue.push(id);
		}
	}
	return inTree;
}

export function treeConnection(
	guide: TreeFacts,
	user: TreeFacts,
	mapping: WeaponSetMapping,
): TreeConnection {
	const inTree = playerTree(user);
	const free = new Set(user.freeNodes ?? []);
	const guideById = new Map(guide.nodes.map((n) => [n.id, n]));
	const modeOf = (id: number): Mode => {
		const mode = asMode(guideById.get(id)?.allocMode ?? 0);
		return mode === 0 ? 0 : userSetOf(mode, mapping);
	};
	const linkedFrom = new Map<number, number[]>();
	for (const n of [...guide.nodes, ...user.nodes])
		for (const l of n.linked)
			linkedFrom.set(l, [...(linkedFrom.get(l) ?? []), n.id]);
	const near = (id: number): number[] => [
		...(guideById.get(id)?.linked ?? []),
		...(linkedFrom.get(id) ?? []),
	];
	const canStart = (id: number): boolean =>
		near(id).some((l) => {
			const from = inTree.get(l);
			return from !== undefined && hangsFrom(modeOf(id), from);
		});
	const owned = new Set(user.nodes.map((n) => n.id));
	const missing = (id: number, taken: ReadonlySet<number>) =>
		(guideById.get(id)?.needs ?? []).filter(
			(n) => !owned.has(n.id) && !taken.has(n.id),
		);
	// Taken without a path: a quest reward is free, and its place in the tree data means nothing.
	const needsNoPath = (id: number): boolean =>
		free.has(id) || guideById.get(id)?.questReward !== undefined;

	/** What the player ends up with when they take all they can of `nodes`, one after another. */
	function takeAll(nodes: readonly number[]): Set<number> {
		const taken = new Set<number>();
		// A passive taken without a path carries no other one.
		const carries = new Set<number>();
		const reached = (id: number): boolean =>
			canStart(id) ||
			near(id).some((l) => carries.has(l) && hangsFrom(modeOf(id), modeOf(l)));
		let grew = true;
		while (grew) {
			grew = false;
			for (const id of nodes) {
				if (carries.has(id) || missing(id, taken).length > 0) continue;
				if (reached(id)) carries.add(id);
				else if (taken.has(id) || !needsNoPath(id)) continue;
				taken.add(id);
				grew = true;
			}
		}
		return taken;
	}

	/** The locked passives that keep `left` out; undefined when one of them waits for a passive behind itself. */
	function lockOf(
		left: ReadonlySet<number>,
		taken: ReadonlySet<number>,
		target: number | null,
	): Locked | undefined {
		// Of a chain of locks, the first one: the others open with it.
		const first = [...left].filter((id) => {
			const needs = missing(id, taken);
			return needs.length > 0 && !needs.some((n) => left.has(n.id));
		});
		if (first.length === 0) return undefined;
		const none = new Set<number>();
		const until = new Set(
			first.flatMap((id) => missing(id, none).map((n) => n.name)),
		);
		return {
			until: [...until],
			...(target !== null && !first.includes(target) ? { way: true } : {}),
		};
	}

	return {
		canStart,
		canStep: (from, to) => hangsFrom(modeOf(to), modeOf(from)),
		isOpen: (id, taken) =>
			!guideById.get(id)?.needs || missing(id, new Set(taken())).length === 0,
		isFree: (id) => free.has(id),
		apart(nodes, target = null) {
			const taken = takeAll(nodes);
			const left = new Set(nodes.filter((id) => !taken.has(id)));
			if (left.size === 0) return undefined;
			const locked = lockOf(left, taken, target);
			if (locked) return { sets: [], locked };
			const sets = new Set<WeaponSet>();
			for (const id of left)
				for (const l of near(id)) {
					const from = inTree.get(l);
					if (from) sets.add(from);
				}
			return { sets: [...sets].sort((a, b) => a - b) };
		},
	};
}
