import { describe, expect, test } from "vitest";
import {
	applyPartialGuide,
	findCarriedGrantedSkills,
} from "../../src/compare/partial-guide.ts";
import type { ClassifiedUnit, Row } from "../../src/compare/types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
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

describe("R-32b partial-guide unit checks", () => {
	test("[R-32b] findCarriedGrantedSkills reads <Skill source=...> and first gem skillId", () => {
		const xml = `
<PathOfBuilding2>
<Skills>
<Skill enabled="true" source="Item:Weapon 1:Foo">
<Gem skillId="GrantedSkillA" nameSpec="Foo" level="20"/>
<Gem skillId="SupportBar" nameSpec="Bar" level="1"/>
</Skill>
<Skill enabled="true">
<Gem skillId="NormalSkill" nameSpec="Normal" level="20"/>
</Skill>
</Skills>
</PathOfBuilding2>`;
		const carried = findCarriedGrantedSkills(xml);
		expect(carried.has("Item:Weapon 1:Foo")).toBe(true);
		expect(carried.get("Item:Weapon 1:Foo")?.has("GrantedSkillA")).toBe(true);
		expect(carried.has("Default Attack")).toBe(false);
	});

	test("[R-32b] applyPartialGuide marks anoints, unique slots, and item-ehp; flags weapon loop units", () => {
		const anointUnit = {
			kind: "anoint",
			slot: "Amulet",
			notable: "Savagery",
			guide: {
				name: "G Amulet",
				rarity: "RARE",
				text: "Rarity: RARE\nG Amulet",
			},
			user: {
				name: "U Amulet",
				rarity: "RARE",
				text: "Rarity: RARE\nU Amulet",
			},
			measuredBy: "loop",
			dpsPct: 4.5,
			ehpPct: 0,
		} as unknown as ClassifiedUnit;
		const weaponLoopUnit = {
			kind: "item",
			slot: "Weapon 1",
			guide: { name: "G Bow", rarity: "RARE", text: "Rarity: RARE\nG Bow" },
			user: { name: "U Bow", rarity: "RARE", text: "Rarity: RARE\nU Bow" },
			measuredBy: "loop",
			dpsPct: 12.3,
			ehpPct: -2.0,
		} as unknown as ClassifiedUnit;
		const rows: Row[] = [
			{
				key: "slot:Weapon 1",
				category: "Item",
				name: "G Bow",
				dps: 100,
				dpsPercent: 12.3,
				ehp: -50,
				ehpPercent: -2.0,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
			},
		];
		const out = applyPartialGuide({
			units: [anointUnit, weaponLoopUnit],
			rows,
			guideXml: "<PathOfBuilding2><Skills/></PathOfBuilding2>",
			guideFacts: emptyFacts(),
			userFacts: emptyFacts(),
		});
		expect(out.units[0]?.measuredBy).toBe("none");
		expect((out.units[0] as { reason?: string } | undefined)?.reason).toBe(
			"partial-guide",
		);
		expect(
			(out.units[1] as { ehpNotMeasured?: boolean } | undefined)
				?.ehpNotMeasured,
		).toBe(true);
		expect(out.rows[0]?.ehpNotMeasured).toBe(true);
		expect(out.partialGuide.notMeasured.map((n) => n.what)).toEqual([
			"anoint",
			"item-ehp",
			"guide-totals",
		]);

		const full = buildFullReport(
			{
				basis: {
					config: "each build's own active set",
					preset: "none",
					configSetId: { guide: "1", user: "1" },
					guideSource: "build-file",
				},
				dpsStat: "CombinedDPS",
				weaponSetMapping: "identity",
				mainSkill: {
					guide: {
						group: 1,
						gem: "Lightning Arrow",
						CombinedDPS: 1000,
						FullDPS: 0,
						TotalDPS: 1000,
					},
					user: {
						group: 1,
						gem: "Lightning Arrow",
						CombinedDPS: 2000,
						FullDPS: 0,
						TotalDPS: 2000,
					},
				},
				dpsComparable: true,
				config: [],
				units: [out.units[0] as ClassifiedUnit, out.units[1] as ClassifiedUnit],
				rows: [],
				unmappedRows: [],
				partialGuide: out.partialGuide,
			},
			version,
		);
		expect(full.rankedDifferences).toHaveLength(1);
		expect(full.rankedDifferences[0]?.flags).toContain(
			"partial-guide-understated",
		);
		expect(full.rankedDifferences[0]?.ehpNotMeasured).toBe(true);
		const md = renderMarkdown(full);
		expect(md).toContain("EHP not measured");
		expect(md).toContain("partial-guide-understated");
	});

	test("[R-32e] applyPartialGuide suppresses only remove support units on the specific group that lost a support (two groups sharing an active gem, shifted by a granted group)", () => {
		const gem = (skillId: string, name: string, support: boolean) => ({
			skillId,
			name,
			support,
			enabled: true,
			level: support ? 1 : 20,
			corruptLevel: 0,
			quality: 0,
		});
		const group = (source: string | null, gems: ReturnType<typeof gem>[]) => ({
			label: null,
			source,
			set1: true,
			set2: true,
			enabled: true,
			gems,
		});
		// Guide XML has two Frostbolt groups; only the second lost an unknown support.
		const guideXml = `
<PathOfBuilding2>
<Skills>
<Skill enabled="true" label="" mainActiveSkill="1" mainActiveSkillCalcs="1">
<Gem skillId="FrostboltPlayer" nameSpec="Frostbolt" level="20"/>
<Gem skillId="SupportColdMastery" nameSpec="Cold Mastery" level="1"/>
</Skill>
<Skill enabled="true" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" skippedSupport="true">
<Gem skillId="FrostboltPlayer" nameSpec="Frostbolt" level="20"/>
<Gem skillId="SupportVitality" nameSpec="Vitality" level="1"/>
</Skill>
</Skills>
</PathOfBuilding2>`;
		// PoB prepends a Default Attack granted group, shifting socket group indices.
		const guideFacts = emptyFacts({
			skills: {
				groups: [
					group("Default Attack", [gem("MeleeBowPlayer", "Bow Shot", false)]),
					group(null, [
						gem("FrostboltPlayer", "Frostbolt", false),
						gem("SupportColdMastery", "Cold Mastery", true),
					]),
					group(null, [
						gem("FrostboltPlayer", "Frostbolt", false),
						gem("SupportVitality", "Vitality", true),
					]),
				],
			},
		});
		const userFacts = emptyFacts({
			skills: {
				groups: [
					group(null, [
						gem("FrostboltPlayer", "Frostbolt", false),
						gem("SupportColdMastery", "Cold Mastery", true),
						gem("SupportExtraOne", "Extra One", true),
					]),
					group(null, [
						gem("FrostboltPlayer", "Frostbolt", false),
						gem("SupportVitality", "Vitality", true),
						gem("SupportExtraTwo", "Extra Two", true),
					]),
				],
			},
		});
		const supportUnit = (
			op: "add" | "remove" | "toggle",
			groupOccurrence: number,
			name: string,
		) =>
			({
				kind: "support",
				op,
				groupKey: "FrostboltPlayer",
				groupOccurrence,
				gemKey: `Support${name.replace(/\s+/g, "")}`,
				name,
				occurrence: 1,
				guide: op === "remove" ? null : gem("SupportX", name, true),
				user: op === "add" ? null : gem("SupportX", name, true),
				measuredBy: "loop",
				dpsPct: 5,
				ehpPct: 0,
			}) as unknown as ClassifiedUnit;

		const out = applyPartialGuide({
			units: [
				supportUnit("remove", 1, "Extra One"),
				supportUnit("remove", 2, "Extra Two"),
				supportUnit("add", 2, "Missing Sup"),
				supportUnit("toggle", 2, "Vitality"),
			],
			rows: [],
			guideXml,
			guideFacts,
			userFacts,
			skippedSupports: [
				{ skill: "Frostbolt", gameId: "Metadata/Items/Gems/SupportGemNoSuch" },
			],
		});
		// Group 1 (did not lose a support): remove stays measured.
		expect(out.units[0]?.measuredBy).toBe("loop");
		// Group 2 (lost a support): remove is not measured; add and toggle stay measured.
		expect(out.units[1]?.measuredBy).toBe("none");
		expect((out.units[1] as { reason?: string }).reason).toBe("partial-guide");
		expect(out.units[2]?.measuredBy).toBe("loop");
		expect(out.units[3]?.measuredBy).toBe("loop");
		expect(out.partialGuide.notMeasured.map((n) => n.what)).toContain(
			"skipped-support",
		);
	});
});
