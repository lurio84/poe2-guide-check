import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	CompareSpirit,
	Row,
} from "../../src/compare/types.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const badVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_3", same: false },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: false,
	warnings: ["Passive tree version differs: guide 0_4, yours 0_3"],
};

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

function makeCompare(overrides: Partial<CompareReport> = {}): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 120000,
				FullDPS: 0,
				TotalDPS: 120000,
			},
			user: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 95000,
				FullDPS: 0,
				TotalDPS: 95000,
			},
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...overrides,
	};
}

function section(md: string, title: string): string {
	const start = md.indexOf(`\n## ${title}`);
	expect(start, `section ${title}`).toBeGreaterThanOrEqual(0);
	const next = md.indexOf("\n## ", start + 1);
	return md.slice(start, next < 0 ? undefined : next);
}

describe("Spirit table and flags in report (R-11e)", () => {
	test("[R-11] renders Spirit section after Config with one row per skill, footer totals, and JSON parity", () => {
		const spirit: CompareSpirit = {
			guide: {
				total: 100,
				reserved: 90,
				unreserved: 10,
				groups: [
					{ group: 2, name: "Herald of Ice", reserved: 30 },
					{ group: 3, name: "Mirage Archer", reserved: 60 },
				],
			},
			user: {
				total: 100,
				reserved: 180,
				unreserved: -80,
				groups: [
					{ group: 2, name: "Herald of Ice", reserved: 30 },
					{ group: 4, name: "Wind Dancer", reserved: 30 },
					{ group: 5, name: "Blink", reserved: 60 },
					{ group: 6, name: "Blink", reserved: 60 },
				],
			},
		};
		const compare = makeCompare({
			spirit,
			rows: [
				makeRow({
					key: "group:3",
					name: "Mirage Archer",
					dpsPercent: 0,
					ehpPercent: 0,
					zero: true,
				}),
			],
		});
		const snapshot = JSON.parse(JSON.stringify(compare));
		const full = buildFullReport(compare, badVersion);
		const md = renderMarkdown(full);

		// Existing sections, version warning, config header, GGG notice unchanged; compare unchanged.
		expect(full.compare).toEqual(snapshot);
		expect(md).toContain(
			"> ⚠ Passive tree version differs: guide 0_4, yours 0_3",
		);
		expect(md).toContain(
			"Rows measured under: realistic profile (both builds)",
		);
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);

		// Section order: Config -> Spirit -> Ranked differences.
		const cfgIdx = md.indexOf("\n## Config");
		const spiritIdx = md.indexOf("\n## Spirit");
		const rankedIdx = md.indexOf("\n## Ranked differences");
		expect(spiritIdx).toBeGreaterThan(cfgIdx);
		expect(spiritIdx).toBeLessThan(rankedIdx);

		const spiritSec = section(md, "Spirit");
		expect(spiritSec).toContain(
			"| Skill | Guide Spirit | User Spirit | Note |",
		);
		expect(spiritSec).toContain("| Blink | — | 120 (60 + 60) | user only |");
		expect(spiritSec).toContain("| Herald of Ice | 30 | 30 |  |");
		expect(spiritSec).toContain(
			"| Mirage Archer | 60 | — | guide only; PoB measures 0 % for it: check the guide |",
		);
		expect(spiritSec).toContain("| Wind Dancer | — | 30 | user only |");
		expect(spiritSec).toContain("| **Available** | 100 | 100 | |");
		expect(spiritSec).toContain("| **Reserved** | 90 | 180 | |");
		expect(spiritSec).toContain("| **Unreserved** | 10 | -80 | |");
		expect(spiritSec).toContain(
			"User reserves 180 Spirit but has 100 (80 over). Path of Building still counts every skill that reserves Spirit as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
		);
		expect(spiritSec).not.toContain("Guide reserves ");

		// JSON carries the same data.
		expect(full.spirit).toBeDefined();
		expect(full.spirit?.guide).toEqual(spirit.guide);
		expect(full.spirit?.user).toEqual(spirit.user);
		expect(full.spirit?.rows.map((r) => r.skill)).toEqual([
			"Blink",
			"Herald of Ice",
			"Mirage Archer",
			"Wind Dancer",
		]);
		expect(
			full.spirit?.rows.find((r) => r.skill === "Blink")?.userReserved,
		).toBe(120);
		expect(
			full.spirit?.rows.find((r) => r.skill === "Mirage Archer")
				?.zeroCompareAdd,
		).toBe(true);
		expect(full.spirit?.warnings).toEqual([
			"User reserves 180 Spirit but has 100 (80 over). Path of Building still counts every skill that reserves Spirit as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
		]);
	});

	test("[R-11] flags user-only spirit skill-group (remove) ranked entry with guide-only spirit skills and costs", () => {
		const spirit: CompareSpirit = {
			guide: {
				total: 100,
				reserved: 90,
				unreserved: 10,
				groups: [
					{ group: 2, name: "Herald of Ice", reserved: 30 },
					{ group: 3, name: "Mirage Archer", reserved: 60 },
				],
			},
			user: {
				total: 100,
				reserved: 60,
				unreserved: 40,
				groups: [
					{ group: 2, name: "Herald of Ice", reserved: 30 },
					{ group: 4, name: "Wind Dancer", reserved: 30 },
				],
			},
		};
		const windDancerRemove = {
			kind: "skill-group",
			op: "remove",
			key: "WindDancer",
			name: "Wind Dancer",
			occurrence: 1,
			guide: null,
			user: null,
			measuredBy: "loop",
			dpsPct: 0,
			ehpPct: -22.7,
		} as unknown as ClassifiedUnit;
		const nonSpiritRemove = {
			kind: "skill-group",
			op: "remove",
			key: "FlameDash",
			name: "Flame Dash",
			occurrence: 1,
			guide: null,
			user: null,
			measuredBy: "loop",
			dpsPct: -1.5,
			ehpPct: 0,
		} as unknown as ClassifiedUnit;

		const full = buildFullReport(
			makeCompare({
				spirit,
				units: [windDancerRemove, nonSpiritRemove],
			}),
			okVersion,
		);

		const wd = full.rankedDifferences.find((d) =>
			d.name.includes("Wind Dancer"),
		);
		expect(wd?.flags).toContain("guide spends Spirit on: Mirage Archer (60)");

		const fd = full.rankedDifferences.find((d) =>
			d.name.includes("Flame Dash"),
		);
		expect(fd?.flags).toEqual([]);

		const md = renderMarkdown(full);
		const ranked = section(md, "Ranked differences");
		const wdLine = ranked.split("\n").find((l) => l.includes("Wind Dancer"));
		expect(wdLine).toContain("guide spends Spirit on: Mirage Archer (60)");
	});

	test("[R-11] guide-only spirit skill with nonzero Compare add row omits zero-measure warning", () => {
		const spirit: CompareSpirit = {
			guide: {
				total: 155,
				reserved: 127,
				unreserved: 28,
				groups: [
					{ group: 5, name: "Berserk", reserved: 27 },
					{ group: 6, name: "Eternal Rage", reserved: 100 },
				],
			},
			user: {
				total: 150,
				reserved: 0,
				unreserved: 150,
				groups: [],
			},
		};
		const full = buildFullReport(
			makeCompare({
				spirit,
				rows: [
					makeRow({
						key: "group:5",
						name: "Berserk",
						dpsPercent: 14.2,
						ehpPercent: 0,
						zero: false,
					}),
				],
			}),
			okVersion,
		);

		const berserk = full.spirit?.rows.find((r) => r.skill === "Berserk");
		const rage = full.spirit?.rows.find((r) => r.skill === "Eternal Rage");
		expect(berserk?.note).toBe("guide only");
		expect(berserk?.zeroCompareAdd).toBeUndefined();
		expect(rage?.note).toBe(
			"guide only; PoB measures 0 % for it: check the guide",
		);
		expect(rage?.zeroCompareAdd).toBe(true);
		expect(full.spirit?.warnings).toEqual([]);

		const md = renderMarkdown(full);
		const spiritSec = section(md, "Spirit");
		expect(spiritSec).toContain("| Berserk | 27 | — | guide only |");
		expect(spiritSec).toContain(
			"| Eternal Rage | 100 | — | guide only; PoB measures 0 % for it: check the guide |",
		);
		expect(spiritSec).not.toContain("some of these skills may be off in game");
	});

	test("[R-08-usable] [R-11] a skill locked behind a passive was not measured: no 0 % for it, whatever its row reads", () => {
		const side = { total: 150, reserved: 0, unreserved: 150, groups: [] };
		const { spirit } = buildFullReport(
			makeCompare({
				spirit: {
					guide: {
						...side,
						groups: [
							{ group: 2, name: "Blood of the Arena", reserved: 30, gems: [] },
						],
					},
					user: side,
				} as unknown as CompareSpirit,
				rows: [
					makeRow({
						key: "group:2",
						name: "Blood of the Arena",
						zero: true,
						locked: { until: ["Pit Fighter"] },
					}),
				],
			}),
			okVersion,
		);
		expect(spirit?.rows[0]?.note).toBe("guide only");
		expect(spirit?.rows[0]?.zeroCompareAdd).toBeUndefined();
	});

	test("[R-11] does not add spirit flag when guide has no guide-only spirit skills", () => {
		const spirit: CompareSpirit = {
			guide: {
				total: 100,
				reserved: 30,
				unreserved: 70,
				groups: [{ group: 2, name: "Herald of Ice", reserved: 30 }],
			},
			user: {
				total: 100,
				reserved: 60,
				unreserved: 40,
				groups: [
					{ group: 2, name: "Herald of Ice", reserved: 30 },
					{ group: 4, name: "Wind Dancer", reserved: 30 },
				],
			},
		};
		const windDancerRemove = {
			kind: "skill-group",
			op: "remove",
			key: "WindDancer",
			name: "Wind Dancer",
			occurrence: 1,
			guide: null,
			user: null,
			measuredBy: "loop",
			dpsPct: 0,
			ehpPct: -22.7,
		} as unknown as ClassifiedUnit;

		const full = buildFullReport(
			makeCompare({ spirit, units: [windDancerRemove] }),
			okVersion,
		);
		const wd = full.rankedDifferences.find((d) =>
			d.name.includes("Wind Dancer"),
		);
		expect(wd?.flags).toEqual([]);
	});

	test("[R-11] shows both guide and user over-reservation warnings and formats percent reservations", () => {
		const spirit: CompareSpirit = {
			guide: {
				total: 155,
				reserved: 250,
				unreserved: -95,
				groups: [
					{
						group: 2,
						name: "Companion: Dire Wolf",
						reserved: 47,
						reservedPercent: 30,
					},
				],
			},
			user: {
				total: 150,
				reserved: 249,
				unreserved: -99,
				groups: [],
			},
		};
		const full = buildFullReport(makeCompare({ spirit }), okVersion);
		const md = renderMarkdown(full);
		const spiritSec = section(md, "Spirit");
		expect(spiritSec).toContain("| Companion: Dire Wolf | 47 (30%) | — |");
		expect(spiritSec).toContain(
			"Guide reserves 250 Spirit but has 155 (95 over). Path of Building still counts every skill that reserves Spirit as active, so the guide's DPS and EHP may be higher than in game.",
		);
		expect(spiritSec).toContain(
			"User reserves 249 Spirit but has 150 (99 over). Path of Building still counts every skill that reserves Spirit as active, so your DPS and EHP may be higher than in game: check which ones you really use.",
		);
	});
});
