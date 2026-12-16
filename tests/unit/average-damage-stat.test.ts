import { describe, expect, test } from "vitest";
import { stripGuideMainSkillTotals } from "../../src/compare/partial-guide.ts";
import { pickDpsStat } from "../../src/compare/rows.ts";
import { stageMeasureStat } from "../../src/compare/stage-review.ts";
import { statSetMeasureStat } from "../../src/compare/stat-set-review.ts";
import type {
	ClassifiedUnit,
	MainSkill,
	Row,
} from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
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
});
