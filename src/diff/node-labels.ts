import type { NodeFact } from "./types.ts";
import type { WeaponSetMapping } from "./weaponsets.ts";

/** Farthest hop count searched for a notable near an unnamed passive. */
export const NEAREST_NOTABLE_MAX_HOPS = 8;

/**
 * R-17q: a passive's or path's name with its one weapon set (guide numbering), when it has one. Under any
 * mapping but `identity` the number is not the player's own, so the name says it is the guide's.
 */
export function withWeaponSet(
	name: string,
	weaponSet: 1 | 2 | 3 | undefined,
	mapping: WeaponSetMapping = "identity",
): string {
	if (weaponSet === undefined) return name;
	const whose = mapping === "identity" ? "" : "guide's ";
	return `${name} (${whose}weapon set ${weaponSet})`;
}

/**
 * Plain label for a small passive ("Normal" node of the main tree): its own name plus where it is,
 * "<name> (near <nearest notable>)"; when the tree data has no name, "small passive near <nearest notable>"
 * (graph distance over the tree's node links; a tie takes the lowest node id), or
 * "small passive (node <id>)" when no notable is reachable within `NEAREST_NOTABLE_MAX_HOPS`.
 * Notables, keystones, sockets and ascendancy nodes keep their own name.
 */
export function makeNodeLabeler(
	...builds: readonly (readonly NodeFact[])[]
): (id: number, ownName?: string) => string {
	const byId = new Map<number, NodeFact>();
	const adj = new Map<number, Set<number>>();
	const link = (a: number, b: number) => {
		const set = adj.get(a) ?? new Set<number>();
		set.add(b);
		adj.set(a, set);
	};
	for (const nodes of builds) {
		for (const n of nodes) {
			const known = byId.get(n.id);
			if (!known || (known.name.trim() === "" && n.name.trim() !== "")) {
				byId.set(n.id, n);
			}
			for (const other of n.linked) {
				if (other === n.id) continue;
				link(n.id, other);
				link(other, n.id);
			}
		}
	}
	const notableName = (id: number): string => {
		const n = byId.get(id);
		if (!n || n.ascendancy !== null) return "";
		if (n.type !== "Notable" && n.type !== "Keystone") return "";
		return n.name.trim();
	};
	const nextLayer = (layer: readonly number[], seen: Set<number>): number[] => {
		const next = new Set<number>();
		for (const cur of layer) {
			for (const nb of adj.get(cur) ?? []) {
				if (!seen.has(nb)) next.add(nb);
			}
		}
		const sorted = [...next].sort((a, b) => a - b);
		for (const nb of sorted) seen.add(nb);
		return sorted;
	};
	const nearestNotable = (id: number): string | null => {
		const seen = new Set<number>([id]);
		let layer = [id];
		for (
			let hop = 1;
			hop <= NEAREST_NOTABLE_MAX_HOPS && layer.length > 0;
			hop++
		) {
			layer = nextLayer(layer, seen);
			const hit = layer.find((nb) => notableName(nb) !== "");
			if (hit !== undefined) return notableName(hit);
		}
		return null;
	};
	const isSmallPassive = (id: number): boolean => {
		const n = byId.get(id);
		return n?.type === "Normal" && n.ascendancy === null;
	};
	return (id, ownName) => {
		const own = (ownName ?? byId.get(id)?.name ?? "").trim();
		const near = own === "" || isSmallPassive(id) ? nearestNotable(id) : null;
		if (own === "") {
			return near === null
				? `small passive (node ${id})`
				: `small passive near ${near}`;
		}
		// Many small passives share generic names ("Evasion"): say where this one is.
		return near === null ? own : `${own} (near ${near})`;
	};
}
