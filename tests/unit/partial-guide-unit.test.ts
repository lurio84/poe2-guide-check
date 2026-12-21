import { describe, expect, test } from "vitest";
import {
	applyPartialGuide,
	findCarriedGrantedSkills,
} from "../../src/compare/partial-guide.ts";
import type { ClassifiedUnit, Row } from "../../src/compare/types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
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
			weaponSetMapping: "identity",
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

	test("[R-32e] applyPartialGuide suppresses all support units (add, remove, toggle) on the specific group that lost a support (two groups sharing an active gem, shifted by a granted group)", () => {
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
			extra?: Record<string, unknown>,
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
				...extra,
			}) as unknown as ClassifiedUnit;

		const out = applyPartialGuide({
			weaponSetMapping: "identity",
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
		// Group 1 (did not lose a support): stays measured.
		expect(out.units[0]?.measuredBy).toBe("loop");
		// Group 2 (lost a support): every support unit (remove, add, toggle) is not measured.
		for (const u of out.units.slice(1)) {
			expect(u.measuredBy).toBe("none");
			expect((u as { reason?: string }).reason).toBe("partial-guide");
		}
		expect(out.partialGuide.notMeasured.map((n) => n.what)).toContain(
			"skipped-support",
		);
	});

	test("[R-32e] applyPartialGuide suppresses both add and remove sharing a setKey on a skipped-support group and excludes them from ranking", () => {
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
		const guideXml = `
<PathOfBuilding2>
<Skills>
<Skill enabled="true" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" skippedSupport="true">
<Gem skillId="FrostboltPlayer" nameSpec="Frostbolt" level="20"/>
<Gem skillId="SupportGuideOnly" nameSpec="Guide Only" level="1"/>
</Skill>
<Skill enabled="true" label="" mainActiveSkill="1" mainActiveSkillCalcs="1">
<Gem skillId="SparkPlayer" nameSpec="Spark" level="20"/>
<Gem skillId="SupportSparkSup" nameSpec="Spark Sup" level="1"/>
</Skill>
</Skills>
</PathOfBuilding2>`;
		const guideFacts = emptyFacts({
			skills: {
				groups: [
					group(null, [
						gem("FrostboltPlayer", "Frostbolt", false),
						gem("SupportGuideOnly", "Guide Only", true),
					]),
					group(null, [
						gem("SparkPlayer", "Spark", false),
						gem("SupportSparkSup", "Spark Sup", true),
					]),
				],
			},
		});
		const userFacts = emptyFacts({
			skills: {
				groups: [
					group(null, [
						gem("FrostboltPlayer", "Frostbolt", false),
						gem("SupportUserOnly", "User Only", true),
					]),
					group(null, [gem("SparkPlayer", "Spark", false)]),
				],
			},
		});
		const sharedSetKey = "gem-swap:FrostboltPlayer#1";
		const units: ClassifiedUnit[] = [
			{
				kind: "support",
				op: "add",
				groupKey: "FrostboltPlayer",
				groupOccurrence: 1,
				gemKey: "SupportGuideOnly",
				name: "Guide Only",
				occurrence: 1,
				guide: gem("SupportGuideOnly", "Guide Only", true),
				user: null,
				measuredBy: "loop",
				setKey: sharedSetKey,
				dpsPct: 8.5,
				ehpPct: 0,
				note: "gem-swap",
			} as unknown as ClassifiedUnit,
			{
				kind: "support",
				op: "remove",
				groupKey: "FrostboltPlayer",
				groupOccurrence: 1,
				gemKey: "SupportUserOnly",
				name: "User Only",
				occurrence: 1,
				guide: null,
				user: gem("SupportUserOnly", "User Only", true),
				measuredBy: "loop",
				setKey: sharedSetKey,
				dpsPct: 8.5,
				ehpPct: 0,
				note: "gem-swap",
			} as unknown as ClassifiedUnit,
			{
				kind: "support",
				op: "add",
				groupKey: "SparkPlayer",
				groupOccurrence: 1,
				gemKey: "SupportSparkSup",
				name: "Spark Sup",
				occurrence: 1,
				guide: gem("SupportSparkSup", "Spark Sup", true),
				user: null,
				measuredBy: "loop",
				dpsPct: 4.2,
				ehpPct: 0,
			} as unknown as ClassifiedUnit,
		];
		const out = applyPartialGuide({
			weaponSetMapping: "identity",
			units,
			rows: [],
			guideXml,
			guideFacts,
			userFacts,
			skippedSupports: [
				{ skill: "Frostbolt", gameId: "Metadata/Items/Gems/SupportGemNoSuch" },
			],
		});
		for (const u of out.units.slice(0, 2)) {
			expect(u.measuredBy).toBe("none");
			expect((u as { reason?: string }).reason).toBe("partial-guide");
			expect((u as { setKey?: string }).setKey).toBeUndefined();
		}
		expect(out.units[2]?.measuredBy).toBe("loop");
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
						gem: "Frostbolt",
						CombinedDPS: 1000,
						FullDPS: 0,
						TotalDPS: 1000,
					},
					user: {
						group: 1,
						gem: "Frostbolt",
						CombinedDPS: 2000,
						FullDPS: 0,
						TotalDPS: 2000,
					},
				},
				dpsComparable: true,
				config: [],
				units: out.units,
				rows: out.rows,
				unmappedRows: [],
				partialGuide: out.partialGuide,
			},
			version,
		);
		expect(
			full.rankedDifferences.filter(
				(e) => e.name.includes("Guide Only") || e.name.includes("User Only"),
			),
		).toEqual([]);
		expect(
			full.rankedDifferences.some((e) => e.name.includes("Spark Sup")),
		).toBe(true);
	});

	test("[R-32e] rule 7b: flags guide-only skill-group add unit and group:<n> row with partial-guide-skipped-support across JSON, MCP, Markdown and HTML", () => {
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
		const guideXml = `
<PathOfBuilding2>
<Skills>
<Skill enabled="true" label="" mainActiveSkill="1" mainActiveSkillCalcs="1">
<Gem skillId="VulnerabilityPlayer" nameSpec="Vulnerability" level="20"/>
<Gem skillId="SupportHeightenedCurse" nameSpec="Heightened Curse" level="1"/>
</Skill>
<Skill enabled="true" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" skippedSupport="true">
<Gem skillId="VulnerabilityPlayer" nameSpec="Vulnerability" level="20"/>
<Gem skillId="SupportEfficiencyTwo" nameSpec="Efficiency II" level="1"/>
</Skill>
</Skills>
</PathOfBuilding2>`;
		const guideGroups = [
			group("Default Attack", [gem("MeleeBowPlayer", "Bow Shot", false)]),
			group(null, [
				gem("VulnerabilityPlayer", "Vulnerability", false),
				gem("SupportHeightenedCurse", "Heightened Curse", true),
			]),
			group(null, [
				gem("VulnerabilityPlayer", "Vulnerability", false),
				gem("SupportEfficiencyTwo", "Efficiency II", true),
			]),
		];
		const guideFacts = emptyFacts({ skills: { groups: guideGroups } });
		const userFacts = emptyFacts({ skills: { groups: [] } });
		const units: ClassifiedUnit[] = [
			{
				kind: "skill-group",
				op: "add",
				key: "VulnerabilityPlayer",
				name: "Vulnerability",
				occurrence: 1,
				guide: guideGroups[1],
				user: null,
				measuredBy: "compare",
				rowKeys: ["group:2"],
			} as unknown as ClassifiedUnit,
			{
				kind: "skill-group",
				op: "add",
				key: "VulnerabilityPlayer",
				name: "Vulnerability",
				occurrence: 2,
				guide: guideGroups[2],
				user: null,
				measuredBy: "compare",
				rowKeys: ["group:3"],
			} as unknown as ClassifiedUnit,
		];
		const rows: Row[] = [
			{
				key: "group:2",
				category: "Skill gem",
				name: "Vulnerability + Heightened Curse",
				dps: 50,
				dpsPercent: 5.0,
				ehp: 0,
				ehpPercent: 0,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
			},
			{
				key: "group:3",
				category: "Skill gem",
				name: "Vulnerability + Efficiency II",
				dps: 108,
				dpsPercent: 10.8,
				ehp: 0,
				ehpPercent: 0,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
			},
		];
		const out = applyPartialGuide({
			weaponSetMapping: "identity",
			units,
			rows,
			guideXml,
			guideFacts,
			userFacts,
			skippedSupports: [
				{
					skill: "Vulnerability",
					gameId: "Metadata/Items/Gems/SupportGemPersistenceThree",
				},
			],
		});
		// Group 1 (group:2, occurrence 1) did not lose a support: stays unflagged.
		expect(out.units[0]?.measuredBy).toBe("compare");
		expect((out.units[0] as { flags?: string[] }).flags).toBeUndefined();
		expect(out.rows[0]?.flags).toBeUndefined();
		// Group 2 (group:3, occurrence 2) lost a support: stays measured and carries the flag.
		expect(out.units[1]?.measuredBy).toBe("compare");
		expect((out.units[1] as { flags?: string[] }).flags).toContain(
			"partial-guide-skipped-support",
		);
		expect(out.rows[1]?.flags).toContain("partial-guide-skipped-support");

		const compare = {
			basis: {
				config: "each build's own active set" as const,
				preset: "none" as const,
				configSetId: { guide: "1", user: "1" },
				guideSource: "build-file" as const,
			},
			dpsStat: "CombinedDPS" as const,
			weaponSetMapping: "identity" as const,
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
			units: out.units,
			rows: out.rows,
			unmappedRows: [],
			partialGuide: out.partialGuide,
		};
		const full = buildFullReport(compare, version);
		const ranked2 = full.rankedDifferences.find((e) => e.key === "group:2");
		const ranked3 = full.rankedDifferences.find((e) => e.key === "group:3");
		expect(ranked2?.flags).not.toContain("partial-guide-skipped-support");
		expect(ranked3?.flags).toContain("partial-guide-skipped-support");

		const json = JSON.stringify(reportJson(compare, full));
		expect(json).toContain("partial-guide-skipped-support");

		const summary = JSON.parse(summarize(compare, "r.json")) as {
			rows: { key: string; flags?: string[] }[];
			units: { rowKeys?: string[]; flags?: string[] }[];
		};
		expect(summary.rows.find((r) => r.key === "group:3")?.flags).toContain(
			"partial-guide-skipped-support",
		);
		expect(
			summary.rows.find((r) => r.key === "group:2")?.flags,
		).toBeUndefined();
		expect(
			summary.units.find((u) => u.rowKeys?.includes("group:3"))?.flags,
		).toContain("partial-guide-skipped-support");

		const md = renderMarkdown(full);
		expect(md).toMatch(/partial-guide-skipped-support` = .*not know yet/);

		const html = renderHtml(full);
		expect(html).toContain("partial-guide-skipped-support");
		expect(html).toContain(
			"guide group was rebuilt without a support gem Path of Building does not know yet, so its gain may be understated",
		);
	});

	test("[R-32e] rule 7c: paired and granted group:<n> rows with a skipped support are excluded and unflagged; only guide-only plain group stays ranked and flagged", () => {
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
		const guideXml = `
<PathOfBuilding2>
<Skills>
<Skill enabled="true" label="" source="Item:1:Weapon 1" skippedSupport="true">
<Gem skillId="GrantedSkillPlayer" nameSpec="Granted Skill" level="20"/>
<Gem skillId="SupportEfficiencyTwo" nameSpec="Efficiency II" level="1"/>
</Skill>
<Skill enabled="true" label="" skippedSupport="true">
<Gem skillId="LightningArrowPlayer" nameSpec="Lightning Arrow" level="20"/>
<Gem skillId="SupportEfficiencyTwo" nameSpec="Efficiency II" level="1"/>
</Skill>
<Skill enabled="true" label="" skippedSupport="true">
<Gem skillId="VulnerabilityPlayer" nameSpec="Vulnerability" level="20"/>
<Gem skillId="SupportHeightenedCurse" nameSpec="Heightened Curse" level="1"/>
</Skill>
</Skills>
</PathOfBuilding2>`;
		const guideGroups = [
			group("Item:1:Weapon 1", [
				gem("GrantedSkillPlayer", "Granted Skill", false),
				gem("SupportEfficiencyTwo", "Efficiency II", true),
			]),
			group(null, [
				gem("LightningArrowPlayer", "Lightning Arrow", false),
				gem("SupportEfficiencyTwo", "Efficiency II", true),
			]),
			group(null, [
				gem("VulnerabilityPlayer", "Vulnerability", false),
				gem("SupportHeightenedCurse", "Heightened Curse", true),
			]),
		];
		const userGroups = [
			// User pairs with group:2 (Lightning Arrow) with a different support; lacks group:1 (granted) and group:3 (plain guide-only).
			group(null, [
				gem("LightningArrowPlayer", "Lightning Arrow", false),
				gem("SupportMartialTempo", "Martial Tempo", true),
			]),
		];
		const guideFacts = emptyFacts({ skills: { groups: guideGroups } });
		const userFacts = emptyFacts({ skills: { groups: userGroups } });
		const units: ClassifiedUnit[] = [
			{
				kind: "support",
				op: "remove",
				groupKey: "LightningArrowPlayer",
				groupOccurrence: 1,
				gemKey: "SupportMartialTempo",
				name: "Martial Tempo",
				occurrence: 1,
				guide: null,
				user: userGroups[0]?.gems[1],
				measuredBy: "compare",
				rowKeys: ["group:2"],
			} as unknown as ClassifiedUnit,
			{
				kind: "skill-group",
				op: "add",
				key: "VulnerabilityPlayer",
				name: "Vulnerability",
				occurrence: 1,
				guide: guideGroups[2],
				user: null,
				measuredBy: "compare",
				rowKeys: ["group:3"],
			} as unknown as ClassifiedUnit,
		];
		const rows: Row[] = [
			{
				key: "group:1",
				category: "Skill gem",
				name: "Granted Skill + Efficiency II",
				dps: 40,
				dpsPercent: 4.0,
				ehp: 0,
				ehpPercent: 0,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
			},
			{
				key: "group:2",
				category: "Skill gem",
				name: "Lightning Arrow + Efficiency II",
				dps: 90,
				dpsPercent: 9.0,
				ehp: 0,
				ehpPercent: 0,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
			},
			{
				key: "group:3",
				category: "Skill gem",
				name: "Vulnerability + Heightened Curse",
				dps: 108,
				dpsPercent: 10.8,
				ehp: 0,
				ehpPercent: 0,
				perPoint: null,
				ehpPerPoint: null,
				zero: false,
			},
		];
		const out = applyPartialGuide({
			weaponSetMapping: "identity",
			units,
			rows,
			guideXml,
			guideFacts,
			userFacts,
			skippedSupports: [
				{
					skill: "Granted Skill",
					gameId: "Metadata/Items/Gems/SupportGemPersistenceThree",
				},
				{
					skill: "Lightning Arrow",
					gameId: "Metadata/Items/Gems/SupportGemPersistenceThree",
				},
				{
					skill: "Vulnerability",
					gameId: "Metadata/Items/Gems/SupportGemPersistenceThree",
				},
			],
		});

		// Granted group (group:1): excluded and unflagged.
		expect(out.rows[0]?.partialGuideExcluded).toBe(true);
		expect(out.rows[0]?.flags).toBeUndefined();
		// Paired group (group:2): support unit is none, group row excluded and unflagged.
		expect(out.units[0]?.measuredBy).toBe("none");
		expect(out.rows[1]?.partialGuideExcluded).toBe(true);
		expect(out.rows[1]?.flags).toBeUndefined();
		// Guide-only plain group (group:3): stays measured, ranked and flagged.
		expect(out.units[1]?.measuredBy).toBe("compare");
		expect((out.units[1] as { flags?: string[] }).flags).toContain(
			"partial-guide-skipped-support",
		);
		expect(out.rows[2]?.partialGuideExcluded).toBeUndefined();
		expect(out.rows[2]?.flags).toContain("partial-guide-skipped-support");
		expect(out.partialGuide.notMeasured.map((n) => n.what)).toContain(
			"skipped-support",
		);

		const compare = {
			basis: {
				config: "each build's own active set" as const,
				preset: "none" as const,
				configSetId: { guide: "1", user: "1" },
				guideSource: "build-file" as const,
			},
			dpsStat: "CombinedDPS" as const,
			weaponSetMapping: "identity" as const,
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
			units: out.units,
			rows: out.rows,
			unmappedRows: [],
			partialGuide: out.partialGuide,
		};
		const full = buildFullReport(compare, version);
		expect(full.rankedDifferences.map((e) => e.key)).toEqual(["group:3"]);
		expect(full.rankedDifferences[0]?.flags).toContain(
			"partial-guide-skipped-support",
		);
	});
});
