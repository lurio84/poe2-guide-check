import { expect, test } from "vitest";
import { withOneNumber } from "../../src/compare/one-number.ts";
import type { ClassifiedUnit, Row } from "../../src/compare/types.ts";

const row = (key: string, dpsPercent: number, ehpPercent: number): Row => ({
	key,
	category: "Item",
	name: key,
	dps: dpsPercent * 2, // the user has 200 DPS and 1000 EHP
	dpsPercent,
	ehp: ehpPercent * 10,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});
const amulet = (extra: object) =>
	({
		kind: "item",
		slot: "Amulet",
		user: null,
		guide: null,
		sameName: false,
		measuredBy: "loop",
		dpsPct: 7,
		ehpPct: 0,
		rowKeys: ["slot:Amulet"],
		...extra,
	}) as unknown as ClassifiedUnit;
const rows = [row("slot:Amulet", 4, -2), row("slot:Belt", 1, 5)];

test("[R-08-anoint] the row takes the number with the user's own anoint, in both forms, and the note", () => {
	const [changed, other] = withOneNumber(rows, [
		amulet({ note: "with your anoint Dominion" }),
	]);
	expect(changed).toMatchObject({
		dpsPercent: 7,
		ehpPercent: 0,
		ehp: 0,
		flags: ["with your anoint Dominion"],
	});
	expect(changed?.dps).toBeCloseTo(14, 9);
	expect(other).toEqual(rows[1]);
});

test("[R-08-anoint] a Kalandra ring set, which changes more than the row, leaves it alone", () => {
	expect(
		withOneNumber(rows, [
			amulet({ setKey: "slotset:Ring 1+Ring 2", note: "x" }),
		]),
	).toEqual(rows);
});
