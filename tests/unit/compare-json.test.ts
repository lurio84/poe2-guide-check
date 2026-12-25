import { describe, expect, test } from "vitest";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { SkillGroupFact } from "../../src/diff/skills-types.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";

// R-17 slice 2, pure Node part: classifying R-07 units against Compare rows. Contract:
// contracts/archive/R-17-json.md (rules in the index contracts/archive/R-17.md). Target test written before the
// implementation.
// src/compare/classify.ts does not exist yet, so it is loaded with a dynamic import inside the
// test (a missing module fails the test at runtime, not `npm run typecheck`).

type Candidate = { category: string; key: string; evaluated: boolean };
type Row = {
	key: string;
	category: string;
	name: string;
	dps: number;
	dpsPercent: number;
	ehp: number;
	ehpPercent: number;
	zero?: boolean;
};
type Classified = {
	kind: string;
	measuredBy: "compare" | "none";
	rowKeys?: string[];
	reason?: "swap-slot" | "same-name-item" | "group-merged" | "other";
	note?: string;
};
type ClassifyInput = {
	units: DiffUnit[];
	rows: Row[];
	candidates: Candidate[];
	weaponSetMapping: "identity" | "swapped";
	/** The guide's socket groups, so a skill-group unit finds its `group:<index>` (1-based). */
	guideGroups: SkillGroupFact[];
};

const CLASSIFY_TS = "../../src/compare/classify.ts";
// assumed: classify.ts exports `classifyUnits(input)` -> {units, unmappedRows}, units in input
// order, each the R-07 unit's fields plus measuredBy/rowKeys/reason/note (the contract names the
// module, not its export).
const loadClassify = async () =>
	(await import(/* @vite-ignore */ CLASSIFY_TS)) as {
		classifyUnits: (input: ClassifyInput) => {
			units: Classified[];
			unmappedRows: string[];
		};
	};

const item = (name: string): ItemFact => ({
	name,
	rarity: "UNIQUE",
	text: `Rarity: UNIQUE\n${name}`,
});
const row = (key: string, category: string, dps = 0, ehp = 0): Row => ({
	key,
	category,
	name: key,
	dps,
	dpsPercent: dps / 10,
	ehp,
	ehpPercent: ehp / 10,
	...(dps === 0 && ehp === 0 ? { zero: true } : {}),
});
const cand = (key: string, category: string, evaluated = true): Candidate => ({
	key,
	category,
	evaluated,
});
const groupFact = (name: string, support: string): SkillGroupFact => ({
	label: null,
	source: null,
	set1: true,
	set2: true,
	enabled: true,
	gems: [
		{
			skillId: `${name}Player`,
			name,
			support: false,
			enabled: true,
			level: 20,
			corruptLevel: 0,
			quality: 0,
		},
		{
			skillId: `Support${support}Player`,
			name: support,
			support: true,
			enabled: true,
			level: 1,
			corruptLevel: 0,
			quality: 0,
		},
	],
});
const frost = groupFact("Frostbolt", "Deliberation");
const mark = groupFact("FreezingMark", "EternalMark");
const blink = groupFact("Blink", "Rush");

const units: DiffUnit[] = [
	// 0 tree add of two passives -> asked of the loop (R-08-path), not answered here
	{
		kind: "tree",
		op: "add",
		target: 2,
		name: "Notable",
		nodes: [1, 2],
		shared: [],
		orphans: [],
	},
	// 1 tree add whose only node Compare skips (empty modKey) -> other / not evaluated
	{
		kind: "tree",
		op: "add",
		target: null,
		name: "",
		nodes: [3],
		shared: [],
		orphans: [],
	},
	// 2 tree remove -> other / removal
	{
		kind: "tree",
		op: "remove",
		target: 9,
		name: "Gone",
		nodes: [9],
		shared: [],
		orphans: [],
	},
	// 3 same-name item -> same-name-item
	{
		kind: "item",
		slot: "Helmet",
		user: item("Crown"),
		guide: item("Crown"),
		sameName: true,
	},
	// 4 Swap slot under identity -> swap-slot
	{
		kind: "item",
		slot: "Weapon 1 Swap",
		user: null,
		guide: item("Bow"),
		sameName: false,
	},
	// 5 base slot -> compare slot: row
	{
		kind: "item",
		slot: "Gloves",
		user: item("A"),
		guide: item("B"),
		sameName: false,
	},
	// 6 jewel -> compare jewel: row
	{
		kind: "jewel",
		nodeId: 7960,
		user: item("J1"),
		guide: item("J2"),
		sameName: false,
	},
	// 7 skill-group add (guide group 2) -> compare group: row
	{
		kind: "skill-group",
		op: "add",
		key: "FreezingMarkPlayer",
		name: "FreezingMark",
		occurrence: 1,
		guide: mark,
		user: null,
	},
	// 8 skill-group remove -> other / removal
	{
		kind: "skill-group",
		op: "remove",
		key: "BlinkPlayer",
		name: "Blink",
		occurrence: 1,
		guide: null,
		user: blink,
	},
	// 9 support in a paired group -> group-merged
	{
		kind: "support",
		op: "add",
		groupKey: "FrostboltPlayer",
		groupOccurrence: 1,
		gemKey: "SupportColdPenetrationPlayer",
		name: "Cold Penetration",
		occurrence: 1,
		guide: null,
		user: null,
	},
	// 10 gem level in a paired group -> group-merged
	{
		kind: "gem-level",
		groupKey: "FrostboltPlayer",
		groupOccurrence: 1,
		gemKey: "FrostboltPlayer",
		name: "Frostbolt",
		occurrence: 1,
		causes: ["level"],
		guide: { level: 20, corruptLevel: 0, effectiveLevel: 20, quality: 0 },
		user: { level: 18, corruptLevel: 0, effectiveLevel: 18, quality: 0 },
	},
	// 11 config with a row -> compare config: row
	{
		kind: "config",
		key: "conditionEnemyBlinded",
		type: "check",
		guide: null,
		user: true,
		default: null,
	},
	// 12 config Compare does not list -> other / not evaluated
	{
		kind: "config",
		key: "questFoo",
		type: "list",
		guide: "a",
		user: "b",
		default: null,
	},
];
const rows: Row[] = [
	row("node:2", "Tree"), // zero row still measures
	row("slot:Gloves", "Item", -600, 120),
	row("slot:Weapon 1", "Item", 50),
	row("jewel:7960", "Item", 70),
	row("group:2", "Skill gem", 500),
	row("config:conditionEnemyBlinded", "Config", 0, 300),
	row("support:1:Cold Mastery", "Support gem", 300), // no unit claims it
];
const candidates: Candidate[] = [
	cand("node:1", "Tree"),
	cand("node:2", "Tree"),
	cand("node:3", "Tree", false),
	...rows
		.filter((r) => !r.key.startsWith("node:"))
		.map((r) => cand(r.key, r.category)),
];
const guideGroups = [frost, mark];

describe("compare unit classification on synthetic facts (R-17 slice 2)", () => {
	test("[R-17] unit classification table on synthetic facts and rows (one case per reason)", async () => {
		const { classifyUnits } = await loadClassify();
		const r = classifyUnits({
			units,
			rows,
			candidates,
			weaponSetMapping: "identity",
			guideGroups,
		});
		const brief = r.units.map((u) => ({
			measuredBy: u.measuredBy,
			...(u.rowKeys ? { rowKeys: u.rowKeys } : {}),
			...(u.reason ? { reason: u.reason } : {}),
			...(u.note ? { note: u.note } : {}),
		}));
		expect(brief).toEqual([
			{ measuredBy: "none", reason: "other", note: "not evaluated" },
			{ measuredBy: "none", reason: "other", note: "not evaluated" },
			{ measuredBy: "none", reason: "other", note: "removal" },
			{ measuredBy: "none", reason: "same-name-item" },
			{ measuredBy: "none", reason: "swap-slot" },
			{ measuredBy: "compare", rowKeys: ["slot:Gloves"] },
			{ measuredBy: "compare", rowKeys: ["jewel:7960"] },
			{ measuredBy: "compare", rowKeys: ["group:2"] },
			{ measuredBy: "none", reason: "other", note: "removal" },
			{ measuredBy: "none", reason: "group-merged" },
			{ measuredBy: "none", reason: "group-merged" },
			{ measuredBy: "compare", rowKeys: ["config:conditionEnemyBlinded"] },
			{ measuredBy: "none", reason: "other", note: "not evaluated" },
		]);
		// A path of one passive keeps its (zero) row, which still measures it.
		const alone = classifyUnits({
			units: [{ ...(units[0] as DiffUnit), nodes: [2] } as DiffUnit],
			rows,
			candidates,
			weaponSetMapping: "identity",
			guideGroups,
		});
		expect(alone.units[0]).toMatchObject({
			measuredBy: "compare",
			rowKeys: ["node:2"],
		});
		// slot:Weapon 1 has no unit here, so it is unmapped alongside the support row.
		expect([...r.unmappedRows].sort()).toEqual([
			"slot:Weapon 1",
			"support:1:Cold Mastery",
		]);

		// Swapped mapping: any weapon slot, Swap or not, is swap-slot.
		const weapon: DiffUnit = {
			kind: "item",
			slot: "Weapon 1",
			userSlot: "Weapon 1 Swap",
			user: item("Bow"),
			guide: item("Staff"),
			sameName: false,
		};
		const s = classifyUnits({
			units: [weapon],
			rows,
			candidates,
			weaponSetMapping: "swapped",
			guideGroups,
		});
		expect(s.units[0]).toMatchObject({
			measuredBy: "none",
			reason: "swap-slot",
		});
	});

	test("[R-17] review round 2: toggle and ambiguous units are not measured", async () => {
		const { classifyUnits } = await import("../../src/compare/classify.ts");
		const toggledUser: SkillGroupFact = { ...mark, enabled: false };
		const r2Units: DiffUnit[] = [
			// Rule 1: skill-group toggle must not claim group:2
			{
				kind: "skill-group",
				op: "toggle",
				key: "FreezingMarkPlayer",
				name: "FreezingMark",
				occurrence: 1,
				guide: mark,
				user: toggledUser,
			},
			// Rule 3a: candidate row with ambiguous: true
			{
				kind: "jewel",
				nodeId: 7960,
				user: item("J1"),
				guide: item("J2"),
				sameName: false,
			},
			// Rule 3b: unit whose key appears in a row's ambiguousKeys
			{
				kind: "jewel",
				nodeId: 7961,
				user: item("J3"),
				guide: item("J4"),
				sameName: false,
			},
		];
		const r2Rows = [
			row("group:2", "Skill gem", 500),
			{ ...row("jewel:7960", "Item", 0, 0), zero: false, ambiguous: true },
			{
				...row("ambiguous:dps:Item:J4#1", "Item", 70, 0),
				ambiguousKeys: ["jewel:7960", "jewel:7961"],
			},
		];
		const res = classifyUnits({
			units: r2Units,
			rows: r2Rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
		});
		const brief = res.units.map((u) => ({
			measuredBy: u.measuredBy,
			...("rowKeys" in u && u.rowKeys ? { rowKeys: u.rowKeys } : {}),
			...("reason" in u && u.reason ? { reason: u.reason } : {}),
			...("note" in u && u.note ? { note: u.note } : {}),
		}));
		expect(brief).toEqual([
			{ measuredBy: "none", reason: "other", note: "not evaluated" },
			{ measuredBy: "none", reason: "other", note: "ambiguous" },
			{ measuredBy: "none", reason: "other", note: "ambiguous" },
		]);
		expect(res.unmappedRows).toContain("group:2");
	});
});
