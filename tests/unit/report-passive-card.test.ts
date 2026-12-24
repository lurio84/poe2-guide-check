import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { field, remarks, render } from "../engine/_cards.ts";

// R-11-card (spec/R-11.md "One card, one change"): a `node:` row measures one passive, so its card names that
// passive and gives the path's own figures apart (F4: "Casting Cascade (4 nodes)" printed -3.0 %, the node's
// number, while the path is +1.4 %).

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
				measuredBy: "compare",
				...tree,
			} as unknown as ClassifiedUnit,
		],
		rows,
		unmappedRows: [],
	}) as unknown as CompareReport;

describe("R-11-card: one passive", () => {
	const path = { nodes: [1, 2, 3], rowKeys: ["node:1", "node:2", "node:3"] };
	const rows = [
		row(1, 2.2, "Cast Speed"),
		row(2, 2.2, "Cast Speed"),
		row(3, -3, "Casting Cascade"),
	];

	test("[R-11] the card names only the passive its number measures, and the path's figures on their own line", () => {
		const card = render(report(path, rows)).card("node:3");
		expect(card.md[0]).toBe("Passives: Casting Cascade");
		expect(field(card, "Guide")).toBe("Casting Cascade");
		expect(field(card, "You")).toBe("(none)");
		expect(field(card, "On your build")).toBe("DPS -3.0 %, EHP +0.0 %");
		const line =
			"Whole path to Casting Cascade (3 nodes): DPS +1.4 %, EHP +0.0 % (sum of its nodes)";
		expect(remarks(card)).toEqual(["Verdict: yours is better, keep it", line]);
		expect(card.html).toContain(line);
	});

	// Row names come from `nameNodeRow` with the weapon set in them, the guide's own number under a swapped mapping.
	test.each([
		["identity", "(weapon set 2)"],
		["swapped", "(guide's weapon set 2)"],
	])(
		"[R-11] a passive on the way names itself too, with its weapon set once (%s)",
		(weaponSetMapping, set) => {
			const compare = {
				...report(
					{ ...path, weaponSet: 2 },
					[rows[0], row(2, 2.2, "Mana"), rows[2]].map((r) => ({
						...r,
						name: `${r?.name} ${set}`,
					})),
				),
				weaponSetMapping,
			} as CompareReport;
			const { card: cardOf, page } = render(compare);
			const card = cardOf("node:1");
			expect(card.md[0]).toBe(`Passives: Cast Speed ${set}`);
			expect(field(card, "Guide")).toBe(`Cast Speed ${set}`);
			expect(field(card, "You")).toBe("(none)");
			expect(remarks(card)[1]).toBe(
				`Whole path to Casting Cascade ${set} (3 nodes): DPS +1.4 %, EHP +0.0 % (sum of its nodes)`,
			);
			expect(card.html).toContain(`Guide: Cast Speed ${set} You: (none)`);
			// the detail panel is filled from the page's data
			expect(page).toContain(
				`"detail":{"label":"Passives: Cast Speed ${set}","guide":["Cast Speed ${set}"],"user":[]`,
			);
			expect(page).not.toContain(`${set} ${set}`);
		},
	);

	test("[R-11] a main-tree passive on the way to a weapon-set path too is named once, without that set", () => {
		// F7: node 11736 is on the way to Power Conduction (weapon set 2) and to Pure Power (main tree).
		const compare = report(path, rows);
		const [unit] = compare.units;
		compare.units.unshift({ ...unit, weaponSet: 2 } as ClassifiedUnit);
		expect(field(render(compare).card("node:3"), "Guide")).toBe(
			"Casting Cascade",
		);
	});

	test("[R-11] a path of one passive has no path line", () => {
		const card = render(
			report({ nodes: [3], rowKeys: ["node:3"] }, [rows[2]]),
		).card("node:3");
		expect(remarks(card)).toEqual(["Verdict: yours is better, keep it"]);
	});
});
