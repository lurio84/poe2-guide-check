import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { remarks, render } from "../engine/_cards.ts";

// R-11-granted (spec/R-11.md): a ranked skill the guide gets from an item says which item.

const staff = (grants: string) =>
	({
		kind: "item",
		slot: "Weapon 1 Swap",
		guide: {
			name: "Sol Mast",
			rarity: "RARE",
			text: `Rarity: RARE\nSol Mast\nPermafrost Staff\nImplicits: 1\n{enchant}Grants Skill: ${grants}`,
		},
		user: null,
		measuredBy: "none",
		reason: "other",
	}) as unknown as ClassifiedUnit;

const report = (units: ClassifiedUnit[]) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
			user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units,
		rows: [
			{
				key: "group:2",
				category: "Skill gem",
				name: "Sigil of Power + Magnified Area II",
				dps: 1,
				dpsPercent: 15.3,
				ehp: 0,
				ehpPercent: 0,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
			},
		],
		unmappedRows: ["group:2"],
	}) as unknown as CompareReport;

const mcpRow = (compare: CompareReport) =>
	JSON.parse(summarize(compare, "report.json")).rows[0];

describe("R-11-granted: a skill from the guide's item", () => {
	test("[R-11] [R-12] the card, the ranked row and the MCP row name the item that grants it", () => {
		const compare = report([staff("Level 17 Sigil of Power")]);
		const out = render(compare);
		const card = out.card("group:2");
		const line =
			"Granted by: the guide's Sol Mast (Weapon 1 Swap); Sigil of Power is not a gem to socket";
		expect(remarks(card)).toContain(line);
		expect(card.html).toContain(line);
		expect(out.md).toContain(
			"| +15.3 % | +0.0 % | granted by the guide's Sol Mast (Weapon 1 Swap) |",
		);
		expect(card.entry.flags).toEqual([]);
		expect(card.entry.verdict).toBe("adopt");
		expect(mcpRow(compare).grantedBy).toBe("Sol Mast (Weapon 1 Swap)");
	});

	test("[R-11] [R-12] no note when no guide item grants it or a unit already describes the row", () => {
		const socketed = {
			kind: "skill-group",
			op: "add",
			key: "SigilOfPowerPlayer",
			name: "Sigil of Power",
			occurrence: 1,
			guide: null,
			user: null,
			measuredBy: "compare",
			rowKeys: ["group:2"],
		} as unknown as ClassifiedUnit;
		for (const units of [
			[],
			[staff("Level 17 Consecrate")],
			[staff("Level 17 Sigil of Power"), socketed],
		]) {
			const compare = report(units);
			expect(render(compare).md).not.toMatch(/granted by the/i);
			expect(mcpRow(compare)).not.toHaveProperty("grantedBy");
		}
	});
});
