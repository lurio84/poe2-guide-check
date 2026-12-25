/** R-07 units (1) tree node + path / removals, (2) attribute choice, (3) ascendancy. Contract: contracts/R-07-tree.md. */
import {
	type Locked,
	type TreeConnection,
	treeConnection,
} from "./tree-connection.ts";
import type { Attribute, ChoiceOption, NodeFact, TreeFacts } from "./types.ts";
import type { WeaponSetMapping } from "./weaponsets.ts";

/** A line of the passive called `of`. */
export type PassiveLine = { of: string; line: string };

const passiveLines = (
	nodes: readonly (NodeFact | undefined)[],
): Pick<TreeUnit, "uncounted"> => {
	const lines = nodes.flatMap((n) =>
		(n?.uncounted ?? []).map((line) => ({ of: n?.name ?? "", line })),
	);
	return lines.length > 0 ? { uncounted: lines } : {};
};

export type TreeUnit = {
	kind: "tree";
	op: "add" | "remove";
	/** The notable/keystone the block is for; null for a leftover connected component. */
	target: number | null;
	/** Target's name; "" for a leftover component. */
	name: string;
	/**
	 * Every node the unit allocates (add) or deallocates (remove).
	 * add with target: the path from the user's tree outward, then the target last.
	 * remove with target: the target first, then its travel nodes ascending.
	 * leftover (target null): ascending.
	 */
	nodes: number[];
	/** add with target only: path nodes that also appear in another add unit's nodes, ascending. Else []. */
	shared: number[];
	/** remove only: other user-allocated main-tree nodes no longer connected to the class start once `nodes` are gone, ascending. Else []. */
	orphans: number[];
	/**
	 * R-17q, set by the report on add units: the weapon set (guide numbering) of the unit's set-bound
	 * nodes; absent when it has none or they belong to more than one set.
	 */
	weaponSet?: 1 | 2 | 3;
	/**
	 * R-08-path, add only: the player cannot take these passives as they are, because they do not connect to the
	 * player's tree or some are locked. The player's weapon sets whose points they do touch, ascending; empty when they
	 * touch nothing.
	 */
	apart?: (1 | 2 | 3)[];
	/** R-08-path, with an empty `apart`: some of these passives are locked until the player takes others. */
	locked?: Locked;
	/**
	 * R-08-path, with `apart`: the notable of the guide path that leads to these passives once the player takes it;
	 * null when they need more than one path. Absent when no guide path does.
	 */
	after?: string | null;
	/** R-11m: the lines of these passives that Path of Building does not count; absent when none. */
	uncounted?: PassiveLine[];
};

export type AscendancyUnit = {
	kind: "ascendancy";
	op: "add" | "remove";
	nodeId: number;
	name: string;
	/** R-11m: the lines of it that Path of Building does not count; absent when none. */
	uncounted?: PassiveLine[];
};

export type AttributeUnit = {
	kind: "attribute";
	nodeId: number;
	name: string;
	user: Attribute | null;
	guide: Attribute | null;
};

/** R-07-choice: a multiple-choice node both builds hold with a different option. */
export type PassiveChoiceUnit = {
	kind: "passive-choice";
	nodeId: number;
	/** The node's own tree name, not an option's. */
	name: string;
	guide: ChoiceOption;
	user: ChoiceOption;
	/** R-09q: a campaign quest reward, listed only; absent on ascendancy nodes. */
	questReward?: true;
};

export type TreeDiffUnit =
	| TreeUnit
	| AscendancyUnit
	| AttributeUnit
	| PassiveChoiceUnit;

export type TreePointCounts = {
	passivePoints: number;
	ascendancyPoints: number;
	weaponSet1Points: number;
	weaponSet2Points: number;
	/** R-33: present only when above 0, so two-set output is unchanged. */
	weaponSet3Points?: number;
};

/** Points that pay for a passive in more than one weapon set: `sum - max`, given how many each set holds. */
export const sharedSetPoints = (sets: readonly number[]): number =>
	sets.reduce((a, b) => a + b, 0) - Math.max(0, ...sets);

/**
 * Counts allocated passive, ascendancy, and weapon-set points from PoB2 `TreeFacts`.
 * Matches PoB2 `PassiveSpec:CountAllocNodes()` + `Build.lua:1053`:
 * excludes `ClassStart` and `AscendClassStart`, and subtracts `ws1 + ws2 + ws3 - max(ws1, ws2, ws3)`
 * from main-tree nodes because a node in every weapon set costs one passive point (`Build.lua:1029-1033`;
 * `min(ws1, ws2)` when ws3 is 0).
 */
export function countTreePoints(tree: TreeFacts): TreePointCounts {
	let mainAllocated = 0;
	let ascendancyPoints = 0;
	let weaponSet1Points = 0;
	let weaponSet2Points = 0;
	let weaponSet3Points = 0;
	for (const node of tree.nodes) {
		// R-09q: quest-reward nodes are free (PoB2 CountAllocNodes skips isFreeAllocate nodes).
		if (
			node.type === "ClassStart" ||
			node.type === "AscendClassStart" ||
			node.questReward !== undefined
		) {
			continue;
		}
		if (node.ascendancy !== null) {
			ascendancyPoints += 1;
			continue;
		}
		mainAllocated += 1;
		if (node.allocMode === 1) weaponSet1Points += 1;
		else if (node.allocMode === 2) weaponSet2Points += 1;
		else if (node.allocMode === 3) weaponSet3Points += 1;
	}
	return {
		passivePoints:
			mainAllocated -
			sharedSetPoints([weaponSet1Points, weaponSet2Points, weaponSet3Points]),
		ascendancyPoints,
		weaponSet1Points,
		weaponSet2Points,
		...(weaponSet3Points > 0 ? { weaponSet3Points } : {}),
	};
}

const numAsc = (a: number, b: number) => a - b;

const isMainTree = (n: NodeFact): boolean =>
	n.ascendancy === null && n.type !== "AscendClassStart";

const isTarget = (n: NodeFact): boolean =>
	isMainTree(n) && (n.type === "Notable" || n.type === "Keystone");

/** Builds symmetric, deduplicated, ascending-sorted adjacency lists restricted to `allowed`. */
function buildAdjacency(
	nodes: Iterable<NodeFact>,
	allowed: Set<number>,
): Map<number, number[]> {
	const adjSets = new Map<number, Set<number>>();
	for (const id of allowed) adjSets.set(id, new Set());
	for (const n of nodes) {
		const aSet = adjSets.get(n.id);
		if (!aSet) continue;
		for (const other of n.linked) {
			if (other !== n.id && allowed.has(other)) {
				aSet.add(other);
				adjSets.get(other)?.add(n.id);
			}
		}
	}
	const adj = new Map<number, number[]>();
	for (const [id, set] of adjSets) {
		adj.set(id, [...set].sort(numAsc));
	}
	return adj;
}

/** Connected components of `subset` using only edges inside `subset`, each sorted ascending and ordered by smallest id. */
function connectedComponents(
	subset: Set<number>,
	adj: Map<number, number[]>,
): number[][] {
	const visited = new Set<number>();
	const components: number[][] = [];
	for (const start of [...subset].sort(numAsc)) {
		if (visited.has(start)) continue;
		const comp = [...reachableFrom([start], subset, adj)].sort(numAsc);
		for (const id of comp) visited.add(id);
		components.push(comp);
	}
	return components;
}

/**
 * Multi-source BFS from `starts` (sorted ascending) over `adj`.
 * Expanding each layer in order of increasing lexicographic path guarantees that the first time
 * a node is reached gives its shortest, lexicographically smallest outward path.
 */
function computeShortestPaths(
	starts: number[],
	adj: Map<number, number[]>,
	canStep: (from: number, to: number, path: () => number[]) => boolean = () =>
		true,
): Map<number, number | null> {
	const parent = new Map<number, number | null>();
	let frontier: number[] = [];
	for (const s of starts) {
		if (!parent.has(s)) {
			parent.set(s, null);
			frontier.push(s);
		}
	}
	while (frontier.length > 0) {
		const next: number[] = [];
		for (const u of frontier) {
			for (const v of adj.get(u) ?? []) {
				const path = () => reconstructPath(u, parent);
				if (!parent.has(v) && canStep(u, v, path)) {
					parent.set(v, u);
					next.push(v);
				}
			}
		}
		frontier = next;
	}
	return parent;
}

function reconstructPath(
	target: number,
	parent: Map<number, number | null>,
): number[] {
	const path: number[] = [];
	let cur: number | null | undefined = target;
	while (cur !== null && cur !== undefined) {
		path.push(cur);
		cur = parent.get(cur);
	}
	path.reverse();
	return path;
}

function initialDegrees(
	remaining: Set<number>,
	adj: Map<number, number[]>,
): Map<number, number> {
	const degree = new Map<number, number>();
	for (const id of remaining) {
		const nbrs = adj.get(id) ?? [];
		degree.set(id, nbrs.filter((n) => remaining.has(n)).length);
	}
	return degree;
}

/**
 * Prune(X): repeatedly drop every node in X that is user-only, main-tree, not a target,
 * not ClassStart, and has at most one adjacent node in X; return the dropped set.
 */
function prune(
	nodes: Set<number>,
	adj: Map<number, number[]>,
	prunable: Set<number>,
): Set<number> {
	const remaining = new Set(nodes);
	const degree = initialDegrees(remaining, adj);
	const queue = [...remaining].filter(
		(id) => prunable.has(id) && (degree.get(id) ?? 0) <= 1,
	);
	const dropped = new Set<number>();
	for (let i = 0; i < queue.length; i++) {
		const id = queue[i] as number;
		if (!remaining.has(id)) continue;
		remaining.delete(id);
		dropped.add(id);
		for (const nbr of adj.get(id) ?? []) {
			if (!remaining.has(nbr)) continue;
			const nextDeg = (degree.get(nbr) ?? 0) - 1;
			degree.set(nbr, nextDeg);
			if (prunable.has(nbr) && nextDeg <= 1) queue.push(nbr);
		}
	}
	return dropped;
}

function reachableFrom(
	starts: number[],
	allowed: Set<number>,
	adj: Map<number, number[]>,
): Set<number> {
	const seen = new Set<number>();
	const queue: number[] = [];
	for (const s of starts) {
		if (allowed.has(s) && !seen.has(s)) {
			seen.add(s);
			queue.push(s);
		}
	}
	for (let i = 0; i < queue.length; i++) {
		const cur = queue[i] as number;
		for (const nbr of adj.get(cur) ?? []) {
			if (allowed.has(nbr) && !seen.has(nbr)) {
				seen.add(nbr);
				queue.push(nbr);
			}
		}
	}
	return seen;
}

function findGuideOnlyMain(
	guideById: Map<number, NodeFact>,
	userById: Map<number, NodeFact>,
	userMainIds: Set<number>,
	userMainLinked: Set<number>,
) {
	const ids = new Set<number>();
	const targets: number[] = [];
	const starts: number[] = [];
	for (const n of guideById.values()) {
		// Another class's start is no passive: nobody can take it or go through it.
		if (!isMainTree(n) || n.type === "ClassStart" || userById.has(n.id))
			continue;
		ids.add(n.id);
		if (isTarget(n)) targets.push(n.id);
		if (userMainLinked.has(n.id) || n.linked.some((l) => userMainIds.has(l))) {
			starts.push(n.id);
		}
	}
	targets.sort(numAsc);
	starts.sort(numAsc);
	return { ids, targets, starts };
}

function buildAddUnits(
	guideById: Map<number, NodeFact>,
	userById: Map<number, NodeFact>,
	userMainIds: Set<number>,
	userMainLinked: Set<number>,
	connection: TreeConnection,
): TreeUnit[] {
	const {
		ids: guideOnlyMainIds,
		targets: guideOnlyTargets,
		starts: addStarts,
	} = findGuideOnlyMain(guideById, userById, userMainIds, userMainLinked);

	const guideOnlyAdj = buildAdjacency(guideById.values(), guideOnlyMainIds);
	const { canStart, canStep, isOpen } = connection;
	const connected = [...guideOnlyMainIds].filter(canStart).sort(numAsc);
	// The paths the player can take, else (R-08-path: listed with the reason) those that connect once their locked
	// passives are open, else the shortest ones on the tree.
	const pathMaps = [
		computeShortestPaths(
			connected.filter((id) => isOpen(id, () => [])),
			guideOnlyAdj,
			(from, to, path) => canStep(from, to) && isOpen(to, path),
		),
		computeShortestPaths(connected, guideOnlyAdj, canStep),
		computeShortestPaths(addStarts, guideOnlyAdj),
	];
	const pathTo = (target: number): number[] | undefined => {
		if (connection.isFree(target)) return [target];
		const paths = pathMaps.find((m) => m.has(target));
		return paths && reconstructPath(target, paths);
	};
	const withTarget: TreeUnit[] = [];
	const covered = new Set<number>();
	const counts = new Map<number, number>();

	for (const target of guideOnlyTargets) {
		const nodes = pathTo(target);
		if (!nodes) continue;
		for (const id of nodes) {
			covered.add(id);
			counts.set(id, (counts.get(id) ?? 0) + 1);
		}
		withTarget.push({
			kind: "tree",
			op: "add",
			target,
			name: guideById.get(target)?.name ?? "",
			nodes,
			shared: [],
			orphans: [],
		});
	}

	for (const unit of withTarget) {
		unit.shared = unit.nodes
			.slice(0, -1)
			.filter((id) => (counts.get(id) ?? 0) > 1)
			.sort(numAsc);
	}

	const leftoverSet = new Set(
		[...guideOnlyMainIds].filter((id) => !covered.has(id)),
	);
	const leftovers: TreeUnit[] = connectedComponents(
		leftoverSet,
		guideOnlyAdj,
	).map((nodes) => ({
		kind: "tree",
		op: "add",
		target: null,
		name: "",
		nodes,
		shared: [],
		orphans: [],
	}));

	const units = [...withTarget, ...leftovers].map((unit) => {
		const apart = connection.apart(unit.nodes, unit.target);
		return {
			...unit,
			...(apart ? { apart: apart.sets } : {}),
			...(apart?.locked ? { locked: apart.locked } : {}),
			...passiveLines(unit.nodes.map((id) => guideById.get(id))),
		};
	});
	const paths = units
		.filter((u) => u.target !== null && !u.apart)
		.sort((a, b) => a.nodes.length - b.nodes.length);
	return units.map((unit) => {
		const after =
			unit.apart && !unit.locked
				? pathAhead(unit.nodes, paths, connection)
				: undefined;
		return after === undefined ? unit : { ...unit, after };
	});
}

/** The first of `paths` that leads to `nodes` once taken; null when only several do, undefined when they don't either. */
function pathAhead(
	nodes: readonly number[],
	paths: readonly TreeUnit[],
	connection: TreeConnection,
): string | null | undefined {
	const leads = (taken: readonly TreeUnit[]): boolean =>
		!connection.apart([...taken.flatMap((p) => p.nodes), ...nodes]);
	if (!leads(paths)) return undefined;
	return paths.find((p) => leads([p]))?.name ?? null;
}

function buildRemoveUnits(
	guideById: Map<number, NodeFact>,
	userById: Map<number, NodeFact>,
	userMainIds: Set<number>,
	userClassStarts: number[],
): TreeUnit[] {
	const userMainAdj = buildAdjacency(userById.values(), userMainIds);
	const userOnlyMainIds = new Set<number>();
	const userOnlyTargets: number[] = [];
	const prunable = new Set<number>();
	for (const id of userMainIds) {
		if (guideById.has(id)) continue;
		userOnlyMainIds.add(id);
		const n = userById.get(id) as NodeFact;
		if (isTarget(n)) userOnlyTargets.push(id);
		else if (n.type !== "ClassStart") prunable.add(id);
	}
	userOnlyTargets.sort(numAsc);

	const baseReachable = reachableFrom(
		userClassStarts,
		userMainIds,
		userMainAdj,
	);
	const computeOrphans = (removed: number[]): number[] => {
		const removedSet = new Set(removed);
		const remaining = new Set(
			[...userMainIds].filter((id) => !removedSet.has(id)),
		);
		const after = reachableFrom(userClassStarts, remaining, userMainAdj);
		return [...baseReachable]
			.filter((id) => !removedSet.has(id) && !after.has(id))
			.sort(numAsc);
	};

	const d0 = prune(userMainIds, userMainAdj, prunable);
	const withTarget: TreeUnit[] = [];
	const covered = new Set<number>();

	for (const target of userOnlyTargets) {
		const withoutTarget = new Set(userMainIds);
		withoutTarget.delete(target);
		const dr = prune(withoutTarget, userMainAdj, prunable);
		const travel = [...dr].filter((id) => !d0.has(id)).sort(numAsc);
		const nodes = [target, ...travel];
		for (const id of nodes) covered.add(id);
		withTarget.push({
			kind: "tree",
			op: "remove",
			target,
			name: userById.get(target)?.name ?? "",
			nodes,
			shared: [],
			orphans: computeOrphans(nodes),
		});
	}

	const leftoverSet = new Set(
		[...userOnlyMainIds].filter((id) => !covered.has(id)),
	);
	const leftovers: TreeUnit[] = connectedComponents(
		leftoverSet,
		userMainAdj,
	).map((nodes) => ({
		kind: "tree",
		op: "remove",
		target: null,
		name: "",
		nodes,
		shared: [],
		orphans: computeOrphans(nodes),
	}));

	return [...withTarget, ...leftovers].map((unit) => ({
		...unit,
		...passiveLines(unit.nodes.map((id) => userById.get(id))),
	}));
}

function buildAscendancyUnits(
	own: Map<number, NodeFact>,
	other: Map<number, NodeFact>,
	op: "add" | "remove",
): AscendancyUnit[] {
	return [...own.values()]
		.filter(
			(n) =>
				n.ascendancy !== null &&
				n.type !== "AscendClassStart" &&
				!other.has(n.id),
		)
		.sort((a, b) => a.id - b.id)
		.map((n) => ({
			kind: "ascendancy",
			op,
			nodeId: n.id,
			name: n.name,
			...passiveLines([n]),
		}));
}

function buildAttributeUnits(
	guideById: Map<number, NodeFact>,
	userById: Map<number, NodeFact>,
): AttributeUnit[] {
	return [...userById.values()]
		.filter((u) => {
			const g = guideById.get(u.id);
			return g !== undefined && u.attribute !== g.attribute;
		})
		.sort((a, b) => a.id - b.id)
		.map((u) => ({
			kind: "attribute",
			nodeId: u.id,
			name: u.name,
			user: u.attribute,
			guide: (guideById.get(u.id) as NodeFact).attribute,
		}));
}

/** R-07-choice: no unit when either side saved no option (possible in `.build` guides). */
function buildPassiveChoiceUnits(
	guideById: Map<number, NodeFact>,
	userById: Map<number, NodeFact>,
): PassiveChoiceUnit[] {
	const units: PassiveChoiceUnit[] = [];
	for (const u of userById.values()) {
		const user = u.choice;
		const guide = guideById.get(u.id)?.choice;
		if (!user || !guide || user.effectId === guide.effectId) continue;
		units.push({
			kind: "passive-choice",
			nodeId: u.id,
			name: user.node,
			guide: { effectId: guide.effectId, name: guide.name },
			user: { effectId: user.effectId, name: user.name },
			...(u.questReward ? { questReward: true as const } : {}),
		});
	}
	return units.sort((a, b) => a.nodeId - b.nodeId);
}

/** R-09q: fixed quest nodes are allocated on both builds under the realistic profile: never a unit. */
const notFixedQuest = (n: NodeFact): boolean => n.questReward !== "fixed";

export function diffTree(
	guide: TreeFacts,
	user: TreeFacts,
	mapping: WeaponSetMapping = "identity",
): TreeDiffUnit[] {
	const guideById = new Map(
		guide.nodes.filter(notFixedQuest).map((n) => [n.id, n]),
	);
	const userById = new Map(
		user.nodes.filter(notFixedQuest).map((n) => [n.id, n]),
	);

	const userMainIds = new Set<number>();
	const userMainLinked = new Set<number>();
	const userClassStarts: number[] = [];
	for (const n of userById.values()) {
		if (!isMainTree(n)) continue;
		userMainIds.add(n.id);
		for (const l of n.linked) userMainLinked.add(l);
		if (n.type === "ClassStart") userClassStarts.push(n.id);
	}
	userClassStarts.sort(numAsc);

	return [
		...buildAddUnits(
			guideById,
			userById,
			userMainIds,
			userMainLinked,
			treeConnection(guide, user, mapping),
		),
		...buildRemoveUnits(guideById, userById, userMainIds, userClassStarts),
		...buildAscendancyUnits(guideById, userById, "add"),
		...buildAscendancyUnits(userById, guideById, "remove"),
		...buildAttributeUnits(guideById, userById),
		...buildPassiveChoiceUnits(guideById, userById),
	];
}
