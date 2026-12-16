import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, Row } from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const version: VersionCheck = {
	tree: { guide: "0_5", user: "0_5", same: true },
	target: { guide: "0_5", user: "0_5", same: true },
	ok: true,
	warnings: [],
};

const row = (key: string, ehpPercent: number): Row => ({
	key,
	category: "Item",
	name: key,
	dps: 0,
	dpsPercent: 0,
	ehp: 10,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const loopUnit = {
	kind: "item",
	slot: "Weapon 1",
	guide: { name: "G Bow", rarity: "RARE", text: "Rarity: RARE\nG Bow" },
	user: { name: "U Bow", rarity: "RARE", text: "Rarity: RARE\nU Bow" },
	measuredBy: "loop",
	dpsPct: 0,
	ehpPct: 4.2,
} as unknown as ClassifiedUnit;

function fixture(dpsStat: "none" | "CombinedDPS") {
	const skill = (dps: number) => ({
		group: 1,
		gem: "Frostbolt",
		CombinedDPS: dps,
		FullDPS: 0,
		TotalDPS: dps,
	});
	const pair = (g: number, u: number) => ({
		guide: { CombinedDPS: g, TotalDPS: g, FullDPS: 0, TotalEHP: 2000 },
		user: { CombinedDPS: u, TotalDPS: u, FullDPS: 0, TotalEHP: 1000 },
	});
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat,
		weaponSetMapping: "identity",
		mainSkill: { guide: skill(4000), user: skill(1000) },
		dpsComparable: true,
		profiles: {
			guideConfig: pair(4000, 1000),
			realistic: pair(4000, 1000),
			pobDefault: pair(4000, 1000),
		},
		config: [],
		units: [loopUnit],
		rows: [row("slot:Helmet", 12.1), row("slot:Belt", -11.6)],
		unmappedRows: [],
	} as unknown as Parameters<typeof buildFullReport>[0];
}

describe("report with dpsStat none", () => {
	test("Markdown, HTML and the MCP summary never print a DPS number", () => {
		const compare = fixture("none");
		const full = buildFullReport(compare, version);
		const md = renderMarkdown(full);
		const html = renderHtml(full);
		const summary = summarize(compare as never, "r.json", {
			headlines: {
				top: full.topDifferences.map((e) => e.key),
				keepYours: [],
				configChecks: [],
			},
		});
		for (const out of [md, html]) {
			expect(out).not.toMatch(/DPS [+-]\d/);
			expect(out).not.toContain("+0.0 %</span>");
			expect(out).toContain("DPS not measured");
		}
		expect(md).not.toContain("DPS +0.0");
		expect(md).not.toMatch(/\| \+0\.0 % \|/);
		expect(md).not.toContain("of the guide's DPS");
		expect(md).toContain("loop (DPS not measured, EHP +4.2 %)");
		expect(md).toContain("On your build: DPS not measured, EHP +12.1 %");
		expect(html).toContain("DPS not measured<span");
		expect(html).not.toContain('data-sort="dps"');
		const parsed = JSON.parse(summary) as {
			dpsNote?: string;
			rows: { dpsPct?: number }[];
		};
		expect(summary).toContain("DPS not measured");
		expect(summary).not.toMatch(/DPS [+-]\d/);
		expect(parsed.rows.every((r) => r.dpsPct === undefined)).toBe(true);
	});

	test("verdicts rank by EHP only and the JSON keeps the numeric fields", () => {
		const compare = fixture("none");
		const full = buildFullReport(compare, version);
		expect(full.rankedDifferences[0]?.key).toBe("slot:Helmet");
		expect(full.rankedDifferences[0]?.verdict).toBe("adopt");
		expect(full.rankedDifferences[1]?.verdict).toBe("keep-yours");
		const json = reportJson(compare, full) as unknown as {
			dpsStat: string;
			rows: { dpsPercent: number }[];
		};
		expect(json.dpsStat).toBe("none");
		expect(json.rows[0]?.dpsPercent).toBe(0);
	});

	test("a measured DPS stat still prints DPS numbers", () => {
		const compare = fixture("CombinedDPS");
		const md = renderMarkdown(buildFullReport(compare, version));
		expect(md).toContain("DPS +0.0 %");
		expect(md).not.toContain("DPS not measured");
	});

	test("reports built and rendered in swapped order keep their own DPS mode", () => {
		const noneFull = buildFullReport(fixture("none"), version);
		const measuredFull = buildFullReport(fixture("CombinedDPS"), version);
		const noneMd = renderMarkdown(noneFull);
		const measuredMd = renderMarkdown(measuredFull);
		expect(noneMd).toContain("DPS not measured");
		expect(noneMd).not.toMatch(/DPS [+-]\d/);
		expect(measuredMd).toContain("DPS +0.0 %");
		expect(measuredMd).not.toContain("DPS not measured");
		expect(renderHtml(noneFull)).toContain("DPS not measured");
	});
});
