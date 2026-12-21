import { describe, expect, test } from "vitest";
import {
	applyPartialGuide,
	stripGuideMainSkillTotals,
} from "../../src/compare/partial-guide.ts";
import { pickDpsStat } from "../../src/compare/rows.ts";
import { stageMeasureStat } from "../../src/compare/stage-review.ts";
import { statSetMeasureStat } from "../../src/compare/stat-set-review.ts";
import type {
	ClassifiedUnit,
	MainSkill,
	Row,
} from "../../src/compare/types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml, storageKey } from "../../src/report/html.ts";
import {
	buildFullReport,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const row = (key: string, dpsPercent: number, ehpPercent: number): Row => ({
	key,
	category: "Item",
	name: key,
	dps: dpsPercent * 10,
	dpsPercent,
	ehp: ehpPercent * 10,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const loopUnit = {
	kind: "item",
	slot: "Weapon 1",
	guide: { name: "G Mace", rarity: "RARE", text: "Rarity: RARE\nG Mace" },
	user: { name: "U Mace", rarity: "RARE", text: "Rarity: RARE\nU Mace" },
	measuredBy: "loop",
	dpsPct: 24.3,
	ehpPct: 0,
} as unknown as ClassifiedUnit;

function avgFixture() {
	const skill = (avg: number): MainSkill => ({
		group: 2,
		gem: "Liberator's Chariot",
		CombinedDPS: avg,
		FullDPS: 0,
		TotalDPS: avg * 2,
		AverageDamage: avg,
	});
	const pair = (g: number, u: number) => ({
		guide: { CombinedDPS: g, TotalEHP: 16500 },
		user: { CombinedDPS: u, TotalEHP: 8761 },
	});
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "AverageDamage" as const,
		weaponSetMapping: "identity",
		userFlags: userFlagsFor("identity", false),
		mainSkill: { guide: skill(400830), user: skill(58162) },
		dpsComparable: true,
		profiles: {
			guideConfig: pair(400830, 58162),
			realistic: pair(443768, 64507),
			pobDefault: pair(246264, 33330),
		},
		config: [],
		units: [loopUnit],
		rows: [row("slot:Gloves", 23.6, -7.5), row("slot:Ring 2", -1.9, 0.3)],
		unmappedRows: [],
	} as unknown as Parameters<typeof buildFullReport>[0];
}

describe("R-17n: AverageDamage stat selection and labels", () => {
	test("[R-17n] pickDpsStat selects AverageDamage only when sidebar has no DPS line and averageMode is true", () => {
		expect(pickDpsStat(["TotalEHP"], true)).toBe("AverageDamage");
		expect(pickDpsStat([], true)).toBe("AverageDamage");
		expect(pickDpsStat(["TotalEHP"], false)).toBe("none");
		expect(pickDpsStat(["TotalEHP"])).toBe("none");
		expect(pickDpsStat(["FullDPS", "TotalEHP"], true)).toBe("FullDPS");
		expect(pickDpsStat(["CombinedDPS", "TotalEHP"], true)).toBe("CombinedDPS");
		expect(pickDpsStat(["TotalDPS", "TotalEHP"], true)).toBe("TotalDPS");
	});

	test("[R-17n] stageMeasureStat and statSetMeasureStat keep AverageDamage", () => {
		const user: MainSkill = {
			group: 1,
			gem: "Engage",
			CombinedDPS: 4227,
			FullDPS: 0,
			TotalDPS: 12512,
			AverageDamage: 4227,
		};
		expect(stageMeasureStat("AverageDamage", user)).toBe("AverageDamage");
		expect(statSetMeasureStat("AverageDamage", user)).toBe("AverageDamage");
	});

	test("[R-17n] stripGuideMainSkillTotals strips AverageDamage", () => {
		const stripped = stripGuideMainSkillTotals({
			group: 1,
			gem: "Engage",
			CombinedDPS: 100,
			FullDPS: 0,
			TotalDPS: 200,
			AverageDamage: 100,
		});
		expect("AverageDamage" in stripped).toBe(false);
		expect("CombinedDPS" in stripped).toBe(false);
	});

	test("[R-17n] Markdown, HTML, JSON and MCP summary use average hit labels and preserve JSON fields", () => {
		const compare = avgFixture();
		const full = buildFullReport(compare, version);
		const md = renderMarkdown(full);
		const html = renderHtml(full);
		const summary = summarize(compare as never, "r.json", {
			headlines: {
				top: full.topDifferences.map((e) => e.key),
				keepYours: full.keepYours?.map((e) => e.key) ?? [],
				configChecks: [],
			},
		});

		expect(md).toContain(
			"15 % of the guide's Liberator's Chariot average hit (damage per use; attack speed not counted)",
		);
		expect(md).toContain("**Damage stat:** `AverageDamage`");
		expect(md).toContain(
			"| Profile | Guide Avg hit | Guide EHP | User Avg hit | User EHP |",
		);
		expect(md).toContain(
			"| Key | Name | Category | Avg hit % | EHP % | Flags |",
		);
		expect(md).toContain("On your build: Avg hit +24.3 %, EHP +0.0 %");
		expect(md).toContain("loop (Avg hit +24.3 %, EHP +0.0 %)");
		expect(md).not.toMatch(/\bDPS\b/);

		expect(html).toContain("Avg hit change<span");
		expect(html).toContain('class="avg-hit"');
		expect(html).toContain("Avg hit %");
		expect(html).toContain("Avg hit +24.3 %");

		const json = reportJson(compare, full) as unknown as {
			dpsStat: string;
			rows: { dps: number; dpsPercent: number }[];
		};
		expect(json.dpsStat).toBe("AverageDamage");
		expect(json.rows[0]?.dpsPercent).toBe(23.6);

		const parsed = JSON.parse(summary) as {
			dpsStat: string;
			dpsNote?: string;
			rows: { dpsPct?: number }[];
		};
		expect(parsed.dpsStat).toBe("AverageDamage");
		expect(parsed.dpsNote).toMatch(/Average hit.*AverageDamage/i);
		expect(parsed.rows[0]?.dpsPct).toBe(23.6);
	});

	test("[R-17n] pickDpsStat gate rejects disabled main skill or non-positive AverageDamage", () => {
		expect(
			pickDpsStat(["TotalEHP"], {
				showAverage: true,
				disabled: false,
				averageDamage: 4227,
			}),
		).toBe("AverageDamage");
		expect(
			pickDpsStat(["TotalEHP"], {
				showAverage: true,
				disabled: true,
				averageDamage: 4227,
			}),
		).toBe("none");
		expect(
			pickDpsStat(["TotalEHP"], {
				showAverage: true,
				disabled: true,
				averageDamage: 0,
			}),
		).toBe("none");
		expect(
			pickDpsStat(["TotalEHP"], {
				showAverage: true,
				disabled: false,
				averageDamage: 0,
			}),
		).toBe("none");
		expect(
			pickDpsStat(["TotalEHP"], {
				showAverage: true,
				disabled: false,
				averageDamage: Number.NaN,
			}),
		).toBe("none");
		expect(
			pickDpsStat(["TotalEHP"], {
				showAverage: false,
				disabled: false,
				averageDamage: 4227,
			}),
		).toBe("none");
		expect(
			pickDpsStat(["CombinedDPS", "TotalEHP"], {
				showAverage: true,
				disabled: false,
				averageDamage: 4227,
			}),
		).toBe("CombinedDPS");
	});

	test("[R-17n] partial-guide reasons and stage/stat-set review lines use average hit labels", () => {
		const emptyFacts: BuildFacts = {
			tree: {
				treeVersion: "0_4",
				className: "Warrior",
				ascendClassName: "Titan",
				nodes: [],
			},
			items: { slots: [], jewels: [] },
			skills: { groups: [] },
			config: { configSetId: "1", options: [], customMods: [] },
		};
		const pgAvg = applyPartialGuide({
			weaponSetMapping: "identity",
			units: [loopUnit],
			rows: [row("slot:Gloves", 23.6, -7.5)],
			guideXml: "<PathOfBuilding2><Skills/></PathOfBuilding2>",
			guideFacts: emptyFacts,
			userFacts: emptyFacts,
			dpsStat: "AverageDamage",
		});
		const reasonsAvg = Object.fromEntries(
			pgAvg.partialGuide.notMeasured.map((n) => [n.what, n.reason]),
		);
		expect(reasonsAvg["item-ehp"]).toContain("(average hit is kept)");
		expect(reasonsAvg["guide-totals"]).toContain("Guide average hit, EHP");
		for (const n of pgAvg.partialGuide.notMeasured) {
			expect(n.reason).not.toMatch(/\bDPS\b/);
		}

		const pgDps = applyPartialGuide({
			weaponSetMapping: "identity",
			units: [loopUnit],
			rows: [row("slot:Gloves", 23.6, -7.5)],
			guideXml: "<PathOfBuilding2><Skills/></PathOfBuilding2>",
			guideFacts: emptyFacts,
			userFacts: emptyFacts,
			dpsStat: "CombinedDPS",
		});
		const reasonsDps = Object.fromEntries(
			pgDps.partialGuide.notMeasured.map((n) => [n.what, n.reason]),
		);
		expect(reasonsDps["item-ehp"]).toContain("(DPS is kept)");
		expect(reasonsDps["guide-totals"]).toContain("Guide DPS, EHP");

		const compare = {
			...avgFixture(),
			stageReview: {
				key: "stage:main",
				gem: "Liberator's Chariot",
				guide: { saved: 5, effective: 5 },
				user: { saved: null, effective: 1 },
				measuredStage: 5,
				dpsStat: "AverageDamage" as const,
				dps: 12000,
				dpsPercent: 20.5,
			},
			statSetReview: {
				key: "stat-set:main",
				gem: "Liberator's Chariot",
				guide: { saved: 2, effective: 2, label: "Explosion" },
				user: { saved: null, effective: 1, label: "Impact" },
				dpsStat: "AverageDamage" as const,
				dps: 15000,
				dpsPercent: 25.0,
				topWarning: true as const,
			},
			partialGuide: pgAvg.partialGuide,
		} as unknown as Parameters<typeof buildFullReport>[0];
		const md = renderMarkdown(buildFullReport(compare, version));
		expect(md).toContain("Average hit +20.5 % at stage 5");
		expect(md).toContain("Average hit +25.0 % with Explosion");
		expect(md).toContain("so the average hit numbers compare different hits");
		expect(md).toContain("Average hit columns: different stat sets of");
		expect(md).toContain("Guide average hit, EHP");
		expect(md).not.toMatch(/\bDPS\b/);
	});

	test("[R-17n] storageKey hashes AverageDamage only when dpsStat is AverageDamage", () => {
		const base = avgFixture() as unknown as Record<string, unknown>;
		const withCombWithoutAvg = buildFullReport(
			{
				...base,
				dpsStat: "CombinedDPS",
				mainSkill: {
					guide: {
						group: 2,
						gem: "Spark",
						CombinedDPS: 1000,
						FullDPS: 0,
						TotalDPS: 1000,
					},
					user: {
						group: 2,
						gem: "Spark",
						CombinedDPS: 500,
						FullDPS: 0,
						TotalDPS: 500,
					},
				},
			} as unknown as Parameters<typeof buildFullReport>[0],
			version,
		);
		const withCombWithAvg = buildFullReport(
			{
				...base,
				dpsStat: "CombinedDPS",
				mainSkill: {
					guide: {
						group: 2,
						gem: "Spark",
						CombinedDPS: 1000,
						FullDPS: 0,
						TotalDPS: 1000,
						AverageDamage: 250,
					},
					user: {
						group: 2,
						gem: "Spark",
						CombinedDPS: 500,
						FullDPS: 0,
						TotalDPS: 500,
						AverageDamage: 125,
					},
				},
			} as unknown as Parameters<typeof buildFullReport>[0],
			version,
		);
		expect(storageKey(withCombWithAvg)).toBe(storageKey(withCombWithoutAvg));

		const avg1 = buildFullReport(avgFixture(), version);
		const avg2 = buildFullReport(
			{
				...avgFixture(),
				mainSkill: {
					...avgFixture().mainSkill,
					guide: { ...avgFixture().mainSkill.guide, AverageDamage: 999999 },
				},
			} as unknown as Parameters<typeof buildFullReport>[0],
			version,
		);
		expect(storageKey(avg1)).not.toBe(storageKey(avg2));
	});
});
