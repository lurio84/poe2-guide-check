/**
 * R-08-anoint: one number per change. For an item measured with the user's own anoint kept, Compare's row
 * mixes the item with the anoint; the row takes the loop's number and says so.
 */
import type { ClassifiedUnit, Row } from "./types.ts";

type Stat = "dps" | "ehp";

/** The user's total behind the rows' percentages, from the row that shows it best. */
function baseOf(rows: readonly Row[], stat: Stat): number {
	const percent = (r: Row) => Math.abs(r[`${stat}Percent`]);
	const best = rows.reduce<Row | undefined>(
		(a, r) => (percent(r) > (a ? percent(a) : 0) ? r : a),
		undefined,
	);
	return best ? (best[stat] / best[`${stat}Percent`]) * 100 : 0;
}

export function withOneNumber(
	rows: readonly Row[],
	units: readonly ClassifiedUnit[],
): Row[] {
	const adjusted = new Map<
		string,
		{ dps: number; ehp: number; note: string }
	>();
	for (const u of units) {
		if (u.kind !== "item" || u.measuredBy !== "loop") continue;
		if (u.setKey !== undefined || u.note === undefined) continue;
		const { note, dpsPct: dps, ehpPct: ehp } = u;
		for (const key of u.rowKeys ?? []) adjusted.set(key, { dps, ehp, note });
	}
	return rows.map((row) => {
		const unit = adjusted.get(row.key);
		if (!unit) return row;
		return {
			...row,
			dps: (unit.dps * baseOf(rows, "dps")) / 100,
			dpsPercent: unit.dps,
			ehp: (unit.ehp * baseOf(rows, "ehp")) / 100,
			ehpPercent: unit.ehp,
			zero: unit.dps === 0 && unit.ehp === 0,
			flags: [...(row.flags ?? []), unit.note],
		};
	});
}
