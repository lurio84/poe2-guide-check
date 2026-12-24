/** The order of measured rows in every report: by impact, then by key. No Node modules here: the browser app bundles it. */
import type { Row } from "./types.ts";

export function byteCompare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

export function compareRowsByAbsImpact(
	a: Pick<Row, "key" | "dpsPercent" | "ehpPercent" | "ehpNotMeasured"> & {
		ehpNotMeasuredSet?: 1 | 2;
	},
	b: Pick<Row, "key" | "dpsPercent" | "ehpPercent" | "ehpNotMeasured"> & {
		ehpNotMeasuredSet?: 1 | 2;
	},
): number {
	const aEhp =
		a.ehpNotMeasured && a.ehpNotMeasuredSet === undefined
			? 0
			: Math.abs(a.ehpPercent);
	const bEhp =
		b.ehpNotMeasured && b.ehpNotMeasuredSet === undefined
			? 0
			: Math.abs(b.ehpPercent);
	const aImpact = Math.max(Math.abs(a.dpsPercent), aEhp);
	const bImpact = Math.max(Math.abs(b.dpsPercent), bEhp);
	return bImpact - aImpact || byteCompare(a.key, b.key);
}
