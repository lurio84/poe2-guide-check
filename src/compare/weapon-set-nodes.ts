/** R-17q / R-33f: guide passives of one weapon set, measured in that set (or not at all) and named by it. */
import type { DiffUnit } from "../diff/index.ts";
import type { TreeFacts } from "../diff/types.ts";
import {
	userSetOf,
	type WeaponSet,
	type WeaponSetMapping,
} from "../diff/weaponsets.ts";
import type { Row } from "./types.ts";

export type WeaponSetNodes = {
	/** Guide main-tree passives of one weapon set, by node id: the set in the guide's numbering. */
	guideSets: ReadonlyMap<number, WeaponSet>;
	/**
	 * For the bridge's `comparePower`, by node id: the `allocMode` to measure the passive with (the
	 * user's set the guide's set maps to), or `false` when it is not measured (R-33f).
	 */
	nodeSets: Readonly<Record<string, WeaponSet | false>>;
};

/** Every guide passive of one weapon set. Set 3 is measured only when both main skills are in it (R-33f). */
export function weaponSetNodes(
	guide: TreeFacts,
	mapping: WeaponSetMapping,
	mainSkillInSet3: boolean,
): WeaponSetNodes {
	const guideSets = new Map<number, WeaponSet>();
	const nodeSets: Record<string, WeaponSet | false> = {};
	for (const n of guide.nodes) {
		const set = n.allocMode;
		if (n.ascendancy !== null || (set !== 1 && set !== 2 && set !== 3))
			continue;
		const userSet = userSetOf(set, mapping);
		guideSets.set(n.id, set);
		nodeSets[String(n.id)] =
			!mainSkillInSet3 && (set === 3 || userSet === 3) ? false : userSet;
	}
	return { guideSets, nodeSets };
}

/** Gives a guide-only tree unit the one weapon set its set-bound nodes share; none when they differ. */
export function withUnitSets(
	units: readonly DiffUnit[],
	{ guideSets }: WeaponSetNodes,
): DiffUnit[] {
	return units.map((u) => {
		if (u.kind !== "tree" || u.op !== "add") return u;
		const sets = new Set<WeaponSet>();
		for (const id of u.nodes) {
			const set = guideSets.get(id);
			if (set !== undefined) sets.add(set);
		}
		const [weaponSet] = sets;
		return weaponSet !== undefined && sets.size === 1 ? { ...u, weaponSet } : u;
	});
}

/** Gives the `node:` row of a guide passive of one weapon set that set. */
export function withRowSets(
	rows: readonly Row[],
	{ guideSets }: WeaponSetNodes,
): Row[] {
	return rows.map((r) => {
		const id = /^node:(\d+)$/.exec(r.key)?.[1];
		const weaponSet = id === undefined ? undefined : guideSets.get(Number(id));
		return weaponSet === undefined ? r : { ...r, weaponSet };
	});
}
