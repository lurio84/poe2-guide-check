import { describe, expect, test } from "vitest";
import type { Need } from "../../src/compare/types.ts";
import { needsText } from "../../src/compare/usable.ts";

const need = (
	what: Need["what"],
	piece: string,
	needed: number,
	have: number,
	extra: Partial<Need> = {},
): Need => ({ what, piece, need: needed, have, ...extra });

describe("what is missing, in one sentence (R-08-usable)", () => {
	test("[R-08-usable] level and attributes, in this order", () => {
		expect(needsText(undefined)).toBeUndefined();
		expect(needsText([])).toBeUndefined();
		expect(
			needsText([
				need("Int", "Vile Robe", 121, 112, { own: true }),
				need("level", "Vile Robe", 65, 64, { own: true }),
				need("Str", "Entangle", 57, 51),
			]),
		).toBe(
			"needs level 65, you are 64; you would be 6 Str short (Entangle needs 57); you would be 9 Int short (Vile Robe needs 121)",
		);
	});

	test("[R-08-usable] the worst one per attribute; two pieces above the level name the higher", () => {
		expect(
			needsText([
				need("level", "Gem A", 66, 64),
				need("level", "Gem B", 84, 64),
				need("Dex", "Gem A", 41, 30),
				need("Dex", "Gem B", 43, 30),
			]),
		).toBe(
			"needs level 84, you are 64 (Gem B); you would be 13 Dex short (Gem B needs 43)",
		);
	});

	test("[R-08-usable] the calculated weapon set speaks before another one", () => {
		const other = need("Int", "Focus", 99, 82, { weaponSet: 2 });
		expect(needsText([other])).toBe(
			"you would be 17 Int short in weapon set 2 (Focus needs 99)",
		);
		expect(needsText([other, need("Int", "Helmet", 90, 85)])).toBe(
			"you would be 5 Int short (Helmet needs 90)",
		);
	});
});
