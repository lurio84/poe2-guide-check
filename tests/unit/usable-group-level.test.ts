import { describe, expect, test } from "vitest";
import { groupsAtLevels } from "../../src/compare/rows.ts";
import type { Row } from "../../src/compare/types.ts";
import { markUsable, type UsableInput } from "../../src/compare/usable.ts";
import type { EngineHost } from "../../src/engine/host.ts";
import { usableRemarks } from "../../src/report/usable-cards.ts";

// R-08-usable item 5 for whole groups: a guide group whose main gem is above the player's level.

const row = (key: string, name: string): Row => ({
	key,
	category: "Skill gem",
	name,
	dps: 2,
	dpsPercent: 24.3,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});
const needs = [
	{ what: "level", piece: "Berserk", own: true, need: 78, have: 31 },
];

/** `markUsable` for one group whose main gem works at level 9, where it gives `dpsPct`. */
async function marked(dpsPct: number) {
	const asked: unknown[] = [];
	const { rows } = await markUsable({
		engine: {
			call: async () => ({
				changes: [
					{ id: "group:3", needs, usable: { level: 9, corruptLevel: 0 } },
				],
			}),
		},
		run: async (
			asks: unknown,
			call: (a: unknown) => Promise<{ units: object[] }>,
		) => (await call(asks)).units,
		rows: [row("group:3", "Berserk + Vitality I")],
		units: [],
		unitRequests: [],
		loopRequests: [],
		groupPartners: new Map(),
		groups: async (levels: unknown) => {
			asked.push(levels);
			return new Map([["group:3", { dpsPct, ehpPct: 0 }]]);
		},
	} as unknown as UsableInput);
	return { row: rows[0] as Row, asked };
}

describe("a skill group above the player's level (R-08-usable)", () => {
	test("[R-08-usable] the group is measured at its level, and the card says it as a gem level does", async () => {
		const { row: r, asked } = await marked(20.4);
		expect(asked).toEqual([[{ guideGroup: 3, level: 9, corruptLevel: 0 }]]);
		expect(r.usableNow).toEqual({ level: 9, dpsPct: 20.4, ehpPct: 0 });
		expect(
			usableRemarks({ ...r, verdict: "adopt" }, (d, e) => `DPS ${d}, EHP ${e}`),
		).toEqual([
			"Not usable yet: needs level 78, you are 31",
			"Usable now: level 9, DPS 20.4, EHP 0",
		]);
	});

	test("[R-08-usable] a level that gives nothing is left out", async () => {
		expect((await marked(0)).row.usableNow).toBeUndefined();
	});

	test("[R-08-usable] Compare is asked again for those rows only, and two of one name are not told apart", async () => {
		const calls: Record<string, unknown>[] = [];
		const engine = {
			call: async (_: string, params: Record<string, unknown>) => {
				calls.push(params);
				return {
					results:
						params.stat === "TotalEHP"
							? {}
							: [
									{
										category: "Skill gem",
										name: "Berserk",
										impact: 1,
										impactPercent: 20.4,
									},
									{
										category: "Skill gem",
										name: "Twin",
										impact: 1,
										impactPercent: 5,
									},
								],
				};
			},
		} as unknown as EngineHost;
		const levels = [3, 4, 5].map((guideGroup) => ({
			guideGroup,
			level: 9,
			corruptLevel: 0,
		}));
		const read = await groupsAtLevels(
			engine,
			"<guide/>",
			"CombinedDPS",
			[
				row("group:2", "Spark"),
				row("group:3", "Berserk"),
				row("group:4", "Twin"),
				row("group:5", "Twin"),
			],
			levels,
		);
		expect([...read]).toEqual([["group:3", { dpsPct: 20.4, ehpPct: 0 }]]);
		expect(calls.map((c) => [c.stat, c.only, c.groupLevels])).toEqual([
			["CombinedDPS", ["group:3", "group:4", "group:5"], levels],
			["TotalEHP", ["group:3", "group:4", "group:5"], levels],
		]);
	});
});
