import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import type { ItemUnit } from "../../src/diff/items.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import {
	buildFullReport,
	buildRankedDifferences,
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
		category: "Item",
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
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 3,
				gem: "Comet",
				CombinedDPS: 370792,
				FullDPS: 0,
				TotalDPS: 369344,
			},
			user: {
				group: 5,
				gem: "Comet",
				CombinedDPS: 402523,
				FullDPS: 0,
				TotalDPS: 401673,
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

function makeItem(name: string, anoints: string[] = []): ItemFact {
	return {
		name,
		rarity: "RARE",
		text: [
			"Rarity: RARE",
			name,
			"Gold Amulet",
			`Implicits: ${anoints.length}`,
			...anoints.map((a) => `{enchant}Allocates ${a}`),
			"+20 to Intelligence",
		].join("\n"),
	};
}

function section(md: string, title: string): string {
	const start = md.indexOf(`\n## ${title}`);
	expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
	const next = md.indexOf("\n## ", start + 1);
	return md.slice(start, next < 0 ? undefined : next);
}

function rankedTableLines(md: string): string[] {
	return section(md, "Ranked differences")
		.split("\n")
		.filter(
			(l) =>
				l.startsWith("| ") &&
				!l.startsWith("| Key |") &&
				!l.startsWith("| ---"),
		);
}

describe("pair 3 report fixes (swap-slot, loop item claim, ambiguous rings, multiline config)", () => {
	test("[R-11] [R-17] swapped weaponSetMapping unranks Compare weapon rows while keeping compare JSON and Checklist intact", () => {
		const weaponRow = makeRow({
			key: "slot:Weapon 1",
			name: "Miracle Branch, Chiming Staff, Weapon 1",
			dpsPercent: -86.7,
			ehpPercent: -15.9,
		});
		const beltRow = makeRow({
			key: "slot:Belt",
			name: "Headhunter, Heavy Belt, Belt",
			dpsPercent: -3.9,
			ehpPercent: -35.7,
		});
		const weaponUnit: ClassifiedUnit = {
			kind: "item",
			slot: "Weapon 1",
			userSlot: "Weapon 1 Swap",
			user: makeItem("Skull Spell"),
			guide: makeItem("Miracle Branch"),
			sameName: false,
			measuredBy: "none",
			reason: "swap-slot",
		};
		const compare = makeCompare({
			weaponSetMapping: "swapped",
			rows: [weaponRow, beltRow],
			units: [weaponUnit],
			unmappedRows: ["slot:Weapon 1"],
		});
		const snapshot = JSON.parse(JSON.stringify(compare));
		const full = buildFullReport(compare, okVersion);
		const md = renderMarkdown(full);

		expect(full.compare).toEqual(snapshot);
		expect(full.rankedDifferences.map((r) => r.key)).toEqual(["slot:Belt"]);
		// R-11-verdict: Belt (DPS -3.9 %, EHP -35.7 %) is a keep-yours entry, not a top entry.
		expect(full.topDifferences.map((r) => r.key)).toEqual([]);
		expect((full.keepYours ?? []).map((r) => r.key)).toEqual(["slot:Belt"]);
		expect(section(md, "Summary")).not.toContain("`slot:Weapon 1`");
		expect(rankedTableLines(md)).toHaveLength(1);
		expect(section(md, "Checklist")).toContain("not measured (swap-slot)");

		// Under identity mapping, Weapon 1 ranks normally, while Swap slots never rank.
		const identityCompare = makeCompare({
			weaponSetMapping: "identity",
			rows: [
				weaponRow,
				makeRow({
					key: "slot:Weapon 1 Swap",
					name: "Victory Spire, Weapon 1 Swap",
					dpsPercent: -50.0,
				}),
			],
		});
		const identityRanked = buildRankedDifferences(identityCompare);
		expect(identityRanked.map((r) => r.key)).toEqual(["slot:Weapon 1"]);
	});

	test("[R-17] [R-08] anoint-adjusted loop item claims Compare slot row into rowKeys and avoids duplicate ranking", () => {
		const guideAmulet = makeItem("Blood Braid", ["Aspiring Genius"]);
		const userAmulet = makeItem("Loath Charm", ["Dominion"]);
		const amuletUnit: ItemUnit = {
			kind: "item",
			slot: "Amulet",
			user: userAmulet,
			guide: guideAmulet,
			sameName: false,
		};
		const amuletRow = makeRow({
			key: "slot:Amulet",
			name: "Blood Braid, Gold Amulet, Amulet",
			dpsPercent: 1.7,
			ehpPercent: 2.8,
		});

		const pass1 = classifyUnits({
			units: [amuletUnit],
			rows: [amuletRow],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
		});
		expect(pass1.loopRequests).toHaveLength(1);
		expect(pass1.unmappedRows).toEqual([]);

		const reqId = pass1.loopRequests[0]?.id as string;
		const pass2 = classifyUnits({
			units: [amuletUnit],
			rows: [amuletRow],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			loopResults: [{ id: reqId, dpsPct: 1.7, ehpPct: 2.8 }],
		});
		expect(pass2.unmappedRows).toEqual([]);
		expect(pass2.units[0]).toMatchObject({
			measuredBy: "loop",
			dpsPct: 1.7,
			ehpPct: 2.8,
			rowKeys: ["slot:Amulet"],
		});

		const full = buildFullReport(
			makeCompare({
				rows: [amuletRow],
				units: pass2.units,
				unmappedRows: pass2.unmappedRows,
			}),
			okVersion,
		);
		// The Compare row stays ranked (R-11a invariant); the loop entry folds into a flag on it.
		expect(full.rankedDifferences).toHaveLength(1);
		expect(full.rankedDifferences[0]?.source).toBe("compare");
		expect(full.rankedDifferences[0]?.key).toBe("slot:Amulet");
		expect(full.rankedDifferences[0]?.dpsPercent).toBe(1.7);
		expect(full.rankedDifferences[0]?.ehpPercent).toBe(2.8);
		const flagText = full.rankedDifferences[0]?.flags.join(" ") ?? "";
		expect(flagText).toContain("loop: item (Amulet)");
		expect(flagText).toContain("DPS +1.7 %");
		expect(flagText).toContain("EHP +2.8 %");
		const md = renderMarkdown(full);
		expect(rankedTableLines(md)).toHaveLength(1);
		expect(section(md, "Ranked differences")).toContain("`slot:Amulet`");

		// When the loop measurement rounds to 0.0 % / 0.0 % (unranked), Compare row stays with flag.
		const zeroPass = classifyUnits({
			units: [amuletUnit],
			rows: [amuletRow],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			loopResults: [{ id: reqId, dpsPct: 0, ehpPct: 0 }],
		});
		const zeroRanked = buildRankedDifferences(
			makeCompare({
				rows: [amuletRow],
				units: zeroPass.units,
				unmappedRows: zeroPass.unmappedRows,
			}),
		);
		expect(zeroRanked).toHaveLength(1);
		expect(zeroRanked[0]?.key).toBe("slot:Amulet");
		expect(zeroRanked[0]?.flags.join(" ")).toContain("loop unranked:");
	});

	test("[R-17] [R-08] Kalandra ring slotset claims Compare ring slot rows and avoids duplicate ranking", () => {
		const units: ItemUnit[] = [
			{
				kind: "item",
				slot: "Ring 1",
				user: makeItem("Praxis"),
				guide: makeItem("Dream Fragments"),
				sameName: false,
			},
			{
				kind: "item",
				slot: "Ring 2",
				user: makeItem("Kalandra's Touch"),
				guide: makeItem("Ming's Heart"),
				sameName: false,
			},
		];
		const rows = [
			makeRow({ key: "slot:Ring 1", dpsPercent: -8.6, ehpPercent: -11.9 }),
			makeRow({ key: "slot:Ring 2", dpsPercent: -5.4, ehpPercent: -5.5 }),
		];
		const pass2 = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			loopResults: [
				{ id: "slotset:Ring 1+Ring 2", dpsPct: -9.6, ehpPct: -10.8 },
			],
		});
		for (const u of pass2.units) {
			expect(u).toMatchObject({
				measuredBy: "loop",
				setKey: "slotset:Ring 1+Ring 2",
				rowKeys: ["slot:Ring 1", "slot:Ring 2"],
			});
		}
		const ranked = buildRankedDifferences(
			makeCompare({
				rows,
				units: pass2.units,
				unmappedRows: pass2.unmappedRows,
			}),
		);
		// Compare ring rows stay ranked (R-11a invariant); the slotset loop entry folds into flags.
		expect(ranked).toHaveLength(2);
		expect(ranked.every((r) => r.source === "compare")).toBe(true);
		expect(ranked.map((r) => r.key)).toEqual(["slot:Ring 1", "slot:Ring 2"]);
		for (const entry of ranked) {
			const flagText = entry.flags.join(" ");
			expect(flagText).toContain("loop: item set in Ring 1, Ring 2");
			expect(flagText).toContain("slotset:Ring 1+Ring 2");
			expect(flagText).toContain("DPS -9.6 %");
			expect(flagText).toContain("EHP -10.8 %");
		}
	});

	test("[R-11] [R-08] Compare ring rows with ambiguous-replacement units are flagged in Ranked differences", () => {
		const units: ItemUnit[] = [
			{
				kind: "item",
				slot: "Ring 1",
				user: makeItem("Tempest Gyre"),
				guide: makeItem("Call of the Brotherhood"),
				sameName: false,
			},
			{
				kind: "item",
				slot: "Ring 2",
				user: makeItem("Call of the Brotherhood"),
				guide: makeItem("Phoenix Circle"),
				sameName: false,
			},
		];
		const rows = [
			makeRow({
				key: "slot:Ring 1",
				name: "Call of the Brotherhood, Topaz Ring, Ring 1",
				dpsPercent: -11.8,
			}),
			makeRow({
				key: "slot:Ring 2",
				name: "Phoenix Circle, Pearl Ring, Ring 2",
				dpsPercent: 2.7,
			}),
		];
		const classified = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
		});
		const full = buildFullReport(
			makeCompare({
				rows,
				units: classified.units,
				unmappedRows: classified.unmappedRows,
			}),
			okVersion,
		);
		const r1 = full.rankedDifferences.find((r) => r.key === "slot:Ring 1");
		const r2 = full.rankedDifferences.find((r) => r.key === "slot:Ring 2");
		expect(r1?.flags).toContain("ambiguous-replacement");
		expect(r2?.flags).toContain("ambiguous-replacement");

		const lines = rankedTableLines(renderMarkdown(full));
		expect(lines).toHaveLength(2);
		for (const line of lines) {
			expect(line).toContain("ambiguous-replacement");
		}
	});

	test("[R-11] Config table escapes newlines and tabs in multiline quest reward values", () => {
		const compare = makeCompare({
			config: [
				{
					key: "questAct 2Valley of the TitansMedallion",
					label: "Act 2: Valley of the Titans — Medallion",
					guide: "30% increased Charm Effect Duration\n\t+1 Charm Slot",
					user: "30% increased Charm Charges Gained\n\t+1 Charm Slot",
					setBy: "both",
					same: false,
				},
			],
		});
		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const configLines = section(md, "Config")
			.split("\n")
			.filter((l) => l.trim().length > 0);
		const dataLines = configLines.filter(
			(l) =>
				!l.startsWith("## ") &&
				!l.startsWith("This section compares") &&
				!l.startsWith("| Option") &&
				!l.startsWith("| ---"),
		);
		expect(dataLines).toHaveLength(1);
		const rowLine = dataLines[0] as string;
		expect(rowLine.startsWith("| ")).toBe(true);
		expect(rowLine.endsWith(" |")).toBe(true);
		expect(rowLine).toContain(
			"| 30% increased Charm Effect Duration +1 Charm Slot |",
		);
		expect(rowLine).toContain(
			"| 30% increased Charm Charges Gained +1 Charm Slot |",
		);
		expect(rowLine).not.toContain("\t");
	});
});
