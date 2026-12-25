/**
 * R-08-path: which passives the player can reach. Path of Building's own rule (PassiveSpec.lua, CanPathThroughAllocMode):
 * a passive of every weapon set hangs only from others of every set; one bound to a set, from those or from its own set's.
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

export type TreeConnection = {
	/** Whether a guide-only passive may hang straight from the player's tree. */
	canStart(id: number): boolean;
	/** From one guide-only passive to the next one of a path. */
	canStep(from: number, to: number): boolean;
	/** A jewel or keystone of the player's lets them take it with no path to it. */
	isFree(id: number): boolean;
	/**
	 * Undefined when all of `nodes`, taken together, connect to the player's tree. Else the weapon sets whose points
	 * they touch it through, ascending; none when they do not touch it.
	 */
	apart(nodes: readonly number[]): WeaponSet[] | undefined;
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
	return {
		canStart,
		canStep: (from, to) => hangsFrom(modeOf(to), modeOf(from)),
		isFree: (id) => free.has(id),
		apart(nodes) {
			const left = new Set(nodes);
			const queue = nodes.filter(canStart);
			for (const id of queue) left.delete(id);
			for (let i = 0; i < queue.length; i++) {
				const from = queue[i] as number;
				for (const id of near(from))
					if (left.has(id) && hangsFrom(modeOf(id), modeOf(from))) {
						left.delete(id);
						queue.push(id);
					}
			}
			// A quest reward is free, and its place in the tree data means nothing.
			const unmet = [...left].filter(
				(id) => !free.has(id) && !guideById.get(id)?.questReward,
			);
			if (unmet.length === 0) return undefined;
			const sets = new Set<WeaponSet>();
			for (const id of unmet)
				for (const l of near(id)) {
					const from = inTree.get(l);
					if (from) sets.add(from);
				}
			return [...sets].sort((a, b) => a - b);
		},
	};
}
