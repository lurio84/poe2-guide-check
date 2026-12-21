import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import { diffSkills } from "../../src/diff/skills.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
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

function makeGem(name: string, skillId: string, support: boolean): GemFact {
	return {
		name,
		skillId,
		support,
		enabled: true,
		level: 20,
		quality: 0,
		corruptLevel: 0,
	};
}

function makeGroup(gems: GemFact[]): SkillGroupFact {
	return {
		enabled: true,
		source: null,
		label: "",
		set1: true,
		set2: true,
		gems,
	};
}

function makeRow(overrides: Partial<Row> & { key: string }): Row {
	return {
		category: "Skill gem",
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

describe("R-17j: support-set swap claims Compare group row and drops duplicate ranking", () => {
	const active = makeGem("Wolf Pack", "WolfPackPlayer", false);
	const guideGroups = [
		makeGroup([
			active,
			makeGem("Blind II", "SupportBlindPlayerTwo", true),
			makeGem("Armour Break III", "SupportArmourBreakPlayerThree", true),
		]),
	];
	const userGroups = [
		makeGroup([
			active,
			makeGem("Culling Strike II", "SupportCullingStrikePlayerTwo", true),
			makeGem("Life Drain", "SupportLifeDrainPlayer", true),
		]),
	];
	const units = diffSkills({ groups: guideGroups }, { groups: userGroups });
	const rows: Row[] = [
		makeRow({
			key: "group:1",
			name: "Wolf Pack + Blind II + Armour Break III",
			ehp: 4176,
			ehpPercent: 11.38,
		}),
		makeRow({
			key: "node:100",
			category: "Tree",
			name: "Heartseeker",
			dpsPercent: 6.0,
		}),
	];

	test("[R-17] loop-measured support-set swap claims group:<guideGroup> into rowKeys and out of unmappedRows", () => {
		const pass1 = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
			userGroups,
		});
		expect(pass1.loopRequests).toHaveLength(1);
		// Without loop results, the swap is unmeasured so group:1 stays unmapped.
		expect(pass1.unmappedRows).toContain("group:1");

		const reqId = pass1.loopRequests[0]?.id as string;
		const pass2 = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
			userGroups,
			loopResults: [{ id: reqId, dpsPct: 0, ehpPct: 10.53 }],
		});
		expect(pass2.unmappedRows).not.toContain("group:1");
		const loopUnits = pass2.units.filter((u) => u.measuredBy === "loop");
		expect(loopUnits).toHaveLength(4);
		for (const u of loopUnits) {
			expect(u.rowKeys).toContain("group:1");
		}

		// Ranking lists the loop set once and drops the claimed group:1 Compare row.
		const compare: CompareReport = {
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
					gem: "Unearth",
					CombinedDPS: 14575,
					FullDPS: 0,
					TotalDPS: 14575,
					minion: {
						name: "Bone Crawler",
						CombinedDPS: 274508,
						TotalDPS: 274508,
					},
				},
				user: {
					group: 1,
					gem: "Unearth",
					CombinedDPS: 7696,
					FullDPS: 0,
					TotalDPS: 7696,
					minion: null,
				},
			},
			dpsComparable: true,
			config: [],
			units: pass2.units as ClassifiedUnit[],
			rows,
			unmappedRows: pass2.unmappedRows,
		};
		const ranked = buildRankedDifferences(compare);
		expect(ranked.map((r) => r.key)).not.toContain("group:1");
		expect(ranked).toHaveLength(2);
		expect(ranked[0]?.source).toBe("loop");
		expect(ranked[0]?.ehpPercent).toBeCloseTo(10.53, 2);
		expect(ranked[1]?.key).toBe("node:100");

		// Summary shows minion DPS on guide only (user.minion is null).
		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const guideLine = md
			.split("\n")
			.find((l) => l.includes("**Guide main skill:**"));
		const userLine = md
			.split("\n")
			.find((l) => l.includes("**User main skill:**"));
		expect(guideLine).toContain("; minion Bone Crawler: 274,508");
		expect(userLine).not.toMatch(/minion/i);
	});

	function makeCompare(
		classifiedUnits: ClassifiedUnit[],
		compareRows: Row[],
		unmappedRows: string[],
		dpsStat: CompareReport["dpsStat"] = "CombinedDPS",
	): CompareReport {
		return {
			basis: {
				config: "each build's own active set",
				preset: "pinnacle-boss",
				configSetId: { guide: "1", user: "1" },
			},
			dpsStat,
			weaponSetMapping: "identity",
			mainSkill: {
				guide: {
					group: 1,
					gem: "Unearth",
					CombinedDPS: 14575,
					FullDPS: 289083,
					TotalDPS: 14575,
					minion: {
						name: "Bone Crawler",
						CombinedDPS: 274508,
						TotalDPS: 274508,
					},
				},
				user: {
					group: 1,
					gem: "Unearth",
					CombinedDPS: 7696,
					FullDPS: 157696,
					TotalDPS: 7696,
					minion: {
						name: "Bone Crawler",
						CombinedDPS: 150000,
						TotalDPS: 150000,
					},
				},
			},
			dpsComparable: true,
			config: [],
			units: classifiedUnits,
			rows: compareRows,
			unmappedRows,
		};
	}

	test("[R-17] claimed group row still ranks with setKey flag when claiming set-swap unit is outsideMetric or rounds to 0.0%", () => {
		const pass1 = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
			userGroups,
			userMainGroup: 2,
		});
		const reqId = pass1.loopRequests[0]?.id as string;

		// Case A: outsideMetric (non-main group, 0/0 loop delta)
		const outsidePass = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
			userGroups,
			userMainGroup: 2,
			loopResults: [{ id: reqId, dpsPct: 0, ehpPct: 0 }],
		});
		const outsideLoop = outsidePass.units.filter(
			(u) => u.measuredBy === "loop",
		);
		expect(outsideLoop.every((u) => u.outsideMetric === true)).toBe(true);
		const rankedOutside = buildRankedDifferences(
			makeCompare(
				outsidePass.units as ClassifiedUnit[],
				rows,
				outsidePass.unmappedRows,
			),
		);
		const groupEntryA = rankedOutside.find((r) => r.key === "group:1");
		expect(groupEntryA).toBeDefined();
		expect(groupEntryA?.ehpPercent).toBeCloseTo(11.38, 2);
		expect(groupEntryA?.flags.filter((f) => f.includes(reqId))).toHaveLength(1);

		// Case B: main group (not outsideMetric), but delta rounds to 0.0%
		const zeroRoundPass = classifyUnits({
			units,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups,
			userGroups,
			userMainGroup: 1,
			loopResults: [{ id: reqId, dpsPct: 0.02, ehpPct: -0.01 }],
		});
		const rankedZero = buildRankedDifferences(
			makeCompare(
				zeroRoundPass.units as ClassifiedUnit[],
				rows,
				zeroRoundPass.unmappedRows,
			),
		);
		const groupEntryB = rankedZero.find((r) => r.key === "group:1");
		expect(groupEntryB).toBeDefined();
		expect(groupEntryB?.ehpPercent).toBeCloseTo(11.38, 2);
		expect(groupEntryB?.flags.filter((f) => f.includes(reqId))).toHaveLength(1);
	});

	test("[R-17] 1:1 support swap claims group row and follows ranked/unranked exclusion rule", () => {
		const swapGuide = [
			makeGroup([active, makeGem("Blind II", "SupportBlindPlayerTwo", true)]),
		];
		const swapUser = [
			makeGroup([
				active,
				makeGem("Culling Strike II", "SupportCullingStrikePlayerTwo", true),
			]),
		];
		const swapUnits = diffSkills({ groups: swapGuide }, { groups: swapUser });
		const pass1 = classifyUnits({
			units: swapUnits,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: swapGuide,
			userGroups: swapUser,
		});
		expect(pass1.loopRequests).toHaveLength(1);
		expect(pass1.unmappedRows).toContain("group:1");

		const reqId = pass1.loopRequests[0]?.id as string;
		const rankedPass = classifyUnits({
			units: swapUnits,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: swapGuide,
			userGroups: swapUser,
			loopResults: [{ id: reqId, dpsPct: 0, ehpPct: 9.5 }],
		});
		expect(rankedPass.unmappedRows).not.toContain("group:1");
		const loopUnits = rankedPass.units.filter((u) => u.measuredBy === "loop");
		expect(loopUnits).toHaveLength(2);
		for (const u of loopUnits) {
			expect(u.rowKeys).toContain("group:1");
		}
		const ranked = buildRankedDifferences(
			makeCompare(
				rankedPass.units as ClassifiedUnit[],
				rows,
				rankedPass.unmappedRows,
			),
		);
		expect(ranked.map((r) => r.key)).not.toContain("group:1");
		expect(ranked.filter((r) => r.source === "loop")).toHaveLength(1);

		// Unranked 1:1 swap (0.0%) keeps group:1 ranked with flag naming setKey.
		const unrankedPass = classifyUnits({
			units: swapUnits,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: swapGuide,
			userGroups: swapUser,
			loopResults: [{ id: reqId, dpsPct: 0, ehpPct: 0 }],
		});
		const rankedUnranked = buildRankedDifferences(
			makeCompare(
				unrankedPass.units as ClassifiedUnit[],
				rows,
				unrankedPass.unmappedRows,
			),
		);
		const groupEntry = rankedUnranked.find((r) => r.key === "group:1");
		expect(groupEntry).toBeDefined();
		expect(groupEntry?.flags.some((f) => f.includes(reqId))).toBe(true);
	});

	test("[R-17] supports-added-only on a paired group claims group row and follows ranked/unranked rule", () => {
		const addGuide = [
			makeGroup([active, makeGem("Blind II", "SupportBlindPlayerTwo", true)]),
		];
		const addUser = [makeGroup([active])];
		const addUnits = diffSkills({ groups: addGuide }, { groups: addUser });
		const pass1 = classifyUnits({
			units: addUnits,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: addGuide,
			userGroups: addUser,
		});
		expect(pass1.loopRequests).toHaveLength(1);
		expect(pass1.unmappedRows).toContain("group:1");

		const reqId = pass1.loopRequests[0]?.id as string;
		const rankedPass = classifyUnits({
			units: addUnits,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: addGuide,
			userGroups: addUser,
			loopResults: [{ id: reqId, dpsPct: 0, ehpPct: 8.2 }],
		});
		expect(rankedPass.unmappedRows).not.toContain("group:1");
		const loopUnit = rankedPass.units.find((u) => u.measuredBy === "loop");
		expect(loopUnit?.measuredBy === "loop" && loopUnit.rowKeys).toContain(
			"group:1",
		);
		const ranked = buildRankedDifferences(
			makeCompare(
				rankedPass.units as ClassifiedUnit[],
				rows,
				rankedPass.unmappedRows,
			),
		);
		expect(ranked.map((r) => r.key)).not.toContain("group:1");

		// Unranked add (outsideMetric) keeps group:1 ranked with a flag.
		const outsidePass = classifyUnits({
			units: addUnits,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: addGuide,
			userGroups: addUser,
			userMainGroup: 2,
			loopResults: [{ id: reqId, dpsPct: 0, ehpPct: 0 }],
		});
		const rankedOutside = buildRankedDifferences(
			makeCompare(
				outsidePass.units as ClassifiedUnit[],
				rows,
				outsidePass.unmappedRows,
			),
		);
		const groupEntry = rankedOutside.find((r) => r.key === "group:1");
		expect(groupEntry).toBeDefined();
		expect(groupEntry?.flags.length).toBeGreaterThan(0);
	});

	test("[R-17] claimCompareGroupRow does not claim when paired guide group has no active skill (null-key bucket)", () => {
		const nullGuide = [
			makeGroup([
				makeGem("Blind II", "SupportBlindPlayerTwo", true),
				makeGem("Armour Break III", "SupportArmourBreakPlayerThree", true),
			]),
		];
		const nullUser = [
			makeGroup([
				makeGem("Culling Strike II", "SupportCullingStrikePlayerTwo", true),
				makeGem("Life Drain", "SupportLifeDrainPlayer", true),
			]),
		];
		const nullUnits = diffSkills({ groups: nullGuide }, { groups: nullUser });
		const pass1 = classifyUnits({
			units: nullUnits,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: nullGuide,
			userGroups: nullUser,
		});
		expect(pass1.loopRequests).toHaveLength(1);
		const reqId = pass1.loopRequests[0]?.id as string;
		const pass2 = classifyUnits({
			units: nullUnits,
			rows,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: nullGuide,
			userGroups: nullUser,
			loopResults: [{ id: reqId, dpsPct: 0, ehpPct: 5.0 }],
		});
		expect(pass2.unmappedRows).toContain("group:1");
		for (const u of pass2.units) {
			if (u.measuredBy === "loop") {
				expect(u.rowKeys ?? []).not.toContain("group:1");
			}
		}
		const ranked = buildRankedDifferences(
			makeCompare(pass2.units as ClassifiedUnit[], rows, pass2.unmappedRows),
		);
		expect(ranked.map((r) => r.key)).toContain("group:1");
	});

	test("[R-17] FullDPS summary omits minion text (FullDPS already includes minions); other stats keep it", () => {
		const fullDpsMd = renderMarkdown(
			buildFullReport(makeCompare([], [], [], "FullDPS"), okVersion),
		);
		const fullGuideLine = fullDpsMd
			.split("\n")
			.find((l) => l.includes("**Guide main skill:**"));
		const fullUserLine = fullDpsMd
			.split("\n")
			.find((l) => l.includes("**User main skill:**"));
		expect(fullGuideLine).toContain("FullDPS: 289,083");
		expect(fullGuideLine).not.toMatch(/minion/i);
		expect(fullUserLine).toContain("FullDPS: 157,696");
		expect(fullUserLine).not.toMatch(/minion/i);

		const combinedMd = renderMarkdown(
			buildFullReport(makeCompare([], [], [], "CombinedDPS"), okVersion),
		);
		const combinedGuideLine = combinedMd
			.split("\n")
			.find((l) => l.includes("**Guide main skill:**"));
		expect(combinedGuideLine).toContain("; minion Bone Crawler: 274,508");
	});
});
