import { describe, expect, test } from "vitest";
import type { RowLike } from "../../src/compare/classify.ts";
import { classifyUnits } from "../../src/compare/classify.ts";
import { flagIllegalSupportRows } from "../../src/compare/rows.ts";
import type { Row } from "../../src/compare/types.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
import type { ItemFact, JewelFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { summarize } from "../../src/mcp/summary.ts";

const gem = (
	skillId: string,
	name: string,
	support: boolean,
	enabled = true,
): GemFact => ({
	skillId,
	name,
	support,
	enabled,
	level: 20,
	corruptLevel: 0,
	quality: 20,
});

const group = (gems: GemFact[], enabled = true): SkillGroupFact => ({
	label: null,
	source: null,
	set1: true,
	set2: true,
	enabled,
	gems,
});

const jewelItem = (name: string, extra = ""): ItemFact => ({
	name,
	rarity: "UNIQUE",
	text: `Rarity: UNIQUE\n${name}\nSapphire${extra ? `\n${extra}` : ""}`,
});

const compareRow = (
	key: string,
	category: string,
	name: string,
	dpsPercent: number,
	ehpPercent = 0,
): Row => ({
	key,
	category,
	name,
	dps: dpsPercent * 10,
	dpsPercent,
	ehp: ehpPercent * 10,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: dpsPercent === 0 && ehpPercent === 0,
});

describe("R-08 gap fix round 1", () => {
	// PoB counts gems that have a supportEffect, which it sets only on enabled ones (CalcSetup.lua:2380-2395,
	// 2766-2786).
	const illegalWithFifth = (fifthEnabled: boolean) => {
		const active = gem("SparkPlayer", "Spark", false);
		const four = ["1", "2", "3", "4"].map((n) =>
			gem(`Sup${n}`, `Sup ${n}`, true, true),
		);
		const flagged = flagIllegalSupportRows(
			[
				compareRow(
					"support:1:Extra Support",
					"Support gem",
					"Extra Support",
					15,
				),
			],
			[group([active, ...four, gem("Sup6", "Extra Support", true, true)])],
			[group([active, ...four, gem("Sup5", "Sup 5", true, fifthEnabled)])],
			userFlagsFor("identity", false),
		);
		return flagged[0]?.illegal;
	};

	test("[R-08-toggle] flagIllegalSupportRows counts only enabled supports toward the 5-support cap", () => {
		expect(illegalWithFifth(false)).toBeUndefined();
	});

	test("[R-08] flagIllegalSupportRows flags a row past five enabled supports", () => {
		expect(illegalWithFifth(true)).toBe(true);
	});

	test("[R-08] same-name socket-granting jewel stays none/same-name-item and does not emit a jewelset", () => {
		const guideVoices = jewelItem("Voices", "+1% to Chaos Resistance");
		const userVoices = jewelItem("Voices", "+2% to Chaos Resistance");
		const guideChild = jewelItem("Luminous Glimmer");

		const guideJewels: JewelFact[] = [
			{ nodeId: 61419, item: guideVoices, grantedSockets: [62152] },
			{ nodeId: 62152, item: guideChild },
		];
		const userJewels: JewelFact[] = [
			{ nodeId: 61419, item: userVoices, grantedSockets: [62152] },
		];
		const units: DiffUnit[] = [
			{
				kind: "jewel",
				nodeId: 61419,
				user: userVoices,
				guide: guideVoices,
				sameName: true,
			},
			{
				kind: "jewel",
				nodeId: 62152,
				user: null,
				guide: guideChild,
				sameName: false,
			},
		];
		const rows: RowLike[] = [
			compareRow("jewel:62152", "Item", "Luminous Glimmer", 4.2, 0.5),
		];

		const res = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			guideJewels,
			userJewels,
			loopResults: [{ id: "jewelset:61419", dpsPct: 9.9, ehpPct: 1.1 }],
		});

		expect(res.loopRequests).toEqual([]);
		expect(res.units[0]).toMatchObject({
			measuredBy: "none",
			reason: "same-name-item",
		});
		expect(res.units[1]).toMatchObject({
			measuredBy: "compare",
			rowKeys: ["jewel:62152"],
		});
	});

	test("[R-08] swapping a user socket-granting jewel folds its granted-socket remove units into the parent jewelset", () => {
		const guideVoices = jewelItem("Voices");
		const guideChild = jewelItem("Luminous Glimmer");
		const userCluster = jewelItem("Megalomaniac");
		const userChild = jewelItem("Crimson Ruby");

		const guideJewels: JewelFact[] = [
			{ nodeId: 61419, item: guideVoices, grantedSockets: [62152] },
			{ nodeId: 62152, item: guideChild },
		];
		const userJewels: JewelFact[] = [
			{ nodeId: 61419, item: userCluster, grantedSockets: [70001] },
			{ nodeId: 70001, item: userChild },
		];
		const units: DiffUnit[] = [
			{
				kind: "jewel",
				nodeId: 61419,
				user: userCluster,
				guide: guideVoices,
				sameName: false,
			},
			{
				kind: "jewel",
				nodeId: 62152,
				user: null,
				guide: guideChild,
				sameName: false,
			},
			{
				kind: "jewel",
				nodeId: 70001,
				user: userChild,
				guide: null,
				sameName: false,
			},
		];

		const res = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			guideJewels,
			userJewels,
			loopResults: [{ id: "jewelset:61419", dpsPct: 12.3, ehpPct: -1.1 }],
		});

		expect(res.loopRequests).toHaveLength(1);
		expect(res.loopRequests[0]?.id).toBe("jewelset:61419");
		for (const u of res.units) {
			expect(u).toMatchObject({
				measuredBy: "loop",
				dpsPct: 12.3,
				ehpPct: -1.1,
				setKey: "jewelset:61419",
			});
		}
	});

	test("[R-08] jewelset with an ambiguous Compare jewel row yields other('ambiguous') via ctx.claim", () => {
		const guideVoices = jewelItem("Voices");
		const guideChild = jewelItem("Luminous Glimmer");
		const userJewel = jewelItem("Plain Sapphire");

		const guideJewels: JewelFact[] = [
			{ nodeId: 61419, item: guideVoices, grantedSockets: [62152] },
			{ nodeId: 62152, item: guideChild },
		];
		const units: DiffUnit[] = [
			{
				kind: "jewel",
				nodeId: 61419,
				user: userJewel,
				guide: guideVoices,
				sameName: false,
			},
			{
				kind: "jewel",
				nodeId: 62152,
				user: null,
				guide: guideChild,
				sameName: false,
			},
		];
		const rows: RowLike[] = [
			{
				...compareRow(
					"ambiguous:dps:Luminous Glimmer",
					"Item",
					"Luminous Glimmer",
					5.0,
				),
				ambiguousKeys: ["jewel:62152", "jewel:99999"],
			},
		];

		const res = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			guideJewels,
			loopResults: [{ id: "jewelset:61419", dpsPct: 10, ehpPct: 0 }],
		});

		expect(res.loopRequests).toEqual([]);
		for (const u of res.units) {
			expect(u).toMatchObject({
				measuredBy: "none",
				reason: "other",
				note: "ambiguous",
			});
		}
	});

	test("[R-08] user-only main skill group removal stays none/main-group and emits no group-disable request", () => {
		const userMain = group([gem("SparkPlayer", "Spark", false)], true);
		const units: DiffUnit[] = [
			{
				kind: "skill-group",
				op: "remove",
				key: "SparkPlayer",
				occurrence: 1,
				name: "Spark",
				guide: null,
				user: userMain,
			},
		];

		const res = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			userGroups: [userMain],
			userMainGroup: 1,
		});

		expect(res.loopRequests).toEqual([]);
		expect(res.units[0]).toMatchObject({
			measuredBy: "none",
			reason: "main-group",
		});

		const summaryJson = summarize(
			{
				dpsStat: "TotalDPS",
				weaponSetMapping: "identity",
				mainSkill: {
					guide: {
						group: 1,
						gem: "Arc",
						CombinedDPS: 0,
						FullDPS: 0,
						TotalDPS: 100,
					},
					user: {
						group: 1,
						gem: "Spark",
						CombinedDPS: 0,
						FullDPS: 0,
						TotalDPS: 100,
					},
				},
				dpsComparable: false,
				config: [],
				units: res.units,
				rows: [],
				unmappedRows: [],
			},
			"/tmp/report.json",
		);
		const parsed = JSON.parse(summaryJson) as {
			units: Array<{ measuredBy?: string; reason?: string }>;
		};
		expect(parsed.units[0]).toMatchObject({ reason: "main-group" });
		// R-12-slots: a unit nobody measured has no measuredBy.
		expect(parsed.units[0]).not.toHaveProperty("measuredBy");
	});

	test("[R-08] jewelset whose parent socket node is unallocated in user facts carries outsideMetric: true", () => {
		const guideVoices = jewelItem("Voices");
		const guideChild = jewelItem("Luminous Glimmer");

		const guideJewels: JewelFact[] = [
			{ nodeId: 61419, item: guideVoices, grantedSockets: [62152] },
			{ nodeId: 62152, item: guideChild },
		];
		const units: DiffUnit[] = [
			{
				kind: "jewel",
				nodeId: 61419,
				user: null,
				guide: guideVoices,
				sameName: false,
			},
			{
				kind: "jewel",
				nodeId: 62152,
				user: null,
				guide: guideChild,
				sameName: false,
			},
		];

		const unallocRes = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			guideJewels,
			userAllocatedNodeIds: [100, 200],
			loopResults: [{ id: "jewelset:61419", dpsPct: 0, ehpPct: 0 }],
		});

		for (const u of unallocRes.units) {
			expect(u).toMatchObject({
				measuredBy: "loop",
				dpsPct: 0,
				ehpPct: 0,
				setKey: "jewelset:61419",
				outsideMetric: true,
			});
		}

		const allocRes = classifyUnits({
			units,
			rows: [],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			guideJewels,
			userAllocatedNodeIds: [100, 61419],
			loopResults: [{ id: "jewelset:61419", dpsPct: 0, ehpPct: 0 }],
		});

		for (const u of allocRes.units) {
			expect(u).toMatchObject({
				measuredBy: "loop",
				setKey: "jewelset:61419",
			});
			expect("outsideMetric" in u && u.outsideMetric).toBeFalsy();
		}
	});
});
