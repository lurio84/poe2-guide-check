import type { ClassifiedUnit } from "../compare/types.ts";
import { withWeaponSet } from "../diff/node-labels.ts";
import type { WeaponSetMapping } from "../diff/weaponsets.ts";

type TreeUnit = Extract<ClassifiedUnit, { kind: "tree" }>;
export type NodeNames = Readonly<Record<string, string>> | undefined;

/**
 * Reader-facing label of a tree unit: its target's display name (small passives carry "(near X)"),
 * else the unit's own name, else the display names of its nodes, else "node <id>"; then its weapon set.
 */
export function treeUnitLabel(
	u: TreeUnit,
	nodeNames: NodeNames,
	mapping?: WeaponSetMapping,
): string {
	return withWeaponSet(treeUnitName(u, nodeNames), u.weaponSet, mapping);
}

function treeUnitName(u: TreeUnit, nodeNames: NodeNames): string {
	if (u.target !== null) {
		const named = nodeNames?.[String(u.target)]?.trim();
		if (named) return named;
	}
	if (u.name.trim() !== "") return u.name;
	const seen = new Set<string>();
	for (const id of u.nodes) {
		seen.add(nodeNames?.[String(id)]?.trim() || `node ${id}`);
	}
	return [...seen].join(", ");
}

const SOCKET = "Jewel Socket";

/**
 * R-11-tree: `tree.nodeNames` with each jewel socket named after the jewel that differs in it, "Jewel Socket
 * (holds Voices)": PoB2 gives every socket the same name, so a list of them told nobody which was which.
 */
export function socketNodeNames(compare: {
	units: readonly ClassifiedUnit[];
	tree?: { nodeNames?: NodeNames };
}): NodeNames {
	const nodeNames = compare.tree?.nodeNames;
	if (!nodeNames) return undefined;
	const named: Record<string, string> = { ...nodeNames };
	const put = (id: number, jewel: { name: string } | null) => {
		if (jewel?.name && named[id]?.trim() === SOCKET)
			named[id] = `${SOCKET} (holds ${jewel.name})`;
	};
	for (const u of compare.units) {
		if (u.kind !== "jewel") continue;
		put(u.guideNodeId ?? u.nodeId, u.guide);
		put(u.nodeId, u.user);
	}
	return named;
}

/** Row keys as a reader sees them: `node:<id>` becomes the node's display name. */
export function displayRowKey(key: string, nodeNames: NodeNames): string {
	const m = /^node:(\d+)$/.exec(key);
	return (m?.[1] !== undefined && nodeNames?.[m[1]]?.trim()) || key;
}

/** A weapon-set allocation mode in words (0 = the main tree). */
export function allocModeLabel(mode: number): string {
	return mode === 1
		? "weapon set 1"
		: mode === 2
			? "weapon set 2"
			: mode === 3
				? "weapon set 3"
				: "main tree";
}

/** Reader-facing label of a weapon-set node row: display name (small passives carry "(near X)"), else the unit's name. */
export function weaponSetNodeLabel(
	u: { nodeId: number; name: string },
	nodeNames: NodeNames,
): string {
	return nodeNames?.[String(u.nodeId)]?.trim() || u.name || `node ${u.nodeId}`;
}
