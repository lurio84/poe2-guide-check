/**
 * R-11-granted (spec/R-11.md): the guide's item that grants the skill of a `group:` row. Compare ranks such a
 * group like any other, but the player gets it by wearing the item, not by socketing a gem.
 */

type GrantInput = {
	units: readonly {
		kind: string;
		slot?: string;
		guide?: unknown;
		rowKeys?: string[];
	}[];
	groupRowPairs?: Readonly<Record<string, unknown>>;
};

const GRANTS = /^(?:\{[^}]*\})*Grants Skill: (?:Level \d+ )?(.+)$/;

/** "Sol Mast (Weapon 1 Swap)", or undefined when a unit or a paired group already says what the row changes. */
export function grantingItem(
	row: { key: string; name: string },
	compare: GrantInput,
): string | undefined {
	if (!row.key.startsWith("group:") || compare.groupRowPairs?.[row.key])
		return undefined;
	if (compare.units.some((u) => u.rowKeys?.includes(row.key))) return undefined;
	// Compare names a group by its gems; the granted skill is always the first (skills-types.ts, `source`).
	const skill = row.name.split(" + ")[0]?.trim();
	for (const u of compare.units) {
		if (u.kind !== "item" || !u.slot) continue;
		const item = u.guide as { name?: string; text?: string } | null | undefined;
		const grants = (item?.text ?? "")
			.split("\n")
			.map((l) => GRANTS.exec(l.trim())?.[1]);
		if (item?.name && skill && grants.includes(skill))
			return `${item.name} (${u.slot})`;
	}
	return undefined;
}
