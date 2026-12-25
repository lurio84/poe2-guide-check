import { describe, expect, test } from "vitest";
import { rowReading } from "../../src/compare/card-checks.ts";
import type { Row } from "../../src/compare/types.ts";

// R-10d, R-11i (spec/R-08-recover.md item 9): which row of the second measurement is a card's.

const row = (key: string, name: string) =>
	({ key, name, category: "Item" }) as unknown as Row;
const read = (name: string, impactPercent: number, over = {}) => ({
	category: "Item",
	name,
	impact: 1,
	impactPercent,
	...over,
});

describe("[R-11i] the row of a card in the second measurement", () => {
	const jewel = row("jewel:28544", "Voices, Sapphire, Socket");

	test("[R-11i] a jewel whose socket PoB2 numbered in between is the same row", () => {
		expect(
			rowReading(
				jewel,
				[read("Voices, Sapphire, Socket #1", -3)],
				"CombinedDPS",
			)?.impactPercent,
		).toBe(-3);
		expect(
			rowReading(
				row("jewel:1", "Voices, Sapphire, Socket #2 (best socket)"),
				[read("Voices, Sapphire, Socket (best socket)", 4)],
				"CombinedDPS",
			)?.impactPercent,
		).toBe(4);
	});

	test("[R-11i] two jewels of one name: the exact row, or none", () => {
		const both = [
			read("Voices, Sapphire, Socket #1", 1),
			read("Voices, Sapphire, Socket #2", 2),
		];
		expect(
			rowReading(
				row("jewel:1", "Voices, Sapphire, Socket #2"),
				both,
				"TotalEHP",
			)?.impactPercent,
		).toBe(2);
		for (const stat of ["CombinedDPS", "CullingDPS"])
			expect(rowReading(jewel, both, stat)).toBeUndefined();
	});

	test("[R-10d] [R-11i] a row that is not there: 0 only for the Culling Strike part", () => {
		for (const card of [jewel, row("slot:Gloves", "Gloves")]) {
			for (const stat of ["CombinedDPS", "TotalEHP", "UnreservedDPS"])
				expect(rowReading(card, [], stat)).toBeUndefined();
			for (const stat of ["CullingDPS", "FullCullingDPS"])
				expect(rowReading(card, [], stat)).toEqual({
					impact: 0,
					impactPercent: 0,
				});
		}
	});
});
