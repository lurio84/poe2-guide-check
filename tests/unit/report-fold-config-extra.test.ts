import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import { parseConfigIfSkill } from "../../src/config/ifskill.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const row = (
	key: string,
	name: string,
	category: string,
	dps: number,
	ehp: number,
): Row => ({
	key,
	category,
	name,
	dps: 0,
	dpsPercent: dps,
	ehp: 0,
	ehpPercent: ehp,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

function compareWith(units: ClassifiedUnit[], rows: Row[]): CompareReport {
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
				CombinedDPS: 1,
				FullDPS: 0,
				TotalDPS: 1,
			},
			user: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 1,
				FullDPS: 0,
				TotalDPS: 1,
			},
		},
		dpsComparable: true,
		config: [],
		units,
		rows,
		unmappedRows: [],
	};
}

describe("R-11d extra cases: add groups, list ifSkill, toggle non-fold, parser, classifyUnits", () => {
	test("[R-11] ifSkill config row folds into compare-measured skill-group add unit", () => {
		const addGroup = {
			kind: "skill-group",
			op: "add",
			key: "WindDancer",
			name: "Wind Dancer",
			occurrence: 1,
			guide: null,
			user: null,
			measuredBy: "compare",
			rowKeys: ["group:2"],
		} as unknown as ClassifiedUnit;
		const cfg = {
			kind: "config",
			key: "windDancerStacks",
			type: "countAllowZero",
			guide: 3,
			user: null,
			default: null,
			measuredBy: "compare",
			rowKeys: ["config:windDancerStacks"],
			ifSkill: ["Wind Dancer"],
		} as unknown as ClassifiedUnit;
		const full = buildFullReport(
			compareWith(
				[addGroup, cfg],
				[
					row("group:2", "Wind Dancer", "Skill gem", 0, 25.0),
					row(
						"config:windDancerStacks",
						"Wind Dancer Stacks",
						"Config",
						0,
						19.9,
					),
				],
			),
			okVersion,
		);
		expect(full.rankedDifferences).toHaveLength(1);
		expect(full.rankedDifferences[0]?.key).toBe("group:2");
		expect(full.rankedDifferences[0]?.ehpPercent).toBe(25.0);
		expect(full.rankedDifferences[0]?.flags.join(" ")).toContain(
			"config:windDancerStacks",
		);
		expect(full.rankedDifferences[0]?.flags.join(" ")).toContain("+19.9 %");
		const md = renderMarkdown(full);
		expect(md).toContain("config:windDancerStacks");
	});

	test("[R-11] multi-skill ifSkill list folds when one listed skill is removed; toggle does not fold", () => {
		const removeBanner = {
			kind: "skill-group",
			op: "remove",
			key: "WarBanner",
			name: "War Banner",
			occurrence: 1,
			guide: null,
			user: null,
			measuredBy: "loop",
			dpsPct: -8.5,
			ehpPct: 0,
		} as unknown as ClassifiedUnit;
		const toggleBanner = {
			...removeBanner,
			op: "toggle",
		} as unknown as ClassifiedUnit;
		const cfg = {
			kind: "config",
			key: "bannerPlanted",
			type: "check",
			guide: null,
			user: true,
			default: null,
			measuredBy: "compare",
			rowKeys: ["config:bannerPlanted"],
			ifSkill: ["Dread Banner", "War Banner", "Defiance Banner"],
		} as unknown as ClassifiedUnit;
		const rows = [
			row("config:bannerPlanted", "Is Banner Planted?", "Config", -5.2, 0),
		];

		const folded = buildFullReport(
			compareWith([removeBanner, cfg], rows),
			okVersion,
		);
		expect(folded.rankedDifferences).toHaveLength(1);
		expect(folded.rankedDifferences[0]?.flags.join(" ")).toContain(
			"config:bannerPlanted",
		);
		expect(folded.rankedDifferences[0]?.flags.join(" ")).toContain("-5.2 %");

		const notFolded = buildFullReport(
			compareWith([toggleBanner, cfg], rows),
			okVersion,
		);
		expect(notFolded.rankedDifferences.map((d) => d.key)).toContain(
			"config:bannerPlanted",
		);
	});

	test("[R-11] classifyUnits attaches ifSkill from configIfSkill map onto config units", () => {
		const res = classifyUnits({
			units: [
				{
					kind: "config",
					key: "windDancerStacks",
					type: "countAllowZero",
					guide: null,
					user: 3,
					default: null,
				},
				{
					kind: "config",
					key: "enemyIsBoss",
					type: "list",
					guide: "Pinnacle",
					user: "None",
					default: "None",
				},
			],
			rows: [
				row(
					"config:windDancerStacks",
					"Wind Dancer Stacks",
					"Config",
					0,
					-19.9,
				),
				row("config:enemyIsBoss", "Enemy Is Boss", "Config", -10, 0),
			],
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			configIfSkill: new Map([["windDancerStacks", ["Wind Dancer"]]]),
		});
		const wd = res.units.find(
			(u) => u.kind === "config" && u.key === "windDancerStacks",
		);
		const boss = res.units.find(
			(u) => u.kind === "config" && u.key === "enemyIsBoss",
		);
		expect(wd && wd.kind === "config" ? wd.ifSkill : undefined).toEqual([
			"Wind Dancer",
		]);
		expect(
			boss && boss.kind === "config" ? boss.ifSkill : undefined,
		).toBeUndefined();
	});

	test("[R-11] parseConfigIfSkill parses single/list ifSkill and ignores headers, comments, and ifSkillData", () => {
		const sample = [
			`-- { var = "commentedOut", ifSkill = "Arc" }`,
			`{ label = "Wind Dancer:", ifSkill = "Wind Dancer" },`,
			`{ var = "windDancerStacks", type = "countAllowZero", ifSkill = "Wind Dancer" },`,
			`{ var = "bannerPlanted", type = "check", ifSkill = { "Dread Banner", "War Banner" } },`,
			`{ var = "detonateDeadCorpseLife", type = "count", ifSkillData = "explodeCorpse" },`,
		].join("\n");
		const map = parseConfigIfSkill(sample);
		expect(map.get("windDancerStacks")).toEqual(["Wind Dancer"]);
		expect(map.get("bannerPlanted")).toEqual(["Dread Banner", "War Banner"]);
		expect(map.has("commentedOut")).toBe(false);
		expect(map.has("detonateDeadCorpseLife")).toBe(false);
		expect(map.size).toBe(2);
	});
});
