import { describe, expect, test } from "vitest";
import {
	type ClassifyInput,
	classifyUnits,
	type SlotEntry,
} from "../../src/compare/classify.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	LoopResult,
	MainSkill,
} from "../../src/compare/types.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { activeWeaponSet, userFlagsFor } from "../../src/diff/weaponsets.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";

// R-08-swap (spec/R-08-swap.md), pure Node part: request shape, members, item 6 (inactive mapped
// set -> outsideMetric on exact 0) and item 7 (main skill changed flag on the ranked entry).

const item = (name: string): ItemFact => ({
	name,
	rarity: "RARE",
	text: `Rarity: RARE\n${name}`,
});
const KEY = "slotset:Weapon 1+Weapon 2";

const weaponUnits: DiffUnit[] = [
	{
		kind: "item",
		slot: "Weapon 1",
		userSlot: "Weapon 1 Swap",
		user: item("Bow"),
		guide: item("Staff"),
		sameName: false,
	},
	{
		kind: "item",
		slot: "Weapon 1 Swap",
		userSlot: "Weapon 1",
		user: item("Wand"),
		guide: item("Utility Staff"),
		sameName: false,
	},
];
// Guide: two-handed staff, empty off-hand (Weapon 2 has no unit: the user's mapped slot is empty too).
const guideSlots: SlotEntry[] = [
	{ slot: "Weapon 1", item: item("Staff") },
	{ slot: "Weapon 2", item: null },
	{ slot: "Weapon 1 Swap", item: item("Utility Staff") },
	{ slot: "Weapon 2 Swap", item: null },
];

const base = (extra: Partial<ClassifyInput> = {}): ClassifyInput => ({
	units: weaponUnits,
	rows: [],
	weaponSetMapping: "swapped",
	userFlags: userFlagsFor("swapped", false),
	guideGroups: [],
	guideSlots,
	guideActiveWeaponSet: 1,
	userActiveWeaponSet: 2,
	...extra,
});

const main = (gem: string): MainSkill => ({
	group: 1,
	gem,
	CombinedDPS: 1,
	FullDPS: 0,
	TotalDPS: 1,
	minion: null,
});

function report(units: ClassifiedUnit[]): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "none",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "swapped",
		mainSkill: { guide: main("Comet"), user: main("Comet") },
		dpsComparable: true,
		config: [],
		units,
		rows: [],
		unmappedRows: [],
	};
}

describe("R-08-swap classify", () => {
	test("[R-08-swap] activeWeaponSet reads useSecondWeaponSet on <Items>", () => {
		expect(
			activeWeaponSet('<Items activeItemSet="1" useSecondWeaponSet="true">'),
		).toBe(2);
		expect(activeWeaponSet('<Items useSecondWeaponSet="false">')).toBe(1);
		expect(activeWeaponSet("<Items>")).toBe(1);
		// Fix round 1 item 3: single quotes; comments and Notes text before the real element.
		expect(activeWeaponSet("<Items useSecondWeaponSet='true'>")).toBe(2);
		expect(
			activeWeaponSet(
				'<!-- <Items useSecondWeaponSet="true"> --><Items useSecondWeaponSet="false">',
			),
		).toBe(1);
		expect(
			activeWeaponSet(
				'<Notes>paste <Items useSecondWeaponSet="true"> here</Notes><Items activeItemSet="1">',
			),
		).toBe(1);
		expect(
			activeWeaponSet(
				'<Notes><Items useSecondWeaponSet="false"></Notes><Items useSecondWeaponSet="true">',
			),
		).toBe(2);
		expect(activeWeaponSet('<ItemSet useSecondWeaponSet="true"><Items>')).toBe(
			1,
		);
	});

	test("[R-08-swap] one slotset request on the mapped user slots, empty off-hand included; swap-slot until measured", () => {
		const r = classifyUnits(base());
		expect(r.loopRequests).toEqual([
			{
				id: KEY,
				kind: "slotset",
				slots: ["Weapon 1 Swap", "Weapon 2 Swap"],
				guideTexts: [item("Staff").text, false],
				explicitEmpty: true,
				mainSkill: true,
			},
		]);
		expect(r.units[0]).toMatchObject({
			measuredBy: "none",
			reason: "swap-slot",
		});
		// The guide's inactive-set weapon stays out of scope.
		expect(r.units[1]).toMatchObject({
			measuredBy: "none",
			reason: "swap-slot",
		});
	});

	test("[R-08-swap] guide active set 2: the Swap pair are the members", () => {
		const r = classifyUnits(
			base({ guideActiveWeaponSet: 2, userActiveWeaponSet: 1 }),
		);
		expect(r.loopRequests[0]).toMatchObject({
			id: "slotset:Weapon 1 Swap+Weapon 2 Swap",
			slots: ["Weapon 1", "Weapon 2"],
		});
		expect(r.units[0]).toMatchObject({ reason: "swap-slot" });
	});

	test("[R-08-swap] identity mapping or no active-set input: no weapon slotset", () => {
		expect(
			classifyUnits(base({ weaponSetMapping: "identity" })).loopRequests,
		).toEqual([]);
		expect(
			classifyUnits(base({ guideActiveWeaponSet: undefined })).loopRequests,
		).toEqual([]);
	});

	test("[R-08-swap] measured: loop member with setKey, no rowKeys; main skill change is flagged once", () => {
		const loopResults: LoopResult[] = [
			{
				id: KEY,
				dpsPct: -28.9,
				ehpPct: -15.9,
				mainSkillBefore: { gem: "Comet", minion: null },
				mainSkillAfter: { gem: "Spellslinger", minion: null },
			},
		];
		const r = classifyUnits(base({ loopResults }));
		expect(r.units[0]).toMatchObject({
			measuredBy: "loop",
			dpsPct: -28.9,
			ehpPct: -15.9,
			setKey: KEY,
			mainSkillChange: { before: "Comet", after: "Spellslinger" },
		});
		expect(r.units[0]).not.toHaveProperty("rowKeys");
		expect(r.units[0]).not.toHaveProperty("outsideMetric");
		const ranked = buildRankedDifferences(report(r.units));
		const entry = ranked.find((e) => e.flags.includes(KEY));
		expect(entry?.flags).toContain("main skill changed: Comet -> Spellslinger");
	});

	test("[R-08-swap] same gem, group index aside: no flag; a minion change is flagged", () => {
		const same = classifyUnits(
			base({
				loopResults: [
					{
						id: KEY,
						dpsPct: -15,
						ehpPct: 25,
						mainSkillBefore: { gem: "Frostbolt", minion: null },
						mainSkillAfter: { gem: "Frostbolt", minion: null },
					},
				],
			}),
		);
		expect(same.units[0]).not.toHaveProperty("mainSkillChange");
		const minion = classifyUnits(
			base({
				loopResults: [
					{
						id: KEY,
						dpsPct: -15,
						ehpPct: 25,
						mainSkillBefore: { gem: "Unearth", minion: "Bone Crawler" },
						mainSkillAfter: { gem: "Unearth", minion: null },
					},
				],
			}),
		);
		expect(minion.units[0]).toMatchObject({
			mainSkillChange: {
				before: "Unearth (Bone Crawler)",
				after: "Unearth",
			},
		});
	});

	test("[R-08-swap] user active set is not the mapped counterpart: exact 0 is outsideMetric", () => {
		const zero: LoopResult[] = [{ id: KEY, dpsPct: 0, ehpPct: 0 }];
		const inactive = classifyUnits(
			base({ userActiveWeaponSet: 1, loopResults: zero }),
		);
		expect(inactive.units[0]).toMatchObject({
			measuredBy: "loop",
			outsideMetric: true,
		});
		const active = classifyUnits(base({ loopResults: zero }));
		expect(active.units[0]).not.toHaveProperty("outsideMetric");
		const nonzero = classifyUnits(
			base({
				userActiveWeaponSet: 1,
				loopResults: [{ id: KEY, dpsPct: 0, ehpPct: 1 }],
			}),
		);
		expect(nonzero.units[0]).not.toHaveProperty("outsideMetric");
	});

	test("[R-08-swap] fix 2: missing guideSlots, guide slot entry or userActiveWeaponSet: no slotset, swap-slot", () => {
		for (const extra of [
			{ guideSlots: undefined },
			{ userActiveWeaponSet: undefined },
			{ guideSlots: guideSlots.filter((s) => s.slot !== "Weapon 2") },
		] as Partial<ClassifyInput>[]) {
			const r = classifyUnits(base(extra));
			expect(r.loopRequests).toEqual([]);
			expect(r.units[0]).toMatchObject({
				measuredBy: "none",
				reason: "swap-slot",
			});
		}
	});

	test("[R-08-swap] fix 4: an empty minion name equals no minion (no 'X -> X' flag)", () => {
		const r = classifyUnits(
			base({
				loopResults: [
					{
						id: KEY,
						dpsPct: -15,
						ehpPct: 25,
						mainSkillBefore: { gem: "Frostbolt", minion: "" },
						mainSkillAfter: { gem: "Frostbolt", minion: null },
					},
				],
			}),
		);
		expect(r.units[0]).not.toHaveProperty("mainSkillChange");
	});

	test("[R-08-swap] fix 5: a main skill change with deltas rounding to 0.0 % still ranks with its flag", () => {
		const r = classifyUnits(
			base({
				loopResults: [
					{
						id: KEY,
						dpsPct: 0.01,
						ehpPct: -0.02,
						mainSkillBefore: { gem: "Comet", minion: null },
						mainSkillAfter: { gem: "Spellslinger", minion: null },
					},
				],
			}),
		);
		const ranked = buildRankedDifferences(report(r.units));
		const entry = ranked.find((e) => e.flags.includes(KEY));
		expect(entry?.flags).toContain("main skill changed: Comet -> Spellslinger");
		expect(entry?.tag).toContain("main skill changed: Comet -> Spellslinger");
	});
});
