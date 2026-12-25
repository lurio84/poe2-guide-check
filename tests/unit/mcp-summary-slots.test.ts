import { describe, expect, test } from "vitest";
import {
	type SummarizableReport,
	type SummarizableUnit,
	summarize,
} from "../../src/mcp/summary.ts";

// R-12-slots (spec/R-12.md): what is not measured takes little room, so that more item slots fit.

const skill = {
	group: 1,
	gem: "Spark",
	CombinedDPS: 1,
	FullDPS: 0,
	TotalDPS: 1,
};
const passive = (over: Partial<SummarizableUnit>): SummarizableUnit => ({
	kind: "tree",
	op: "add",
	target: null,
	measuredBy: "none",
	reason: "other",
	note: "not evaluated",
	...over,
});
const summaryOf = (
	units: SummarizableUnit[],
	options: Parameters<typeof summarize>[2] = {},
	rows: SummarizableReport["rows"] = [],
) => {
	const report: SummarizableReport = {
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill, user: skill },
		dpsComparable: true,
		config: [],
		units,
		rows,
		unmappedRows: [],
	};
	return JSON.parse(summarize(report, "/tmp/r.json", options)) as {
		rows: { key: string }[];
		zeroRows?: string[];
		units: { id: string; measuredBy?: string }[];
		unnamedPassives?: object[];
		loopRows?: { units: string[] }[];
	};
};

describe("[R-12-slots] passives without a name that nobody measured", () => {
	test("[R-12] they are one count per side and note, and a passive on two paths counts once", () => {
		const out = summaryOf([
			passive({ nodes: [1, 2, 3] }),
			passive({ nodes: [3, 4] }),
			passive({ nodes: [5], note: "only in the third weapon set" }),
			passive({ op: "remove", nodes: [6, 7], note: "removal" }),
		]);
		expect(out.units).toEqual([]);
		expect(out.unnamedPassives).toEqual([
			{ op: "add", passives: 4, note: "not evaluated" },
			{ op: "add", passives: 1, note: "only in the third weapon set" },
			{ op: "remove", passives: 2, note: "removal" },
		]);
	});

	test("[R-12] one with a name, a target, a number or another kind stays in the list", () => {
		const out = summaryOf([
			passive({ name: "Iron Will", target: 7, nodes: [7] }),
			passive({ target: 9, nodes: [9] }),
			passive({ measuredBy: "loop", dpsPct: 1, ehpPct: 0, nodes: [8] }),
			passive({ kind: "ascendancy", nodes: [10] }),
		]);
		expect(out.units).toHaveLength(4);
		expect(out).not.toHaveProperty("unnamedPassives");
	});

	test("[R-12] a headline still finds its unit when counted passives come before it", () => {
		const out = summaryOf(
			[
				passive({ nodes: [1] }),
				passive({ nodes: [2] }),
				{ kind: "gem-level", name: "Spark", measuredBy: "loop", dpsPct: 5 },
			],
			{
				headlines: { top: ["loop:spark"], keepYours: [], configChecks: [] },
				ranked: [
					{
						source: "loop",
						key: "loop:spark",
						name: "Spark",
						dpsPercent: 5,
						ehpPercent: 0,
						flags: [],
						unitIndexes: [2],
					},
				],
			},
		);
		expect(out.loopRows?.[0]?.units).toEqual(["gem-level:Spark"]);
		expect(out.units.map((u) => u.id)).toEqual(["gem-level:Spark"]);
	});
});

test("[R-12-slots] measuredBy says who measured a unit and is absent when nobody did", () => {
	const { units } = summaryOf([
		{ kind: "item", slot: "Belt", measuredBy: "none", reason: "swap-slot" },
		{ kind: "gem-level", name: "Spark", measuredBy: "loop", dpsPct: 5 },
		{ kind: "item", slot: "Boots", measuredBy: "compare", rowKeys: ["x"] },
	]);
	expect(units.map((u) => u.measuredBy)).toEqual([
		undefined,
		"loop",
		"compare",
	]);
	expect(units[0]).toMatchObject({ id: "item:Belt", reason: "swap-slot" });
});

test("[R-12-slots] a passive the player cannot take has no figure, unless a path they can take goes through it", () => {
	const row = (id: number, dpsPercent: number) => ({
		key: `node:${id}`,
		category: "Tree",
		name: `Node ${id}`,
		dps: 1,
		dpsPercent,
		ehp: 0,
		ehpPercent: 0,
		perPoint: null,
		ehpPerPoint: null,
		zero: dpsPercent === 0,
	});
	const out = summaryOf(
		[
			passive({ nodes: [1, 2], target: 2, name: "Near", measuredBy: "loop" }),
			passive({
				nodes: [2, 3, 4],
				target: 4,
				name: "Far",
				note: "it does not connect to your tree",
				apart: [],
			}),
		],
		{},
		[row(1, 5), row(2, 4), row(3, 11.4), row(4, 0)],
	);
	expect(out.rows.map((r) => r.key)).toEqual(["node:1", "node:2"]);
	expect(out.zeroRows ?? []).toEqual([]);
	expect(JSON.stringify(out.units)).toContain(
		"it does not connect to your tree",
	);
});
