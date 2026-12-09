import type { NodeFact } from "./types.ts";

/** Farthest hop count searched for a notable near an unnamed passive. */
export const NEAREST_NOTABLE_MAX_HOPS = 8;

/**
 * Plain label for a passive node whose tree data has no name: "small passive near <nearest notable>"
 * (graph distance over the tree's node links; a tie takes the lowest node id), or
 * "small passive (node <id>)" when no notable is reachable within `NEAREST_NOTABLE_MAX_HOPS`.
 * Returns a function: `labelFor(id)` is the node's own name when it has one, else the label above.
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
	return (id, ownName) => {
		const own = (ownName ?? byId.get(id)?.name ?? "").trim();
		if (own) return own;
		const seen = new Set<number>([id]);
		let layer = [id];
		for (let hop = 1; hop <= NEAREST_NOTABLE_MAX_HOPS; hop++) {
			const next = new Set<number>();
			for (const cur of layer) {
				for (const nb of adj.get(cur) ?? []) {
					if (!seen.has(nb)) next.add(nb);
				}
			}
			layer = [...next].sort((a, b) => a - b);
			for (const nb of layer) seen.add(nb);
			const hit = layer.find((nb) => notableName(nb) !== "");
			if (hit !== undefined) return `small passive near ${notableName(hit)}`;
			if (layer.length === 0) break;
		}
		return `small passive (node ${id})`;
	};
}
