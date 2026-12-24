import { describe, expect, test } from "vitest";
import type { RowLike } from "../../src/compare/classify.ts";
import { classifyUnits } from "../../src/compare/classify.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";

// R-08-loop-items (contracts/R-08-loop-items.md): pure Node unit classification for Kalandra's Touch
// slotsets and ambiguous same-name rings.

const item = (name: string, extra = ""): ItemFact => ({
	name,
	rarity: "UNIQUE",
	text: `Rarity: UNIQUE\n${name}\nRing${extra ? `\n${extra}` : ""}`,
});

const row = (key: string, dpsPercent: number, ehpPercent: number): RowLike => ({
	key,
	category: "Item",
	name: key,
	dps: dpsPercent * 10,
	dpsPercent,
	ehp: ehpPercent * 10,
	ehpPercent,
	zero: dpsPercent === 0 && ehpPercent === 0,
});

describe("R-08 loop item classification", () => {
	// Ring 2 against PoB's own numbers: tests/engine/item-row-gaps.test.ts.
	test.each(["Ring 1", "Ring 2"])(
		"[R-08-empty-ring] a guide with nothing in %s is sent as `false`, not as a null Lua would drop",
		(empty) => {
			const units = ["Ring 1", "Ring 2"].map(
				(slot): DiffUnit => ({
					kind: "item",
					slot,
					user: item(slot === "Ring 1" ? "Praxis" : "Kalandra's Touch"),
					guide: slot === empty ? null : item("Dream Fragments"),
					sameName: false,
				}),
			);
			const text = item("Dream Fragments").text;
			expect(
				classifyUnits({
					units,
					rows: [],
					weaponSetMapping: "identity",
					userFlags: userFlagsFor("identity", false),
					guideGroups: [],
				}).loopRequests,
			).toEqual([
				{
					id: "slotset:Ring 1+Ring 2",
					kind: "slotset",
					slots: ["Ring 1", "Ring 2"],
					guideTexts: empty === "Ring 1" ? [false, text] : [text, false],
					explicitEmpty: true,
				},
			]);
		},
	);

	test("[R-08] a Kalandra ring pair becomes one slotset unit", () => {
		const guideR1 = item("Dream Fragments", "+20% to Cold Resistance");
		const guideR2 = item("Ming's Heart", "+40% to Chaos Resistance");
		const userR1 = item("Praxis", "+10 to maximum Mana");
		const userR2 = item("Kalandra's Touch", "Reflects your other Ring");

		const units: DiffUnit[] = [
			{
				kind: "item",
				slot: "Ring 1",
				user: userR1,
				guide: guideR1,
				sameName: false,
			},
			{
				kind: "item",
				slot: "Ring 2",
				user: userR2,
				guide: guideR2,
				sameName: false,
			},
		];
		const rows: RowLike[] = [
			row("slot:Ring 1", 5, 1),
			row("slot:Ring 2", -2, 4),
		];

		const planned = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
		}) as ReturnType<typeof classifyUnits> & {
			loopRequests?: Array<{
				id: string;
				kind: string;
				slots?: string[];
				guideTexts?: (string | null)[];
			}>;
		};

		expect(planned.loopRequests).toEqual([
			{
				id: "slotset:Ring 1+Ring 2",
				kind: "slotset",
				slots: ["Ring 1", "Ring 2"],
				guideTexts: [guideR1.text, guideR2.text],
			},
		]);
		expect(planned.unmappedRows).toEqual([]);

		const applied = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			loopResults: [{ id: "slotset:Ring 1+Ring 2", dpsPct: 12.5, ehpPct: 3.4 }],
		} as Parameters<typeof classifyUnits>[0]);

		for (const u of applied.units) {
			expect(u).toMatchObject({
				measuredBy: "loop",
				dpsPct: 12.5,
				ehpPct: 3.4,
				setKey: "slotset:Ring 1+Ring 2",
			});
		}
		expect(applied.unmappedRows).toEqual([]);
	});

	test("[R-08] same-name ring in the other slot is ambiguous-replacement", () => {
		const guideR1 = item("Dream Fragments", "+25% to Cold Resistance");
		const userR1 = item("Dream Fragments", "+15% to Cold Resistance");
		const guideR2 = item("Ming's Heart", "+40% to Chaos Resistance");
		const userR2 = item("Dream Fragments", "+18% to Cold Resistance");

		const units: DiffUnit[] = [
			{
				kind: "item",
				slot: "Ring 1",
				user: userR1,
				guide: guideR1,
				sameName: true,
			},
			{
				kind: "item",
				slot: "Ring 2",
				user: userR2,
				guide: guideR2,
				sameName: false,
			},
		];
		const rows: RowLike[] = [row("slot:Ring 2", 8, 2)];

		const res = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
		}) as ReturnType<typeof classifyUnits> & {
			loopRequests?: Array<{ id: string }>;
		};

		expect(res.units[0]).toMatchObject({
			measuredBy: "none",
			reason: "ambiguous-replacement",
		});
		expect(res.units[1]).toMatchObject({
			measuredBy: "compare",
			rowKeys: ["slot:Ring 2"],
		});
		expect(res.loopRequests ?? []).toEqual([]);
		expect(res.unmappedRows).toEqual([]);
	});

	test("[R-08] guide ring whose name sits in the user's other ring slot is ambiguous-replacement", () => {
		const guideR1 = item("Dream Fragments", "+25% to Cold Resistance");
		const userR1 = item("Praxis", "+10 to maximum Mana");
		const guideR2 = item("Ming's Heart", "+40% to Chaos Resistance");
		const userR2 = item("Dream Fragments", "+18% to Cold Resistance");

		const units: DiffUnit[] = [
			{
				kind: "item",
				slot: "Ring 1",
				user: userR1,
				guide: guideR1,
				sameName: false,
			},
			{
				kind: "item",
				slot: "Ring 2",
				user: userR2,
				guide: guideR2,
				sameName: false,
			},
		];
		const rows: RowLike[] = [
			row("slot:Ring 1", 6, 1),
			row("slot:Ring 2", 4, 2),
		];

		const res = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
		}) as ReturnType<typeof classifyUnits> & {
			loopRequests?: Array<{ id: string }>;
		};

		expect(res.units[0]).toMatchObject({
			measuredBy: "none",
			reason: "ambiguous-replacement",
		});
		expect(res.units[1]).toMatchObject({
			measuredBy: "none",
			reason: "ambiguous-replacement",
		});
		expect(res.loopRequests ?? []).toEqual([]);
		expect(res.unmappedRows).toEqual([]);
	});
});

const gem = (
	skillId: string,
	name: string,
	support: boolean,
	level = 20,
	quality = 0,
): GemFact => ({
	skillId,
	name,
	support,
	enabled: true,
	level,
	corruptLevel: 0,
	quality,
});

const group = (
	gems: GemFact[],
	source: string | null = null,
): SkillGroupFact => ({
	label: null,
	source,
	set1: true,
	set2: true,
	enabled: true,
	gems,
});

describe("R-08 loop gem classification", () => {
	test("[R-08] 2 guide-only + 1 user-only supports in a paired group form one set-swap loop unit", () => {
		// PR #23 item 2 (R-08-gap-ambiguous) supersedes the old ambiguous-replacement assertion.
		const active = gem("SpiritVesselPlayer", "Spirit Vessel", false);
		const loyalty = gem("SupportLoyaltyPlayer", "Loyalty", true);
		const meatShield = gem("SupportMeatShieldPlayer", "Meat Shield II", true);
		const romira = gem("SupportRomiraPlayer", "Romira's Requital", true);

		const guideGroups = [group([active, loyalty, meatShield])];
		const userGroups = [group([active, romira])];

		const units: DiffUnit[] = [
			{
				kind: "support",
				op: "remove",
				groupKey: "SpiritVesselPlayer",
				groupOccurrence: 1,
				gemKey: "SupportRomiraPlayer",
				name: "Romira's Requital",
				occurrence: 1,
				guide: null,
				user: romira,
			},
			{
				kind: "support",
				op: "add",
				groupKey: "SpiritVesselPlayer",
				groupOccurrence: 1,
				gemKey: "SupportLoyaltyPlayer",
				name: "Loyalty",
				occurrence: 1,
				guide: loyalty,
				user: null,
			},
			{
				kind: "support",
				op: "add",
				groupKey: "SpiritVesselPlayer",
				groupOccurrence: 1,
				gemKey: "SupportMeatShieldPlayer",
				name: "Meat Shield II",
				occurrence: 1,
				guide: meatShield,
				user: null,
			},
		];

		const planned = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
			userGroups,
		});

		expect(planned.loopRequests).toHaveLength(1);
		expect(planned.loopRequests[0]).toMatchObject({
			kind: "gem",
			ops: [
				{
					kind: "gemSupportSetSwap",
					group: 1,
					removes: [{ index: 2, userSkillId: "SupportRomiraPlayer" }],
					adds: [
						{
							guideGroup: 1,
							guideGem: 2,
							guideSkillId: "SupportLoyaltyPlayer",
						},
						{
							guideGroup: 1,
							guideGem: 3,
							guideSkillId: "SupportMeatShieldPlayer",
						},
					],
				},
			],
		});

		const setId = planned.loopRequests[0]?.id ?? "";
		const applied = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
			userGroups,
			loopResults: [{ id: setId, dpsPct: 4.2, ehpPct: 1.1 }],
		});

		for (const u of applied.units) {
			expect(u).toMatchObject({
				measuredBy: "loop",
				dpsPct: 4.2,
				ehpPct: 1.1,
				setKey: setId,
			});
		}
	});

	test("[R-08] granted gems stay none with reason granted", () => {
		const grantedGuide = gem(
			"MirrorOfRefraction",
			"Mirror of Refraction",
			false,
			20,
			0,
		);
		const grantedUser = gem(
			"MirrorOfRefraction",
			"Mirror of Refraction",
			false,
			18,
			0,
		);

		const guideGroups = [group([grantedGuide], "Item:Weapon 1:Atziri's Rule")];
		const userGroups = [group([grantedUser], "Item:Weapon 1:Atziri's Rule")];

		const units: DiffUnit[] = [
			{
				kind: "gem-level",
				groupKey: "MirrorOfRefraction",
				groupOccurrence: 1,
				gemKey: "MirrorOfRefraction",
				name: "Mirror of Refraction",
				occurrence: 1,
				causes: ["level"],
				guide: { level: 20, corruptLevel: 0, effectiveLevel: 20, quality: 0 },
				user: { level: 18, corruptLevel: 0, effectiveLevel: 18, quality: 0 },
			},
		];

		const res = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
			userGroups,
		} as Parameters<typeof classifyUnits>[0]);

		expect(res.units[0]).toMatchObject({
			measuredBy: "none",
			reason: "granted",
		});
		expect(res.loopRequests).toEqual([]);
	});

	test("[R-08] an active gem in a paired group never pairs with a support", () => {
		const mainActive = gem("SparkPlayer", "Spark", false);
		const extraGuideActive = gem("OrbOfStormsPlayer", "Orb of Storms", false);
		const extraUserActive = gem("FrostBombPlayer", "Frost Bomb", false);
		const userSupport = gem("SupportArcaneTempoPlayer", "Arcane Tempo", true);
		const guideSupport = gem(
			"SupportControlledDestructionPlayer",
			"Controlled Destruction",
			true,
		);

		// Case A: 1 guide-only ACTIVE + 1 user-only SUPPORT -> active stays none/other, support stays none/other removal (never a swap).
		const resA = classifyUnits({
			units: [
				{
					kind: "support",
					op: "add",
					groupKey: "SparkPlayer",
					groupOccurrence: 1,
					gemKey: "OrbOfStormsPlayer",
					name: "Orb of Storms",
					occurrence: 1,
					guide: extraGuideActive,
					user: null,
				},
				{
					kind: "support",
					op: "remove",
					groupKey: "SparkPlayer",
					groupOccurrence: 1,
					gemKey: "SupportArcaneTempoPlayer",
					name: "Arcane Tempo",
					occurrence: 1,
					guide: null,
					user: userSupport,
				},
			],
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [group([mainActive, extraGuideActive])],
			userGroups: [group([mainActive, userSupport])],
		});

		expect(resA.units[0]).toMatchObject({
			measuredBy: "none",
			reason: "other",
			note: "active gem in paired group",
		});
		expect(resA.units[1]).toMatchObject({
			measuredBy: "none",
			reason: "other",
			note: "removal",
		});
		expect(resA.loopRequests).toEqual([]);

		// Case B: 1 guide-only SUPPORT + 1 user-only ACTIVE -> support is an add loop unit, active stays none/other (never a swap).
		const resB = classifyUnits({
			units: [
				{
					kind: "support",
					op: "add",
					groupKey: "SparkPlayer",
					groupOccurrence: 1,
					gemKey: "SupportControlledDestructionPlayer",
					name: "Controlled Destruction",
					occurrence: 1,
					guide: guideSupport,
					user: null,
				},
				{
					kind: "support",
					op: "remove",
					groupKey: "SparkPlayer",
					groupOccurrence: 1,
					gemKey: "FrostBombPlayer",
					name: "Frost Bomb",
					occurrence: 1,
					guide: null,
					user: extraUserActive,
				},
			],
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [group([mainActive, guideSupport])],
			userGroups: [group([mainActive, extraUserActive])],
		});

		expect(resB.loopRequests).toHaveLength(1);
		expect(resB.loopRequests[0]).toMatchObject({
			kind: "gem",
			ops: [
				{ kind: "gemAdd", guideSkillId: "SupportControlledDestructionPlayer" },
			],
		});
		expect(resB.units[1]).toMatchObject({
			measuredBy: "none",
			reason: "other",
			note: "active gem in paired group",
		});
	});

	test("[R-08] a loop support unit claims its Compare support row", () => {
		const active = gem("SparkPlayer", "Spark", false);
		const guideSup = gem("SupportColdMasteryPlayer", "Cold Mastery", true);
		const userSup = gem("SupportArcaneTempoPlayer", "Arcane Tempo", true);

		const compareRow: RowLike = {
			key: "support:1:Cold Mastery",
			category: "Support gem",
			name: "Cold Mastery",
			dps: 1200,
			dpsPercent: 11.86,
			ehp: 0,
			ehpPercent: 0,
			zero: false,
		};

		// Add case
		const addRes = classifyUnits({
			units: [
				{
					kind: "support",
					op: "add",
					groupKey: "SparkPlayer",
					groupOccurrence: 1,
					gemKey: "SupportColdMasteryPlayer",
					name: "Cold Mastery",
					occurrence: 1,
					guide: guideSup,
					user: null,
				},
			],
			rows: [compareRow],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [group([active, guideSup])],
			userGroups: [group([active])],
			loopResults: [
				{
					id: "gem-add:1:SupportColdMasteryPlayer#1",
					dpsPct: 11.86,
					ehpPct: 0,
				},
			],
		});

		expect(addRes.units[0]).toMatchObject({
			measuredBy: "loop",
			dpsPct: 11.86,
			ehpPct: 0,
			rowKeys: ["support:1:Cold Mastery"],
		});
		expect(addRes.unmappedRows).toEqual([]);

		// Swap case
		const swapRes = classifyUnits({
			units: [
				{
					kind: "support",
					op: "add",
					groupKey: "SparkPlayer",
					groupOccurrence: 1,
					gemKey: "SupportColdMasteryPlayer",
					name: "Cold Mastery",
					occurrence: 1,
					guide: guideSup,
					user: null,
				},
				{
					kind: "support",
					op: "remove",
					groupKey: "SparkPlayer",
					groupOccurrence: 1,
					gemKey: "SupportArcaneTempoPlayer",
					name: "Arcane Tempo",
					occurrence: 1,
					guide: null,
					user: userSup,
				},
			],
			rows: [compareRow],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [group([active, guideSup])],
			userGroups: [group([active, userSup])],
			loopResults: [
				{
					id: "gem-swap:1:SupportArcaneTempoPlayer#1->SupportColdMasteryPlayer#1",
					dpsPct: 9.5,
					ehpPct: 0,
				},
			],
		});

		for (const u of swapRes.units) {
			expect(u).toMatchObject({
				measuredBy: "loop",
				dpsPct: 9.5,
				ehpPct: 0,
				rowKeys: ["support:1:Cold Mastery"],
			});
		}
		expect(swapRes.unmappedRows).toEqual([]);
	});
});
