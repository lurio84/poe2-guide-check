import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { field, remarks, render } from "../engine/_cards.ts";

// R-11-card and R-11-path (spec/R-11.md): a guide path is one change with its points, so its passives have no card
// of their own (F4: "Casting Cascade (4 nodes)" once printed -3.0 %, the last passive's number, for a path of +1.4 %).
// A path of one passive is that passive's row.

const row = (id: number, dpsPercent: number, name: string) => ({
	key: `node:${id}`,
	category: "Tree",
	name,
	dps: 1,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const report = (tree: Record<string, unknown>, rows: unknown[]) =>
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
		units: [
			{
				kind: "tree",
				op: "add",
				name: "Casting Cascade",
				target: 3,
				...tree,
			} as unknown as ClassifiedUnit,
		],
		rows,
		unmappedRows: [],
	}) as unknown as CompareReport;

describe("R-11-card: one passive", () => {
	const path = {
		nodes: [1, 2, 3],
		rowKeys: ["node:1", "node:2", "node:3"],
		measuredBy: "loop",
		dpsPct: 1.6,
		ehpPct: 0,
	};
	const rows = [
		row(1, 2.2, "Cast Speed"),
		row(2, 2.2, "Cast Speed"),
		row(3, -3, "Casting Cascade"),
	];
	const alone = {
		nodes: [3],
		rowKeys: ["node:3"],
		measuredBy: "compare",
	};

	test("[R-11] the card of a path has its points and the whole path's figure; its passives have no card and no row", () => {
		const out = render(report(path, rows));
		const card = out.titled("Path to Casting Cascade: 3 passive points");
		expect(field(card, "Guide")).toBe("Casting Cascade (3 nodes)");
		expect(field(card, "You")).toBe("(none)");
		expect(field(card, "On your build")).toBe("DPS +1.6 %, EHP +0.0 %");
		expect(remarks(card)).toEqual([
			"Verdict: adopt the guide's version (+1.6 % DPS)",
			"Cost: 3 passive points. If you have none free, you have to give up others, and what you lose with those is not counted here.",
		]);
		expect(out.full.rankedDifferences.map((e) => e.name)).toEqual([
			"Path to Casting Cascade: 3 passive points",
		]);
		expect(out.page).not.toContain("sum of its nodes");
	});

	test.each([
		["identity", "(weapon set 2)"],
		["swapped", "(guide's weapon set 2)"],
	])(
		"[R-11] a path of one weapon set says it once (%s)",
		(weaponSetMapping, set) => {
			const compare = {
				...report({ ...path, weaponSet: 2 }, rows),
				weaponSetMapping,
			} as CompareReport;
			const { titled, page } = render(compare);
			const card = titled(`Path to Casting Cascade ${set}: 3 passive points`);
			expect(field(card, "Guide")).toBe(`Casting Cascade ${set} (3 nodes)`);
			// the detail panel is filled from the page's data
			expect(page).toContain(
				`"detail":{"label":"Path to Casting Cascade ${set}: 3 passive points"`,
			);
			expect(page).not.toContain(`${set} ${set}`);
		},
	);

	test("[R-11] a path of one passive names that passive alone, also when a longer path goes through it", () => {
		const one = render(report(alone, rows)).card("node:3");
		expect(one.md[0]).toBe("Passives: Casting Cascade");
		expect(field(one, "Guide")).toBe("Casting Cascade");
		expect(remarks(one)).toEqual([
			"Verdict: yours is better, keep it",
			"Cost: 1 passive point. If you have none free, you have to give up others, and what you lose with those is not counted here.",
		]);
		const compare = report(alone, rows);
		compare.units.unshift({
			...compare.units[0],
			...path,
			name: "Behind It",
			target: 4,
			nodes: [3, 4],
			dpsPct: -1,
			weaponSet: 2,
		} as unknown as ClassifiedUnit);
		const card = render(compare).card("node:3");
		expect(card.md[0]).toBe("Passives: Casting Cascade");
		expect(field(card, "Guide")).toBe("Casting Cascade");
	});
});
