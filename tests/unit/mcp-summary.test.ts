import { describe, expect, test } from "vitest";
import type { CompareBasis, DpsStat, Row } from "../../src/compare/types.ts";

// R-12 slice 2, pure Node part: fixed-schema summary budgeting & determinism.
// Contract: contracts/archive/R-12-summary.md (report shape from src/compare/types.ts).
// Target tests written before the implementation.

type Reason = "swap-slot" | "same-name-item" | "group-merged" | "other";
type ItemSide = {
	name: string;
	rarity: string;
	text: string;
};
type ReportUnit = {
	kind: string;
	op?: string;
	slot?: string;
	name?: string;
	target?: number | null;
	nodes?: number[];
	shared?: number[];
	orphans?: number[];
	guide?: ItemSide | null;
	user?: ItemSide | null;
	sameName?: boolean;
	measuredBy: "compare" | "none";
	rowKeys?: string[];
	reason?: Reason;
	note?: string;
};
type MainSkill = {
	group: number;
	gem: string;
	CombinedDPS: number;
	FullDPS: number;
	TotalDPS: number;
};
type ConfigEntry = {
	key: string;
	label: string;
	guide: unknown;
	user: unknown;
	setBy: "guide" | "user" | "both";
	same: boolean;
};
type Report = {
	basis: CompareBasis;
	dpsStat: DpsStat;
	weaponSetMapping: "identity" | "swapped";
	mainSkill: { guide: MainSkill; user: MainSkill };
	dpsComparable: boolean;
	config: ConfigEntry[];
	units: ReportUnit[];
	rows: Row[];
	unmappedRows: string[];
};

type SummaryRow = {
	key: string;
	name: string;
	category: string;
	dpsPct: number;
	ehpPct: number;
};

type CompactItemSide = {
	name: string;
	base: string;
};

type CompactUnit = {
	id: string;
	kind: string;
	op?: string;
	slot?: string;
	name?: string;
	target?: number | null;
	guide?: CompactItemSide | null;
	user?: CompactItemSide | null;
	measuredBy: "compare" | "none";
	reason?: Reason;
	note?: string;
	rowKeys?: string[];
	nodes?: unknown;
	shared?: unknown;
	orphans?: unknown;
};

type ItemModDiff = {
	guide: string[];
	user: string[];
};

type SummaryJson = {
	basis?: CompareBasis;
	dpsStat?: DpsStat;
	weaponSetMapping?: "identity" | "swapped";
	mainSkill?: { guide: MainSkill; user: MainSkill };
	dpsComparable?: boolean;
	unmappedRows?: string[];
	path?: string;
	rows?: SummaryRow[];
	zeroRows?: string[];
	config?: ConfigEntry[];
	units?: CompactUnit[];
	itemMods?: Record<string, ItemModDiff>;
	dropped?: {
		itemModSlots: number;
	};
};

const SUMMARY_TS = "../../src/mcp/summary.ts";
const loadSummary = async () =>
	(await import(/* @vite-ignore */ SUMMARY_TS)) as {
		summarize: (report: Report, path: string) => string;
	};

const makeRow = (
	key: string,
	dpsPercent: number,
	ehpPercent: number,
	zero = false,
): Row => ({
	key,
	category: "Tree",
	name: `Node ${key}`,
	dps: zero ? 0 : dpsPercent * 100,
	dpsPercent: zero ? 0 : dpsPercent,
	ehp: zero ? 0 : ehpPercent * 100,
	ehpPercent: zero ? 0 : ehpPercent,
	perPoint: zero ? null : dpsPercent * 100,
	ehpPerPoint: zero ? null : ehpPercent * 100,
	zero,
});

const baseReport = (
	rows: Row[],
	units: ReportUnit[] = [],
	config: ConfigEntry[] = [],
	unmappedRows: string[] = [],
): Report => ({
	basis: {
		config: "each build's own active set",
		preset: "none",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: {
		guide: {
			group: 1,
			gem: "Frostbolt",
			CombinedDPS: 10000,
			FullDPS: 0,
			TotalDPS: 10000,
		},
		user: {
			group: 1,
			gem: "Frostbolt",
			CombinedDPS: 8000,
			FullDPS: 0,
			TotalDPS: 8000,
		},
	},
	dpsComparable: true,
	config,
	units,
	rows,
	unmappedRows,
});

const smallReport = baseReport(
	[makeRow("node:1", 5.5, 1.2), makeRow("node:2", 0, 0, true)],
	[
		{
			kind: "tree",
			op: "add",
			name: "Notable A",
			measuredBy: "compare",
			rowKeys: ["node:1"],
		},
		{
			kind: "item",
			slot: "Helmet",
			measuredBy: "none",
			reason: "same-name-item",
		},
	],
	[
		{
			key: "conditionEnemyBlinded",
			label: "Enemy is Blinded",
			guide: null,
			user: true,
			setBy: "user",
			same: false,
		},
	],
);

const buildBigReport = (): {
	report: Report;
	zeroCount: number;
	nonZeroRows: Row[];
} => {
	const zeroCount = 12;
	const zeroRows: Row[] = Array.from({ length: zeroCount }, (_, i) =>
		makeRow(`node:zero_${String(i).padStart(3, "0")}`, 0, 0, true),
	);
	// 220 non-zero rows with varied impacts (including negative values and a tie on score)
	// so the full JSON easily exceeds 32,000 characters.
	const nonZeroRows: Row[] = [];
	// Tie pair at score 1.5% to verify deterministic key tie-breaking.
	nonZeroRows.push(makeRow("node:tie_b", 1.5, 0));
	nonZeroRows.push(makeRow("node:tie_a", 0, -1.5));
	for (let i = 0; i < 218; i++) {
		const impact = Number(((i + 1) * 0.25).toFixed(2));
		// Alternate sign and DPS vs EHP so sorting must use max(|dpsPercent|, |ehpPercent|).
		const dpsPct = i % 2 === 0 ? impact : 0.01;
		const ehpPct = i % 2 === 0 ? -0.01 : -impact;
		nonZeroRows.push(
			makeRow(`node:nz_${String(i).padStart(3, "0")}`, dpsPct, ehpPct),
		);
	}
	const units: ReportUnit[] = [
		{
			kind: "item",
			slot: "Weapon 1",
			measuredBy: "none",
			reason: "swap-slot",
		},
		{
			kind: "item",
			slot: "Helmet",
			measuredBy: "none",
			reason: "same-name-item",
		},
		{
			kind: "tree",
			op: "remove",
			name: "Old Node",
			measuredBy: "none",
			reason: "other",
			note: "removal",
		},
	];
	return {
		report: baseReport([...zeroRows, ...nonZeroRows], units),
		zeroCount,
		nonZeroRows,
	};
};

const REPORT_PATH = "/tmp/poe2gc/0123456789abcdef.json";

describe("MCP summary budgeting (R-12 slice 2)", () => {
	test("[R-12] summary keeps every nonzero row with rounded percents, sorted by impact", async () => {
		const { summarize } = await loadSummary();
		const rows: Row[] = [
			makeRow("node:zero_a", 0, 0, true),
			makeRow("node:low", 1.24, 0.04),
			makeRow("node:tie_b", 5.04, -1.26),
			makeRow("node:zero_b", 0, 0, true),
			makeRow("node:top_ehp", 2.16, 14.66),
			makeRow("node:tie_a", 0.02, 5.01),
			makeRow("node:top_dps", 18.96, 3.33),
		];
		const config: ConfigEntry[] = [
			{
				key: "conditionEnemyChilled",
				label: "Enemy is Chilled",
				guide: true,
				user: true,
				setBy: "both",
				same: true,
			},
			{
				key: "conditionEnemyBlinded",
				label: "Enemy is Blinded",
				guide: null,
				user: true,
				setBy: "user",
				same: false,
			},
		];
		const report = baseReport(rows, [], config, ["node:unmapped"]);

		const out = summarize(report, REPORT_PATH);
		expect(out.length).toBeLessThanOrEqual(32_000);

		const parsed = JSON.parse(out) as SummaryJson;
		// Step 1: header fields
		expect(parsed.basis).toEqual(report.basis);
		expect(parsed.dpsStat).toBe(report.dpsStat);
		expect(parsed.weaponSetMapping).toBe(report.weaponSetMapping);
		expect(parsed.mainSkill).toEqual(report.mainSkill);
		expect(parsed.dpsComparable).toBe(report.dpsComparable);
		expect(parsed.unmappedRows).toEqual(["node:unmapped"]);
		expect(parsed.path).toBe(REPORT_PATH);

		// Step 2: every nonzero row as {key, name, category, dpsPct, ehpPct}, rounded to 1 decimal,
		// sorted by descending max(dpsPct, ehpPct), ties by ascending key.
		expect(parsed.rows).toEqual([
			{
				key: "node:top_dps",
				name: "Node node:top_dps",
				category: "Tree",
				dpsPct: 19,
				ehpPct: 3.3,
			},
			{
				key: "node:top_ehp",
				name: "Node node:top_ehp",
				category: "Tree",
				dpsPct: 2.2,
				ehpPct: 14.7,
			},
			{
				key: "node:tie_a",
				name: "Node node:tie_a",
				category: "Tree",
				dpsPct: 0,
				ehpPct: 5,
			},
			{
				key: "node:tie_b",
				name: "Node node:tie_b",
				category: "Tree",
				dpsPct: 5,
				ehpPct: -1.3,
			},
			{
				key: "node:low",
				name: "Node node:low",
				category: "Tree",
				dpsPct: 1.2,
				ehpPct: 0,
			},
		]);

		// Step 3: zeroRows contains keys only.
		// assumed: zeroRows preserves report row order.
		expect(parsed.zeroRows).toEqual(["node:zero_a", "node:zero_b"]);

		// Step 4: config keeps only entries with same: false.
		expect(parsed.config).toEqual([config[1]]);
	});

	test("[R-12] units are compact with unique deterministic ids", async () => {
		const { summarize } = await loadSummary();
		const units: ReportUnit[] = [
			{
				kind: "tree",
				op: "add",
				target: 1001,
				name: "Notable A",
				nodes: [100, 101, 1001],
				shared: [100],
				orphans: [],
				measuredBy: "compare",
				rowKeys: ["node:1001"],
			},
			{
				kind: "tree",
				op: "remove",
				target: 1002,
				name: "Notable A",
				nodes: [1002],
				shared: [],
				orphans: [1003],
				measuredBy: "none",
				reason: "other",
				note: "removal",
			},
			{
				kind: "tree",
				op: "add",
				target: 1004,
				name: "Notable A",
				nodes: [1004],
				shared: [],
				orphans: [],
				measuredBy: "compare",
				rowKeys: ["node:1004"],
			},
			{
				kind: "tree",
				op: "add",
				target: 2005,
				nodes: [2005],
				shared: [],
				orphans: [],
				measuredBy: "compare",
				rowKeys: ["node:2005"],
			},
			{
				kind: "item",
				slot: "Helmet",
				guide: {
					name: "Crown of Eyes",
					rarity: "UNIQUE",
					text: "Rarity: UNIQUE\nCrown of Eyes\nHubris Circlet\nUnique ID: g1\n+50 to maximum Energy Shield",
				},
				user: {
					name: "Doom Visage",
					rarity: "RARE",
					text: "Rarity: RARE\nDoom Visage\nIron Circlet\nUnique ID: u1\n+40 to maximum Life",
				},
				sameName: false,
				measuredBy: "compare",
				rowKeys: ["slot:Helmet"],
			},
			{
				kind: "item",
				slot: "Ring 1",
				guide: {
					name: "Lazuli Band",
					rarity: "RARE",
					text: "Rarity: RARE\nLazuli Band\nLazuli Ring\nUnique ID: g2\n+20 to maximum Mana",
				},
				user: null,
				sameName: false,
				measuredBy: "none",
				reason: "swap-slot",
			},
		];
		const report = baseReport(
			[
				makeRow("node:1001", 4, 0),
				makeRow("node:1004", 2, 0),
				makeRow("node:2005", 1, 0),
				makeRow("slot:Helmet", 6, 2),
			],
			units,
		);

		const outA = summarize(report, REPORT_PATH);
		const outB = summarize(report, REPORT_PATH);
		expect(outB).toBe(outA);

		const parsed = JSON.parse(outA) as SummaryJson;
		const compactUnits = parsed.units ?? [];
		expect(compactUnits).toHaveLength(units.length);

		// Deterministic unique ids: <kind>:<slot ?? name ?? target> plus #2, #3 on repeats in R-17 order.
		const ids = compactUnits.map((u) => u.id);
		expect(ids).toEqual([
			"tree:Notable A",
			"tree:Notable A#2",
			"tree:Notable A#3",
			"tree:2005",
			"item:Helmet",
			"item:Ring 1",
		]);
		expect(new Set(ids).size).toBe(ids.length);

		// No nodes/shared/orphans on any compact unit.
		for (const u of compactUnits) {
			expect("nodes" in u).toBe(false);
			expect("shared" in u).toBe(false);
			expect("orphans" in u).toBe(false);
		}

		// Tree units keep op, name/target, measuredBy, rowKeys / reason / note.
		expect(compactUnits[0]).toMatchObject({
			id: "tree:Notable A",
			kind: "tree",
			op: "add",
			name: "Notable A",
			target: 1001,
			measuredBy: "compare",
			rowKeys: ["node:1001"],
		});
		expect(compactUnits[1]).toMatchObject({
			id: "tree:Notable A#2",
			kind: "tree",
			op: "remove",
			name: "Notable A",
			target: 1002,
			reason: "other",
			note: "removal",
		});
		// R-12-slots: a unit nobody measured has no measuredBy.
		expect(compactUnits[1]).not.toHaveProperty("measuredBy");

		// Item sides become {name, base} (no text/rarity).
		expect(compactUnits[4]).toMatchObject({
			id: "item:Helmet",
			kind: "item",
			slot: "Helmet",
			measuredBy: "compare",
			rowKeys: ["slot:Helmet"],
		});
		expect(compactUnits[4]?.guide).toEqual({
			name: "Crown of Eyes",
			base: "Hubris Circlet",
		});
		expect(compactUnits[4]?.user).toEqual({
			name: "Doom Visage",
			base: "Iron Circlet",
		});

		expect(compactUnits[5]?.guide).toEqual({
			name: "Lazuli Band",
			base: "Lazuli Ring",
		});
		// assumed: null item side stays null.
		expect(compactUnits[5]?.user).toBeNull();
	});

	test("[R-12] item mods differing by side fill the remaining budget by row impact and the rest are counted", async () => {
		const { summarize } = await loadSummary();

		// Part A: under budget -> differing mods only, dropped.itemModSlots === 0.
		const smallItemReport = baseReport(
			[makeRow("slot:Helmet", 10, 2)],
			[
				{
					kind: "item",
					slot: "Helmet",
					guide: {
						name: "Guide Helm",
						rarity: "RARE",
						text: [
							"Rarity: RARE",
							"Guide Helm",
							"Iron Circlet",
							"+50 to maximum Life",
							"+12% to Fire Resistance",
							"+20 to Intelligence",
						].join("\n"),
					},
					user: {
						name: "User Helm",
						rarity: "RARE",
						text: [
							"Rarity: RARE",
							"User Helm",
							"Iron Circlet",
							"+50 to maximum Life",
							"+30 to maximum Mana",
						].join("\n"),
					},
					sameName: false,
					measuredBy: "compare",
					rowKeys: ["slot:Helmet"],
				},
			],
		);

		const smallParsed = JSON.parse(
			summarize(smallItemReport, REPORT_PATH),
		) as SummaryJson;
		// assumed: itemMods is keyed by slot name mapping to { guide: string[], user: string[] }.
		expect(smallParsed.itemMods?.Helmet).toEqual({
			guide: ["+12% to Fire Resistance", "+20 to Intelligence"],
			user: ["+30 to maximum Mana"],
		});
		expect(smallParsed.dropped).toEqual({ itemModSlots: 0 });

		// Part B: 20 slots with equal-size mod lists, as long as a real item's, so total itemMods exceeds 32,000 chars,
		// while steps 1-5 stay well under budget. Slots are given in shuffled order with distinct impacts.
		const slotSpecs = [
			{ slot: "Slot01", dps: 6, ehp: 1 },
			{ slot: "Slot02", dps: 24, ehp: 0 },
			{ slot: "Slot03", dps: 2, ehp: 0 },
			{ slot: "Slot04", dps: 1, ehp: 20 },
			{ slot: "Slot05", dps: 12, ehp: 3 },
			{ slot: "Slot06", dps: 0, ehp: 16 },
			{ slot: "Slot07", dps: 4, ehp: 0 },
			{ slot: "Slot08", dps: 18, ehp: 2 },
			{ slot: "Slot09", dps: 8, ehp: 0 },
			{ slot: "Slot10", dps: 0, ehp: 22 },
			{ slot: "Slot11", dps: 10, ehp: 1 },
			{ slot: "Slot12", dps: 14, ehp: 0 },
			{ slot: "Slot13", dps: 5, ehp: 0 },
			{ slot: "Slot14", dps: 28, ehp: 0 },
			{ slot: "Slot15", dps: 0, ehp: 9 },
			{ slot: "Slot16", dps: 3, ehp: 1 },
			{ slot: "Slot17", dps: 26, ehp: 4 },
			{ slot: "Slot18", dps: 7, ehp: 0 },
			{ slot: "Slot19", dps: 2, ehp: 30 },
			{ slot: "Slot20", dps: 11, ehp: 0 },
		];
		const makeMods = (prefix: string, slot: string) =>
			Array.from(
				{ length: 14 },
				(_, i) =>
					`+${i + 10}% increased ${prefix} Elemental Damage on ${slot} mod line ${String(i).padStart(2, "0")}`,
			);

		const rows: Row[] = slotSpecs.map((s) =>
			makeRow(`slot:${s.slot}`, s.dps, s.ehp),
		);
		const units: ReportUnit[] = slotSpecs.map((s) => ({
			kind: "item",
			slot: s.slot,
			guide: {
				name: `Guide ${s.slot}`,
				rarity: "RARE",
				text: [
					"Rarity: RARE",
					`Guide ${s.slot}`,
					"Test Base",
					"+50 to maximum Life",
					...makeMods("Guide", s.slot),
				].join("\n"),
			},
			user: {
				name: `User ${s.slot}`,
				rarity: "RARE",
				text: [
					"Rarity: RARE",
					`User ${s.slot}`,
					"Test Base",
					"+50 to maximum Life",
					...makeMods("User", s.slot),
				].join("\n"),
			},
			sameName: false,
			measuredBy: "compare",
			rowKeys: [`slot:${s.slot}`],
		}));
		const bigItemReport = baseReport(rows, units);

		const out = summarize(bigItemReport, REPORT_PATH);
		expect(out.length).toBeLessThanOrEqual(32_000);

		const parsed = JSON.parse(out) as SummaryJson;
		// Every nonzero row still survives.
		expect(parsed.rows).toHaveLength(slotSpecs.length);

		const keptSlots = Object.keys(parsed.itemMods ?? {});
		const droppedCount = parsed.dropped?.itemModSlots ?? -1;
		expect(keptSlots.length).toBeGreaterThan(0);
		expect(droppedCount).toBeGreaterThan(0);
		expect(keptSlots.length + droppedCount).toBe(slotSpecs.length);

		// Kept slots must be the exact highest-impact prefix in descending row impact order.
		const expectedOrder = [...slotSpecs]
			.sort((a, b) => Math.max(b.dps, b.ehp) - Math.max(a.dps, a.ehp))
			.map((s) => s.slot);
		expect(keptSlots).toEqual(expectedOrder.slice(0, keptSlots.length));
	});

	test("[R-12] metadata lines never appear in itemMods", async () => {
		const { summarize } = await loadSummary();
		const report = baseReport(
			[makeRow("slot:Body Armour", 12, 8)],
			[
				{
					kind: "item",
					slot: "Body Armour",
					guide: {
						name: "Viper Shell",
						rarity: "RARE",
						text: [
							"Rarity: RARE",
							"Viper Shell",
							"Vaal Regalia",
							"Unique ID: guide-uid-111",
							"Item Level: 84",
							"Quality: 20",
							"Sockets: S S",
							"LevelReq: 72",
							"Implicits: 1",
							"+25 to maximum Energy Shield",
							"+90 to maximum Life",
							"+40% to Cold Resistance",
						].join("\n"),
					},
					user: {
						name: "Cloak of Defiance",
						rarity: "UNIQUE",
						text: [
							"Rarity: UNIQUE",
							"Cloak of Defiance",
							"Lacquered Garb",
							"Unique ID: user-uid-222",
							"Item Level: 76",
							"Quality: 10",
							"Sockets: S",
							"LevelReq: 60",
							"Implicits: 0",
							"+100 to maximum Mana",
							"+90 to maximum Life",
						].join("\n"),
					},
					sameName: false,
					measuredBy: "compare",
					rowKeys: ["slot:Body Armour"],
				},
			],
		);

		const parsed = JSON.parse(summarize(report, REPORT_PATH)) as SummaryJson;
		const mods = parsed.itemMods?.["Body Armour"];
		expect(mods).toBeDefined();

		const allLines = [...(mods?.guide ?? []), ...(mods?.user ?? [])];
		const metadataPattern =
			/^(Unique ID|Item Level|Quality|Sockets|LevelReq|Implicits|Rarity)\b/i;
		for (const line of allLines) {
			expect(line).not.toMatch(metadataPattern);
		}
		// assumed: item name/base header lines are not mod lines.
		for (const headerLine of [
			"Viper Shell",
			"Vaal Regalia",
			"Cloak of Defiance",
			"Lacquered Garb",
		]) {
			expect(allLines).not.toContain(headerLine);
		}
		expect(mods?.guide).toEqual([
			"+25 to maximum Energy Shield",
			"+40% to Cold Resistance",
		]);
		expect(mods?.user).toEqual(["+100 to maximum Mana"]);
	});

	test("[R-12] rows alone over the budget: the smallest changes go and are counted", async () => {
		const { summarize } = await loadSummary();

		// 500 nonzero rows with long names push step 2 alone well past 32,000 chars.
		const overflowRows: Row[] = Array.from({ length: 500 }, (_, i) => ({
			...makeRow(
				`node:overflow_${String(i).padStart(4, "0")}`,
				(i % 20) + 1,
				(i % 10) + 0.5,
			),
			name: `Very Long Notable Passive Skill Name For Budget Overflow ${String(i).padStart(4, "0")}`,
		}));
		const overflowReport = baseReport(overflowRows);

		const out = summarize(overflowReport, REPORT_PATH);
		expect(out.length).toBeLessThanOrEqual(32_000);
		const parsed = JSON.parse(out) as SummaryJson & {
			dropped: { rows: number };
		};
		const kept = new Set(parsed.rows?.map((r) => r.key));
		expect(kept.size).toBeGreaterThan(100);
		expect(kept.size + parsed.dropped.rows).toBe(overflowRows.length);
		const size = (r: Row) => Math.max(r.dpsPercent, r.ehpPercent);
		const least = Math.min(
			...overflowRows.filter((r) => kept.has(r.key)).map(size),
		);
		for (const r of overflowRows.filter((x) => !kept.has(x.key)))
			expect(size(r)).toBeLessThanOrEqual(least);
	});

	test("[R-12] summary is deterministic", async () => {
		const { summarize } = await loadSummary();
		const { report: bigReport } = buildBigReport();

		const smallA = summarize(smallReport, REPORT_PATH);
		const smallB = summarize(smallReport, REPORT_PATH);
		expect(smallB).toBe(smallA);

		const bigA = summarize(bigReport, REPORT_PATH);
		const bigB = summarize(bigReport, REPORT_PATH);
		expect(bigB).toBe(bigA);
	});

	test("[R-12] compacts verbose setKeys and redundant unit fields when steps 1-5 overflow budget", async () => {
		const { summarize } = await import("../../src/mcp/summary.ts");
		const nonZeroRows: Row[] = Array.from({ length: 40 }, (_, i) =>
			makeRow(
				i < 10 ? `slot:Slot${String(i).padStart(2, "0")}` : `node:${1000 + i}`,
				(40 - i) * 1.2,
				i % 3 === 0 ? -5.5 : 2.1,
			),
		);
		const zeroRows: Row[] = Array.from({ length: 30 }, (_, i) =>
			makeRow(`node:zero_${i}`, 0, 0, true),
		);
		const config: ConfigEntry[] = Array.from({ length: 14 }, (_, i) => ({
			key: `conditionSyntheticFlag${i}`,
			label: `Synthetic condition flag number ${i} is active`,
			guide: true,
			user: null,
			setBy: "guide",
			same: false,
		}));

		const longSetKeyA =
			"gem-set-swap:10:SupportSyntheticAlphaPlayer#1+SupportSyntheticBetaPlayerTwo#1+SupportSyntheticGammaPlayerThree#1+SupportSyntheticDeltaPlayer#1->SupportSyntheticEpsilonPlayer#1+SupportSyntheticZetaPlayer#1+SupportSyntheticEtaPlayerTwo#1+SupportSyntheticThetaPlayer#1";
		const longSetKeyB =
			"gem-set-swap:6:SupportSyntheticIotaPlayer#1+SupportSyntheticKappaPlayerTwo#1->SupportSyntheticLambdaPlayer#1+SupportSyntheticMuPlayerTwo#1+SupportSyntheticNuPlayer#1";

		const units = [
			// 8 coupled supports sharing longSetKeyA + 5 sharing longSetKeyB + 11 other supports
			...Array.from({ length: 8 }, (_, i) => ({
				kind: "support",
				op: i < 4 ? "remove" : "add",
				name: `Synthetic Support A${i}`,
				measuredBy: "loop" as const,
				dpsPct: 12.4,
				ehpPct: 0,
				setKey: longSetKeyA,
			})),
			...Array.from({ length: 5 }, (_, i) => ({
				kind: "support",
				op: i < 2 ? "remove" : "add",
				name: `Synthetic Support B${i}`,
				measuredBy: "loop" as const,
				dpsPct: 1.5,
				ehpPct: 0,
				setKey: longSetKeyB,
			})),
			...Array.from({ length: 11 }, (_, i) => ({
				kind: "support",
				op: "add",
				name: `Synthetic Support C${i}`,
				measuredBy: "loop" as const,
				dpsPct: 0,
				ehpPct: 0,
				outsideMetric: true as const,
			})),
			// 35 unmeasured attribute units + 25 unmeasured weapon-set-node units
			...Array.from({ length: 35 }, () => ({
				kind: "attribute",
				op: "add",
				name: "Intelligence",
				measuredBy: "none" as const,
				reason: "other",
				note: "not evaluated",
			})),
			...Array.from({ length: 25 }, (_, i) => ({
				kind: "weapon-set-node",
				name: `Weapon Set Passive ${i}`,
				measuredBy: "none" as const,
				reason: "other",
				note: "not evaluated",
			})),
			// 20 tree units (compare + removal)
			...Array.from({ length: 20 }, (_, i) => ({
				kind: "tree",
				op: i < 10 ? "add" : "remove",
				name: `Synthetic Notable ${i}`,
				target: 2000 + i,
				measuredBy: i < 10 ? ("compare" as const) : ("none" as const),
				...(i < 10
					? { rowKeys: [`node:${1010 + i}`, `node:${1020 + i}`] }
					: { reason: "other", note: "removal" }),
			})),
			// 14 config units with rowKeys === [id]
			...config.map((c) => ({
				kind: "config",
				key: c.key,
				measuredBy: "compare" as const,
				rowKeys: [`config:${c.key}`],
			})),
			// 2 coupled rings with short setKey + 10 item units with differing mods
			{
				kind: "item",
				slot: "Ring 1",
				guide: {
					name: "Guide Ring 1",
					text: "Rarity: RARE\nGuide Ring 1\nSapphire Ring\n+40 to maximum Life",
				},
				user: {
					name: "User Ring 1",
					text: "Rarity: RARE\nUser Ring 1\nSapphire Ring\n+20 to maximum Mana",
				},
				measuredBy: "loop" as const,
				dpsPct: 4.2,
				ehpPct: 1.1,
				setKey: "slotset:Ring 1+Ring 2",
			},
			{
				kind: "item",
				slot: "Ring 2",
				guide: {
					name: "Guide Ring 2",
					text: "Rarity: RARE\nGuide Ring 2\nRuby Ring\n+40 to maximum Life",
				},
				user: {
					name: "User Ring 2",
					text: "Rarity: RARE\nUser Ring 2\nRuby Ring\n+20 to maximum Mana",
				},
				measuredBy: "loop" as const,
				dpsPct: 4.2,
				ehpPct: 1.1,
				setKey: "slotset:Ring 1+Ring 2",
			},
			...Array.from({ length: 10 }, (_, i) => {
				const slot = `Slot${String(i).padStart(2, "0")}`;
				return {
					kind: "item",
					slot,
					guide: {
						name: `Guide Item ${i}`,
						text: `Rarity: RARE\nGuide Item ${i}\nSynthetic Base ${i}\n+${10 + i}% increased Spell Damage\n+${30 + i} to maximum Energy Shield`,
					},
					user: {
						name: `User Item ${i}`,
						text: `Rarity: RARE\nUser Item ${i}\nSynthetic Base ${i}\n+${10 + i} to maximum Life`,
					},
					measuredBy: "compare" as const,
					rowKeys: [`slot:${slot}`],
				};
			}),
			// 16 jewel units
			...Array.from({ length: 16 }, (_, i) => ({
				kind: "jewel",
				nodeId: 5000 + i,
				guide: {
					name: `Guide Jewel ${i}`,
					text: `Rarity: RARE\nGuide Jewel ${i}\nSapphire\n+10% Spell Damage`,
				},
				user: {
					name: `User Jewel ${i}`,
					text: `Rarity: RARE\nUser Jewel ${i}\nSapphire\n+10% Cold Damage`,
				},
				measuredBy: "compare" as const,
				rowKeys: [`jewel:${5000 + i}`],
			})),
		];

		const report = {
			...baseReport([...nonZeroRows, ...zeroRows], [], config),
			units,
		};

		const out = summarize(report, REPORT_PATH);
		expect(out.length).toBeLessThanOrEqual(32_000);
		expect(summarize(report, REPORT_PATH)).toBe(out);

		const parsed = JSON.parse(out) as {
			rows: Array<{ key: string }>;
			zeroRows: string[];
			config: ConfigEntry[];
			units: Array<{ id: string; setKey?: string }>;
			itemMods: Record<string, ItemModDiff>;
			dropped: { itemModSlots: number };
		};

		// Every nonzero row, zeroRow, config entry, and unit survives.
		expect(parsed.rows).toHaveLength(nonZeroRows.length);
		expect(new Set(parsed.rows.map((r) => r.key))).toEqual(
			new Set(nonZeroRows.map((r) => r.key)),
		);
		expect(parsed.zeroRows).toHaveLength(zeroRows.length);
		expect(parsed.config).toHaveLength(config.length);
		expect(parsed.units).toHaveLength(units.length);
		expect(new Set(parsed.units.map((u) => u.id)).size).toBe(units.length);

		// Long setKeys are compacted while preserving grouping; short setKeys stay intact.
		const groupAKeys = new Set(parsed.units.slice(0, 8).map((u) => u.setKey));
		const groupBKeys = new Set(parsed.units.slice(8, 13).map((u) => u.setKey));
		expect(groupAKeys.size).toBe(1);
		expect(groupBKeys.size).toBe(1);
		const [keyA] = groupAKeys;
		const [keyB] = groupBKeys;
		expect(keyA).toBe("gem-set-swap:10");
		expect(keyB).toBe("gem-set-swap:6");

		const ringUnits = parsed.units.filter(
			(u) => u.id === "item:Ring 1" || u.id === "item:Ring 2",
		);
		expect(ringUnits.map((u) => u.setKey)).toEqual([
			"slotset:Ring 1+Ring 2",
			"slotset:Ring 1+Ring 2",
		]);

		// Item mod accounting stays exact.
		expect(
			Object.keys(parsed.itemMods).length + parsed.dropped.itemModSlots,
		).toBe(12);
	});
});
