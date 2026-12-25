import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { remarks, render } from "../engine/_cards.ts";

// R-11-path (spec/R-11.md): what two paths share, and a path the player cannot take as it is.

const path = (
	name: string,
	nodes: number[],
	dpsPct: number,
	over: object = {},
) => ({
	kind: "tree",
	op: "add",
	name,
	target: name ? (nodes.at(-1) as number) : null,
	nodes,
	shared: [],
	orphans: [],
	measuredBy: "loop",
	dpsPct,
	ehpPct: 0,
	rowKeys: nodes.map((n) => `node:${n}`),
	...over,
});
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
const report = (units: object[], rows: object[] = []) => {
	const side = {
		level: 90,
		passivePoints: 3,
		ascendancyPoints: 0,
		weaponSet1Points: 0,
		weaponSet2Points: 0,
	};
	return {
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
		units: units as ClassifiedUnit[],
		rows,
		unmappedRows: [],
		tree: {
			guide: side,
			user: side,
			nodeNames: Object.fromEntries(
				[1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, `Node ${n}`]),
			),
		},
	} as unknown as CompareReport;
};
const cost = (points: string) =>
	`Cost: ${points}. If you have none free, you have to give up others, and what you lose with those is not counted here.`;
const titles = (list: readonly { detail?: { label: string } }[] | undefined) =>
	(list ?? []).map((e) => e.detail?.label);

describe("cards of passive paths (R-11-path)", () => {
	test("[R-11-path] a path inside a better one, or around it, takes no card and the next change does", () => {
		const { full } = render(
			report(
				[
					path("Big", [1, 2, 3, 4], 9),
					path("Inside", [1, 2, 3], 7),
					path("Around", [1, 2, 3, 4, 5], 6),
					path("Next", [6, 7], 5),
					path("", [8], 4, { measuredBy: "compare" }),
				],
				[row(8, 4)],
			),
		);
		expect(titles(full.topDifferences)).toEqual([
			"Path to Node 4: 4 passive points",
			"Path to Node 7: 2 passive points",
			"Passives: Node 8",
		]);
		// They are still ranked.
		expect(full.rankedDifferences).toHaveLength(5);
	});

	test("[R-11-path] a passive that is a path by itself takes no card beside a better path through it", () => {
		const { full } = render(
			report(
				[
					path("Big", [1, 2], 9),
					path("One", [1], 3, { measuredBy: "compare" }),
				],
				[row(1, 3)],
			),
		);
		expect(titles(full.topDifferences)).toEqual([
			"Path to Node 2: 2 passive points",
		]);
	});

	test("[R-11-path] a gain and a loss never cover each other: each has its card", () => {
		const { full, md } = render(
			report([path("Long", [1, 2, 3, 4], -9), path("Good", [1, 2, 3], 7)]),
		);
		expect(titles(full.topDifferences)).toEqual([
			"Path to Node 3: 3 passive points",
		]);
		expect(titles(full.keepYours)).toEqual([
			"Path to Node 4: 4 passive points",
		]);
		expect(md).not.toContain("No difference where");
	});

	test("[R-11-path] with the same figures, the path with fewer points has the card", () => {
		const { full } = render(
			report(
				[
					path("Long", [1, 2, 3, 4], 9.04),
					path("Other", [5], 9.03, { measuredBy: "compare" }),
					path("Apart", [6, 7], 9.02),
					path("Short", [1, 2], 8.98),
					path("Shorter", [1], 8.9, { measuredBy: "compare" }),
				],
				[row(5, 9.03), row(1, 8.9)],
			),
		);
		// The figures are compared as shown: 9.0 for the first four.
		expect(titles(full.topDifferences)).toEqual([
			"Passives: Node 5",
			"Path to Node 7: 2 passive points",
			"Path to Node 2: 2 passive points",
		]);
		const ehpToo = render(
			report([
				path("Long", [1, 2, 3, 4], 9.01, { ehpPct: 2 }),
				path("Short", [1, 2], 9),
			]),
		);
		expect(titles(ehpToo.full.topDifferences)).toEqual([
			"Path to Node 4: 4 passive points",
		]);
	});

	test("[R-11-path] a card that shares some points says how many and with which path, in the page and the MCP notes too", () => {
		const out = render(
			report([
				path("Big", [1, 2, 3, 4], 9),
				path("Fork", [1, 2, 5], 5),
				path("Own", [6, 7], 4),
			]),
		);
		const line =
			"Shared points: 2 of its 3 points are also in the path to Node 4.";
		const card = out.titled("Path to Node 5: 3 passive points");
		expect(remarks(card)).toContain(line);
		expect(card.html).toContain(line);
		expect(card.entry.cardNotes).toEqual([cost("3 passive points"), line]);
		expect(
			remarks(out.titled("Path to Node 7: 2 passive points")).join(" "),
		).not.toContain("also in the path");
	});

	test("[R-11-path] every path card says what it costs, right after the verdict; the panel of any path row too", () => {
		const ringRow = { ...row(0, 6), key: "slot:Ring 1", category: "Item" };
		const compare = report(
			[
				path("Big", [1, 2], 9),
				path("One", [3], 8, { measuredBy: "compare" }),
				path("Loss", [4, 5], -7),
				path("Third", [6], 6.5, { measuredBy: "compare" }),
				path("No card", [7, 8], 5),
			],
			[row(3, 8), row(6, 6.5), ringRow],
		);
		const out = render(compare);
		const costs = (title: string) =>
			remarks(out.titled(title)).filter((l) => l.startsWith("Cost:"));
		expect(costs("Path to Node 2: 2 passive points")).toEqual([
			cost("2 passive points"),
		]);
		expect(costs("Passives: Node 3")).toEqual([cost("1 passive point")]);
		expect(titles(out.full.keepYours)).toEqual([
			"Path to Node 5: 2 passive points",
		]);
		expect(costs("Path to Node 5: 2 passive points")).toEqual([
			cost("2 passive points"),
		]);
		expect(out.md).toMatch(
			/ {3}- Verdict: adopt the guide's version \(\+9\.0 % DPS\)\n {3}- Cost: 2 passive points\. /,
		);

		const data = JSON.parse(
			/id="poe2gc-data">([\s\S]*?)<\/script>/.exec(
				renderHtml(out.full, NO_ART),
			)?.[1] ?? "{}",
		) as { rows: { name: string; remarks?: string[] }[] };
		const panel = Object.fromEntries(
			data.rows.map((r) => [
				r.name,
				(r.remarks ?? []).filter((l) => l.startsWith("Cost:")),
			]),
		);
		expect(panel).toEqual({
			"Path to Node 2: 2 passive points": [cost("2 passive points")],
			"Node 3": [cost("1 passive point")],
			"Path to Node 5: 2 passive points": [cost("2 passive points")],
			"Node 6": [cost("1 passive point")],
			"Node 0": [],
			"Path to Node 8: 2 passive points": [cost("2 passive points")],
		});
		const plain = out.full.rankedDifferences.find((e) =>
			e.name.startsWith("Path to Node 8"),
		);
		expect(plain).not.toHaveProperty("cardNotes");
	});

	test("[R-11-path] a group that leads to no notable is named by its first passives", () => {
		const { full } = render(report([path("", [1, 2, 3, 4, 5], 9)]));
		expect(titles(full.topDifferences)).toEqual([
			"Passives Node 1, Node 2, Node 3 and 2 more: 5 passive points",
		]);
	});

	test("[R-08-path] a path that does not connect says so in Tree and Checklist, and its passives are neither ranked nor listed", () => {
		const apart = (sets: number[], note: string) => ({
			measuredBy: "none",
			reason: "other",
			note,
			apart: sets,
			rowKeys: undefined,
		});
		const none = "it does not connect to your tree";
		const set1 = "it connects only through your weapon set 1 points";
		const { full, md } = render(
			report(
				[
					path("Far", [1, 2], 0, apart([], none)),
					path("Hung", [3], 0, apart([1], set1)),
				],
				[row(1, 9), row(2, 0), row(3, 8)],
			),
		);
		expect(full.rankedDifferences).toEqual([]);
		expect(md).not.toContain("Not shown:");
		expect(md).toContain(
			`| Node 2 | guide | 2 | — | — | not measured: ${none} |`,
		);
		expect(md).toContain(
			`- tree (add): Node 3 (1 node) — not measured: ${set1}`,
		);
	});
});
