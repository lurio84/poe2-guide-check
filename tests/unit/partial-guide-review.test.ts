import { describe, expect, test } from "vitest";
import { applyPartialGuide } from "../../src/compare/partial-guide.ts";
import { unrankedSwapSlotRows } from "../../src/compare/rows.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	buildSpiritReport,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const emptyFacts = (overrides?: Partial<BuildFacts>): BuildFacts => ({
	tree: {
		treeVersion: "0_5",
		className: "Ranger",
		ascendClassName: "Deadeye",
		nodes: [],
	},
	items: { slots: [], jewels: [] },
	skills: { groups: [] },
	config: { configSetId: "1", options: [], customMods: [] },
	...overrides,
});

const version: VersionCheck = {
	tree: { guide: "0_5", user: "0_5", same: true },
	target: { guide: "0_5", user: "0_5", same: true },
	ok: true,
	warnings: [],
};

function basePartialReport(
	overrides: Partial<CompareReport> = {},
): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			guideSource: "build-file",
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Lightning Arrow",
				CombinedDPS: 136_783,
				FullDPS: 136_783,
				TotalDPS: 136_783,
				minion: { name: "Wolf", CombinedDPS: 5_432, TotalDPS: 5_432 },
			},
			user: {
				group: 1,
				gem: "Lightning Arrow",
				CombinedDPS: 200_000,
				FullDPS: 200_000,
				TotalDPS: 200_000,
			},
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		partialGuide: {
			notMeasured: [
				{
					what: "guide-totals",
					reason: "Guide totals are omitted for a partial guide.",
				},
			],
		},
		...overrides,
	};
}

describe("R-32b review fixes", () => {
	test("[R-32b] review-1: guide DPS totals suppressed in JSON and MCP summary", () => {
		const compare = basePartialReport();
		const full = buildFullReport(compare, version);
		const jsonStr = JSON.stringify(reportJson(compare, full));
		const json = JSON.parse(jsonStr) as {
			mainSkill: {
				guide: Record<string, unknown> & { minion?: Record<string, unknown> };
				user: Record<string, unknown>;
			};
		};
		expect(json.mainSkill.guide.CombinedDPS).toBeUndefined();
		expect(json.mainSkill.guide.FullDPS).toBeUndefined();
		expect(json.mainSkill.guide.TotalDPS).toBeUndefined();
		expect(json.mainSkill.guide.minion?.CombinedDPS).toBeUndefined();
		expect(json.mainSkill.guide.minion?.TotalDPS).toBeUndefined();
		expect(json.mainSkill.guide.gem).toBe("Lightning Arrow");
		expect(json.mainSkill.user.CombinedDPS).toBe(200_000);
		expect(jsonStr).not.toContain("136783");

		const sumStr = summarize(compare, "r.json");
		const sum = JSON.parse(sumStr) as {
			mainSkill: {
				guide: Record<string, unknown> & { minion?: Record<string, unknown> };
				user: Record<string, unknown>;
			};
		};
		expect(sum.mainSkill.guide.CombinedDPS).toBeUndefined();
		expect(sum.mainSkill.guide.FullDPS).toBeUndefined();
		expect(sum.mainSkill.guide.TotalDPS).toBeUndefined();
		expect(sum.mainSkill.guide.minion?.CombinedDPS).toBeUndefined();
		expect(sum.mainSkill.guide.minion?.TotalDPS).toBeUndefined();
		expect(sum.mainSkill.user.CombinedDPS).toBe(200_000);
		expect(sumStr).not.toContain("136783");
	});

	test("[R-32b] review-2: item EHP suppressed in HTML data-ehp/maxAbs, folded loop flag, MCP rows, and unranked rows", () => {
		const helmetRow: Row = {
			key: "slot:Helmet",
			category: "Item",
			name: "Rare Helm",
			dps: 200,
			dpsPercent: 2.0,
			ehp: -3120,
			ehpPercent: -31.2,
			perPoint: null,
			ehpPerPoint: null,
			zero: false,
			ehpNotMeasured: true,
		};
		const bootsRow: Row = {
			key: "slot:Boots",
			category: "Item",
			name: "Rare Boots",
			dps: 150,
			dpsPercent: 1.5,
			ehp: -2010,
			ehpPercent: -20.1,
			perPoint: null,
			ehpPerPoint: null,
			zero: false,
			ehpNotMeasured: true,
		};
		const ring2Row: Row = {
			key: "slot:Ring 2",
			category: "Item",
			name: "Rare Ring",
			dps: 300,
			dpsPercent: 3.0,
			ehp: -1000,
			ehpPercent: -10.0,
			perPoint: null,
			ehpPerPoint: null,
			zero: false,
			ehpNotMeasured: true,
		};
		const ring2LoopUnit = {
			kind: "item",
			slot: "Ring 2",
			guide: {
				name: "Rare Ring",
				rarity: "RARE",
				text: "Rarity: RARE\nRare Ring",
			},
			user: {
				name: "Rare Ring",
				rarity: "RARE",
				text: "Rarity: RARE\nRare Ring",
			},
			measuredBy: "loop",
			dpsPct: 3.0,
			ehpPct: -27.9,
			rowKeys: ["slot:Ring 2"],
			ehpNotMeasured: true,
		} as unknown as ClassifiedUnit;

		const compare = basePartialReport({
			rows: [helmetRow, bootsRow, ring2Row],
			units: [ring2LoopUnit],
		});
		const full = buildFullReport(compare, version);
		const md = renderMarkdown(full);
		const html = renderHtml(full);

		// HTML: data-ehp must be 0 (not -31.2), maxAbs must not be inflated to 31.2
		expect(html).toContain('data-row="slot:Helmet"');
		expect(html).not.toContain('data-ehp="-31.2"');
		const dataMatch = /id="poe2gc-data">([\s\S]*?)<\/script>/.exec(html);
		expect(dataMatch).not.toBeNull();
		const embedded = JSON.parse(dataMatch?.[1] ?? "{}") as { maxAbs: number };
		expect(embedded.maxAbs).toBeCloseTo(3.0, 5);

		// Markdown folded loop: flag must not leak EHP -27.9 %
		expect(md).not.toContain("-27.9");
		expect(md).toContain("loop:");
		expect(md).toContain("EHP not measured");

		// MCP rows and units must omit numeric ehpPct when ehpNotMeasured
		const sum = JSON.parse(summarize(compare, "r.json")) as {
			rows: { key: string; ehpPct?: number; ehpNotMeasured?: boolean }[];
			units: { id: string; ehpPct?: number; ehpNotMeasured?: boolean }[];
		};
		const sumBoots = sum.rows.find((r) => r.key === "slot:Boots");
		expect(sumBoots?.ehpNotMeasured).toBe(true);
		expect(sumBoots?.ehpPct).toBeUndefined();
		const sumRing = sum.units.find((u) => u.id === "item:Ring 2");
		expect(sumRing?.ehpNotMeasured).toBe(true);
		expect(sumRing?.ehpPct).toBeUndefined();

		// Unranked rows under swapped mapping: exclude partialGuideExcluded unique, hide EHP on kept rare
		const swappedRows: Row[] = [
			{
				key: "slot:Weapon 1",
				category: "Item",
				name: "Widowhail",
				dps: -500,
				dpsPercent: -15.0,
				ehp: -1000,
				ehpPercent: -12.0,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
				partialGuideExcluded: true,
			},
			{
				key: "slot:Weapon 2",
				category: "Item",
				name: "Rare Quiver",
				dps: 400,
				dpsPercent: 4.0,
				ehp: -1850,
				ehpPercent: -18.5,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
				ehpNotMeasured: true,
			},
		];
		expect(unrankedSwapSlotRows(swappedRows, "swapped")).toEqual([
			{ key: "slot:Weapon 2", reason: "swap-slot" },
		]);
		const swappedCompare = basePartialReport({
			weaponSetMapping: "swapped",
			rows: swappedRows,
		});
		const swappedMd = renderMarkdown(buildFullReport(swappedCompare, version));
		expect(swappedMd).not.toContain("Widowhail");
		expect(swappedMd).toContain("slot:Weapon 2");
		expect(swappedMd).not.toContain("-18.5");
	});

	test("[R-32b] review-3: Spirit section omits guide-side comparison and user-only notes", () => {
		const compare = basePartialReport({
			spirit: {
				user: {
					total: 100,
					reserved: 60,
					unreserved: 40,
					groups: [
						{ group: 1, name: "Herald of Ice", reserved: 30 },
						{ group: 2, name: "Wind Dancer", reserved: 30 },
					],
				},
			} as unknown as CompareReport["spirit"],
		});
		const spirit = buildSpiritReport(compare);
		expect(spirit).toBeDefined();
		expect(spirit?.guide).toBeUndefined();
		expect(spirit?.rows.map((r) => r.note)).toEqual(["", ""]);

		const md = renderMarkdown(buildFullReport(compare, version));
		expect(md).toContain("## Spirit");
		expect(md).toContain("| Skill | User Spirit |");
		expect(md).not.toContain("user only");
	});

	test("[R-32b] review-4: shared loop sets suppressed whole when any member is suppressed", () => {
		const guideFacts = emptyFacts({
			items: {
				slots: [
					{
						slot: "Ring 1",
						item: {
							name: "Kalandra's Touch",
							rarity: "UNIQUE",
							text: "Rarity: UNIQUE\nKalandra's Touch\nRing",
						},
					},
					{
						slot: "Ring 2",
						item: {
							name: "Viper Band",
							rarity: "RARE",
							text: "Rarity: RARE\nViper Band\nGold Ring",
						},
					},
					{
						slot: "Weapon 1",
						item: {
							name: "Widowhail",
							rarity: "UNIQUE",
							text: "Rarity: UNIQUE\nWidowhail\nCrude Bow",
						},
					},
					{
						slot: "Weapon 2",
						item: {
							name: "Brood Fletch",
							rarity: "RARE",
							text: "Rarity: RARE\nBrood Fletch\nBroadhead Quiver",
						},
					},
				],
				jewels: [],
			},
		});

		const kalandraRing1 = {
			kind: "item",
			slot: "Ring 1",
			guide: guideFacts.items.slots[0]?.item ?? null,
			user: {
				name: "U Ring 1",
				rarity: "RARE",
				text: "Rarity: RARE\nU Ring 1",
			},
			measuredBy: "loop",
			dpsPct: 22.4,
			ehpPct: -5.0,
			setKey: "slotset:Ring 1+Ring 2",
			rowKeys: ["slot:Ring 1", "slot:Ring 2"],
		} as unknown as ClassifiedUnit;
		const rareRing2 = {
			kind: "item",
			slot: "Ring 2",
			guide: guideFacts.items.slots[1]?.item ?? null,
			user: {
				name: "U Ring 2",
				rarity: "RARE",
				text: "Rarity: RARE\nU Ring 2",
			},
			measuredBy: "loop",
			dpsPct: 22.4,
			ehpPct: -5.0,
			setKey: "slotset:Ring 1+Ring 2",
			rowKeys: ["slot:Ring 1", "slot:Ring 2"],
		} as unknown as ClassifiedUnit;
		const uniqueBow = {
			kind: "item",
			slot: "Weapon 1",
			userSlot: "Weapon 1 Swap",
			guide: guideFacts.items.slots[2]?.item ?? null,
			user: { name: "U Bow", rarity: "RARE", text: "Rarity: RARE\nU Bow" },
			measuredBy: "loop",
			dpsPct: -41.0,
			ehpPct: 0,
			setKey: "slotset:Weapon 1+Weapon 2",
		} as unknown as ClassifiedUnit;
		const rareQuiver = {
			kind: "item",
			slot: "Weapon 2",
			userSlot: "Weapon 2 Swap",
			guide: guideFacts.items.slots[3]?.item ?? null,
			user: {
				name: "U Quiver",
				rarity: "RARE",
				text: "Rarity: RARE\nU Quiver",
			},
			measuredBy: "loop",
			dpsPct: -41.0,
			ehpPct: 0,
			setKey: "slotset:Weapon 1+Weapon 2",
		} as unknown as ClassifiedUnit;

		const out = applyPartialGuide({
			weaponSetMapping: "identity",
			units: [kalandraRing1, rareRing2, uniqueBow, rareQuiver],
			rows: [],
			guideXml: "<PathOfBuilding2><Skills/></PathOfBuilding2>",
			guideFacts,
			userFacts: emptyFacts(),
		});

		for (const u of out.units) {
			expect(u.measuredBy).toBe("none");
			expect((u as { reason?: string }).reason).toBe("partial-guide");
			expect((u as { dpsPct?: number }).dpsPct).toBeUndefined();
			expect((u as { setKey?: string }).setKey).toBeUndefined();
		}
		expect(out.partialGuide.notMeasured.map((n) => n.what)).toContain(
			"unique-name-item",
		);
	});

	test("[R-32b] review-5: partial guide never ranks or judges by item EHP even with R-31 ehpNotMeasuredSet", () => {
		const swappedWeaponUnit = {
			kind: "item",
			slot: "Weapon 1",
			userSlot: "Weapon 1 Swap",
			guide: { name: "G Bow", rarity: "RARE", text: "Rarity: RARE\nG Bow" },
			user: { name: "U Bow", rarity: "RARE", text: "Rarity: RARE\nU Bow" },
			measuredBy: "loop",
			dpsPct: 1.5,
			ehpPct: -40.0,
			setKey: "slotset:Weapon 1+Weapon 2",
			ehpNotMeasured: true,
			ehpNotMeasuredSet: 2 as const,
		} as unknown as ClassifiedUnit;
		const treeRow: Row = {
			key: "node:1234",
			category: "Tree",
			name: "Big Notable",
			dps: 500,
			dpsPercent: 5.0,
			ehp: 0,
			ehpPercent: 0,
			perPoint: 500,
			ehpPerPoint: null,
			zero: false,
		};

		const filtered = applyPartialGuide({
			weaponSetMapping: "identity",
			units: [swappedWeaponUnit],
			rows: [treeRow],
			guideXml: "<PathOfBuilding2><Skills/></PathOfBuilding2>",
			guideFacts: emptyFacts(),
			userFacts: emptyFacts(),
		});

		const u0 = filtered.units[0] as {
			ehpNotMeasured?: boolean;
			ehpNotMeasuredSet?: number;
		};
		expect(u0.ehpNotMeasured).toBe(true);
		expect(u0.ehpNotMeasuredSet).toBeUndefined();

		const compare = basePartialReport({
			weaponSetMapping: "swapped",
			units: filtered.units,
			rows: filtered.rows,
			partialGuide: filtered.partialGuide,
		});
		const full = buildFullReport(compare, version);
		expect(full.rankedDifferences).toHaveLength(2);
		// Tree (+5.0% DPS) must rank above weapon (+1.5% DPS, ignoring -40% EHP)
		expect(full.rankedDifferences[0]?.key).toBe("node:1234");
		expect(full.rankedDifferences[1]?.source).toBe("loop");
		expect(full.rankedDifferences[1]?.verdict).toBe("adopt");
	});

	test("[R-32b] review-6: partial-guide-understated present on JSON units, JSON rows, and MCP rows", () => {
		const weaponLoopUnit = {
			kind: "item",
			slot: "Weapon 1",
			guide: { name: "G Bow", rarity: "RARE", text: "Rarity: RARE\nG Bow" },
			user: { name: "U Bow", rarity: "RARE", text: "Rarity: RARE\nU Bow" },
			measuredBy: "loop",
			dpsPct: 8.5,
			ehpPct: -4.0,
		} as unknown as ClassifiedUnit;
		const weaponCompareUnit = {
			kind: "item",
			slot: "Weapon 2",
			guide: {
				name: "G Quiver",
				rarity: "RARE",
				text: "Rarity: RARE\nG Quiver",
			},
			user: {
				name: "U Quiver",
				rarity: "RARE",
				text: "Rarity: RARE\nU Quiver",
			},
			measuredBy: "compare",
			rowKeys: ["slot:Weapon 2"],
		} as unknown as ClassifiedUnit;
		const weaponRow: Row = {
			key: "slot:Weapon 2",
			category: "Item",
			name: "G Quiver",
			dps: 600,
			dpsPercent: 6.0,
			ehp: -200,
			ehpPercent: -2.0,
			perPoint: null,
			ehpPerPoint: null,
			zero: false,
		};

		const filtered = applyPartialGuide({
			weaponSetMapping: "identity",
			units: [weaponLoopUnit, weaponCompareUnit],
			rows: [weaponRow],
			guideXml: "<PathOfBuilding2><Skills/></PathOfBuilding2>",
			guideFacts: emptyFacts(),
			userFacts: emptyFacts(),
		});

		const compare = basePartialReport({
			units: filtered.units,
			rows: filtered.rows,
			partialGuide: filtered.partialGuide,
		});
		const full = buildFullReport(compare, version);
		const json = JSON.parse(JSON.stringify(reportJson(compare, full))) as {
			units: { slot?: string; flags?: string[] }[];
			rows: { key: string; flags?: string[] }[];
		};
		expect(json.units.find((u) => u.slot === "Weapon 1")?.flags).toContain(
			"partial-guide-understated",
		);
		expect(json.units.find((u) => u.slot === "Weapon 2")?.flags).toContain(
			"partial-guide-understated",
		);
		expect(json.rows.find((r) => r.key === "slot:Weapon 2")?.flags).toContain(
			"partial-guide-understated",
		);

		const sum = JSON.parse(summarize(compare, "r.json")) as {
			rows: { key: string; flags?: string[] }[];
			units: { id: string; flags?: string[] }[];
		};
		expect(sum.rows.find((r) => r.key === "slot:Weapon 2")?.flags).toContain(
			"partial-guide-understated",
		);
		expect(sum.units.find((u) => u.id === "item:Weapon 1")?.flags).toContain(
			"partial-guide-understated",
		);
	});
});
