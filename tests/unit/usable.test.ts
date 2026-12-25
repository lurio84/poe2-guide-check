import { describe, expect, test } from "vitest";
import type { Need } from "../../src/compare/types.ts";
import { needsText } from "../../src/compare/usable.ts";
import { type SummarizableReport, summarize } from "../../src/mcp/summary.ts";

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

	test("[R-08-usable] the worst weapon set speaks, by its number; on a tie the calculated one", () => {
		const other = need("Int", "Focus", 99, 82, { weaponSet: 2 });
		expect(needsText([other])).toBe(
			"you would be 17 Int short in weapon set 2 (Focus needs 99)",
		);
		expect(needsText([need("Int", "Helmet", 90, 85), other])).toBe(
			"you would be 17 Int short in weapon set 2 (Focus needs 99)",
		);
		expect(needsText([other, need("Int", "Helmet", 90, 73)])).toBe(
			"you would be 17 Int short (Helmet needs 90)",
		);
	});

	test("[R-08-usable] Spirit: all that would be reserved, the total and the difference, after the attributes", () => {
		expect(needsText([need("Spirit", "Spirit", 130, 110)])).toBe(
			"you would reserve 130 Spirit but have 110 (20 over)",
		);
		expect(
			needsText([
				need("Spirit", "Spirit", 130, 110, { weaponSet: 2 }),
				need("Str", "Entangle", 57, 51),
			]),
		).toBe(
			"you would be 6 Str short (Entangle needs 57); you would reserve 130 Spirit but have 110 in weapon set 2 (20 over)",
		);
	});

	test("[R-08-usable] support gems, taken together, are plural", () => {
		expect(needsText([need("Str", "support gems", 60, 56)])).toBe(
			"you would be 4 Str short (support gems need 60)",
		);
	});
});

test("[R-08-usable] the MCP summary carries what is missing and the level usable now", () => {
	const side = { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 };
	const report = {
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: side, user: side },
		dpsComparable: true,
		config: [],
		rows: [],
		unmappedRows: [],
		units: [
			{
				kind: "gem-level",
				name: "Thrashing Vines",
				measuredBy: "loop",
				dpsPct: 91.14,
				ehpPct: 0,
				flags: ["needs level 84, you are 64"],
				usableNow: { level: 15, dpsPct: 14.1412, ehpPct: 0 },
			},
		],
	} as unknown as SummarizableReport;
	const { units } = JSON.parse(summarize(report, "report.json")) as {
		units: object[];
	};
	expect(units[0]).toMatchObject({
		flags: ["needs level 84, you are 64"],
		usableNow: { level: 15, dpsPct: 14.1, ehpPct: 0 },
	});
});
