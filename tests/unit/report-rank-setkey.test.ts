import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	type RankedDifference,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function makeRow(overrides: Partial<Row> & { key: string }): Row {
	return {
		category: "Tree",
		name: `Name ${overrides.key}`,
		dps: 0,
		dpsPercent: 0,
		ehp: 0,
		ehpPercent: 0,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
		...overrides,
	};
}

function makeCompare(overrides: Partial<CompareReport> = {}): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 120000,
				FullDPS: 0,
				TotalDPS: 120000,
			},
			user: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 95000,
				FullDPS: 0,
				TotalDPS: 95000,
			},
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...overrides,
	};
}

function section(md: string, title: string): string {
	const start = md.indexOf(`\n## ${title}`);
	expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
	const next = md.indexOf("\n## ", start + 1);
	return md.slice(start, next < 0 ? undefined : next);
}

/** One string per Top differences entry: its numbered header line plus its indented detail lines. */
function topLines(md: string, heading = "### Top differences"): string[] {
	const summary = section(md, "Summary");
	const start = summary.indexOf(heading);
	expect(start, heading).toBeGreaterThanOrEqual(0);
	const blocks: string[] = [];
	for (const l of summary.slice(start).split("\n")) {
		if (/^\d+\.\s/.test(l)) blocks.push(l);
		else if (l.startsWith("   ") && blocks.length > 0)
			blocks[blocks.length - 1] += `\n${l}`;
	}
	return blocks;
}

function rankedTableDataLines(md: string): string[] {
	const ranked = section(md, "Ranked differences");
	return ranked
		.split("\n")
		.filter(
			(l) =>
				l.startsWith("| ") &&
				!l.startsWith("| Key |") &&
				!l.startsWith("| ---"),
		);
}

function makeSupportLoopUnit(
	op: "add" | "remove",
	groupKey: string,
	name: string,
	measurement: {
		dpsPct: number;
		ehpPct: number;
		setKey?: string;
		note?: string;
		outsideMetric?: true;
	},
): ClassifiedUnit {
	return {
		kind: "support",
		op,
		groupKey,
		groupOccurrence: 1,
		gemKey: name.replace(/\s+/g, ""),
		name,
		occurrence: 1,
		guide: null,
		user: null,
		measuredBy: "loop",
		...measurement,
	};
}

describe("report ranking with shared setKey (R-11g)", () => {
	test("[R-11] 4-unit Wolf Pack support-set swap ranks as one entry in Top and Ranked differences", () => {
		const setKey =
			"gem-set-swap:13:SupportCullingStrikePlayerTwo#1+SupportLifeDrainPlayer#1->SupportBlindPlayerTwo#1+SupportArmourBreakPlayerThree#1";
		const ehpPct = 10.526315789473685;
		const units: ClassifiedUnit[] = [
			makeSupportLoopUnit("remove", "Wolf Pack", "Culling Strike II", {
				dpsPct: 0,
				ehpPct,
				setKey,
			}),
			makeSupportLoopUnit("remove", "Wolf Pack", "Life Drain", {
				dpsPct: 0,
				ehpPct,
				setKey,
			}),
			makeSupportLoopUnit("add", "Wolf Pack", "Blind II", {
				dpsPct: 0,
				ehpPct,
				setKey,
			}),
			makeSupportLoopUnit("add", "Wolf Pack", "Armour Break III", {
				dpsPct: 0,
				ehpPct,
				setKey,
			}),
		];
		const rows: Row[] = [
			makeRow({
				key: "node:100",
				name: "Heartseeker",
				dpsPercent: 6.0,
				ehpPercent: 0,
			}),
		];

		const compare = makeCompare({ rows, units });
		const snapshot = JSON.parse(JSON.stringify(compare));
		const full = buildFullReport(compare, okVersion);
		const md = renderMarkdown(full);

		expect(full.compare).toEqual(snapshot);
		expect(full.rankedDifferences).toHaveLength(2);
		expect(full.topDifferences).toHaveLength(2);

		const expectedName =
			"support set in Wolf Pack: \u2212Culling Strike II, \u2212Life Drain, +Blind II, +Armour Break III";
		const first = full.rankedDifferences[0] as RankedDifference;
		expect(first.source).toBe("loop");
		expect(first.name).toBe(expectedName);
		expect(first.category).toBe("support");
		expect(first.dpsPercent).toBe(0);
		expect(first.ehpPercent).toBe(ehpPct);
		expect(first.flags).toContain(setKey);
		expect(first.flags).not.toContain("set members disagree");

		const tops = topLines(md);
		expect(tops).toHaveLength(2);
		expect(tops[0]).toContain("Support gems in Wolf Pack");
		expect(tops[0]).toContain("+10.5 %");
		expect(tops[0]).toContain("Flags: supports swapped together");
		// remove (−) = the user's gems, add (+) = the guide's gems
		expect(tops[0]).toMatch(/^ {3}- Guide: .*Blind II/m);
		expect(tops[0]).toMatch(/^ {3}- Guide: .*Armour Break III/m);
		expect(tops[0]).toMatch(/^ {3}- You: .*Culling Strike II/m);
		expect(tops[0]).toMatch(/^ {3}- You: .*Life Drain/m);
		expect(tops[1]).toContain("Passive: Heartseeker");

		const tableLines = rankedTableDataLines(md);
		expect(tableLines).toHaveLength(2);
		expect(tableLines[0]).toContain(expectedName);
		expect(tableLines[0]).toContain("+10.5 %");
		expect(tableLines[0]).toContain("supports swapped together");
		expect(tableLines[0]).not.toContain("gem-set-swap:");
		expect(tableLines[1]).toContain("`node:100`");

		// All 4 underlying units remain in Checklist
		const checklist = section(md, "Checklist");
		expect(checklist).toContain("support (remove): Culling Strike II");
		expect(checklist).toContain("support (remove): Life Drain");
		expect(checklist).toContain("support (add): Blind II");
		expect(checklist).toContain("support (add): Armour Break III");

		// Safety string unchanged at end
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
	});

	test("[R-11] 1+1 support swap with setKey goes through setKey rule and renders as one entry", () => {
		const setKey = "gem-swap:1:SupportColdAttunement#1->SupportFork#1";
		const units: ClassifiedUnit[] = [
			makeSupportLoopUnit("remove", "Ice Shot", "Cold Attunement", {
				dpsPct: -14.3,
				ehpPct: 0,
				setKey,
				note: "swap Cold Attunement for Fork",
			}),
			makeSupportLoopUnit("add", "Ice Shot", "Fork", {
				dpsPct: -14.3,
				ehpPct: 0,
				setKey,
				note: "swap Cold Attunement for Fork",
			}),
		];

		const full = buildFullReport(makeCompare({ units }), okVersion);
		const md = renderMarkdown(full);

		expect(full.rankedDifferences).toHaveLength(1);
		// R-11-verdict: DPS -14.3 % is a keep-yours entry; it headlines in that list, not in Top.
		expect(full.topDifferences).toHaveLength(0);
		expect(full.keepYours).toHaveLength(1);
		expect(full.keepYours?.[0]).toBe(full.rankedDifferences[0]);
		const entry = full.rankedDifferences[0] as RankedDifference;
		expect(entry.name).toBe(
			"support set in Ice Shot: \u2212Cold Attunement, +Fork",
		);
		expect(entry.dpsPercent).toBe(-14.3);
		expect(entry.ehpPercent).toBe(0);
		expect(entry.flags).toContain(setKey);

		const tableLines = rankedTableDataLines(md);
		expect(tableLines).toHaveLength(1);
		expect(tableLines[0]).toContain(entry.name);
		expect(tableLines[0]).toContain("support replaced");
		const keepLines = topLines(md, "### Yours is better (keep it)");
		expect(keepLines).toHaveLength(1);
		expect(keepLines[0]).toContain("Support gems in Ice Shot");
		expect(keepLines[0]).toContain("Flags: support replaced");
		expect(keepLines[0]).toMatch(/^ {3}- Guide: .*Fork/m);
		expect(keepLines[0]).toMatch(/^ {3}- You: .*Cold Attunement/m);
	});

	test("[R-11] item slotset and jewel set sharing setKey each rank as one entry", () => {
		const units: ClassifiedUnit[] = [
			{
				kind: "item",
				slot: "Ring 1",
				user: { name: "Kalandra's Touch", rarity: "UNIQUE", text: "" },
				guide: { name: "Breach Ring", rarity: "RARE", text: "" },
				sameName: false,
				measuredBy: "loop",
				dpsPct: 18.2,
				ehpPct: 4.1,
				setKey: "slotset:Ring 1+Ring 2",
			},
			{
				kind: "item",
				slot: "Ring 2",
				user: { name: "Grim Band", rarity: "RARE", text: "" },
				guide: { name: "Soul Coil", rarity: "RARE", text: "" },
				sameName: false,
				measuredBy: "loop",
				dpsPct: 18.2,
				ehpPct: 4.1,
				setKey: "slotset:Ring 1+Ring 2",
			},
			{
				kind: "jewel",
				nodeId: 61419,
				user: { name: "Rare Jewel", rarity: "RARE", text: "" },
				guide: { name: "Voices", rarity: "UNIQUE", text: "" },
				sameName: false,
				measuredBy: "loop",
				dpsPct: 9.4,
				ehpPct: 0,
				setKey: "jewelset:61419",
			},
			{
				kind: "jewel",
				nodeId: 62152,
				user: null,
				guide: { name: "Crimson Jewel", rarity: "RARE", text: "" },
				sameName: false,
				measuredBy: "loop",
				dpsPct: 9.4,
				ehpPct: 0,
				setKey: "jewelset:61419",
			},
		];

		const full = buildFullReport(makeCompare({ units }), okVersion);
		const md = renderMarkdown(full);

		expect(full.rankedDifferences).toHaveLength(2);
		const ringEntry = full.rankedDifferences[0] as RankedDifference;
		expect(ringEntry.name).toBe(
			"item set in Ring 1, Ring 2: Kalandra's Touch -> Breach Ring, Grim Band -> Soul Coil",
		);
		expect(ringEntry.category).toBe("item");
		expect(ringEntry.dpsPercent).toBe(18.2);
		expect(ringEntry.ehpPercent).toBe(4.1);
		expect(ringEntry.flags).toContain("slotset:Ring 1+Ring 2");

		const jewelEntry = full.rankedDifferences[1] as RankedDifference;
		expect(jewelEntry.name).toBe(
			"jewel set in sockets 61419, 62152: Rare Jewel -> Voices, +Crimson Jewel",
		);
		expect(jewelEntry.category).toBe("jewel");
		expect(jewelEntry.dpsPercent).toBe(9.4);
		expect(jewelEntry.flags).toContain("jewelset:61419");

		const tableLines = rankedTableDataLines(md);
		expect(tableLines).toHaveLength(2);
		expect(tableLines[0]).toContain(ringEntry.name);
		expect(tableLines[0]).toContain("slots swapped together: Ring 1 + Ring 2");
		expect(tableLines[1]).toContain(jewelEntry.name);
		expect(tableLines[1]).toContain("jewelset:61419");
	});

	test("[R-11] disagreeing setKey members use first member deltas and add 'set members disagree' flag", () => {
		const setKey = "gem-set-swap:5:A#1->B#1";
		const units: ClassifiedUnit[] = [
			makeSupportLoopUnit("remove", "Barrage", "Support A", {
				dpsPct: 7.5,
				ehpPct: 1.2,
				setKey,
			}),
			makeSupportLoopUnit("add", "Barrage", "Support B", {
				dpsPct: 9.0,
				ehpPct: 1.2,
				setKey,
			}),
		];

		const full = buildFullReport(makeCompare({ units }), okVersion);
		const md = renderMarkdown(full);

		expect(full.rankedDifferences).toHaveLength(1);
		const entry = full.rankedDifferences[0] as RankedDifference;
		expect(entry.dpsPercent).toBe(7.5);
		expect(entry.ehpPercent).toBe(1.2);
		expect(entry.flags).toContain(setKey);
		expect(entry.flags).toContain("set members disagree");

		const tableLines = rankedTableDataLines(md);
		expect(tableLines).toHaveLength(1);
		expect(tableLines[0]).toContain("+7.5 %");
		expect(tableLines[0]).toContain("set members disagree");
		expect(tableLines[0]).toContain("supports swapped together");
		expect(tableLines[0]).not.toContain("gem-set-swap:");
	});

	test("[R-11] excluded setKey units stay excluded and units without setKey keep R-11c behaviour", () => {
		const units: ClassifiedUnit[] = [
			makeSupportLoopUnit("remove", "Wolf Pack", "Outside A", {
				dpsPct: 12.0,
				ehpPct: 0,
				setKey: "gem-set-swap:99:OutsideA#1->OutsideB#1",
				outsideMetric: true,
			}),
			makeSupportLoopUnit("add", "Wolf Pack", "Outside B", {
				dpsPct: 12.0,
				ehpPct: 0,
				setKey: "gem-set-swap:99:OutsideA#1->OutsideB#1",
				outsideMetric: true,
			}),
			makeSupportLoopUnit("remove", "Wolf Pack", "Zero A", {
				dpsPct: 0,
				ehpPct: 0,
				setKey: "gem-set-swap:98:ZeroA#1->ZeroB#1",
			}),
			makeSupportLoopUnit("add", "Wolf Pack", "Zero B", {
				dpsPct: 0,
				ehpPct: 0,
				setKey: "gem-set-swap:98:ZeroA#1->ZeroB#1",
			}),
			// Units with empty setKey or no setKey keep R-11c swap merge
			makeSupportLoopUnit("remove", "Ice Shot", "Cold Attunement", {
				dpsPct: -8.0,
				ehpPct: 0,
				setKey: "",
				note: "swap Cold Attunement for Fork",
			}),
			makeSupportLoopUnit("add", "Ice Shot", "Fork", {
				dpsPct: -8.0,
				ehpPct: 0,
				note: "swap Cold Attunement for Fork",
			}),
		];

		const full = buildFullReport(makeCompare({ units }), okVersion);
		const md = renderMarkdown(full);

		expect(full.rankedDifferences).toHaveLength(1);
		const entry = full.rankedDifferences[0] as RankedDifference;
		expect(entry.name).toBe(
			"support swap Cold Attunement for Fork in Ice Shot",
		);
		expect(entry.flags).toEqual([]);

		const checklist = section(md, "Checklist");
		expect(checklist).toContain("Outside A");
		expect(checklist).toContain("Zero A");
	});
});
