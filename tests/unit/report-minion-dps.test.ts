import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-17i report side: a minion main skill shows the minion's DPS next to the player's, because poe.ninja
// and the PoB2 sidebar show the minion number (Unearth pair 2026-12-04: player 14,575 vs Bone Crawler
// 274,508; poe.ninja showed 245k). Written by Claude (R-11 safety invariant: the summary must not show
// only a number 18x below what the player sees in PoB).
const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function compare(minion: boolean): CompareReport {
	const side = (player: number, m: number) => ({
		group: 11,
		gem: "Unearth",
		CombinedDPS: player,
		FullDPS: 0,
		TotalDPS: player,
		minion: minion
			? { name: "Bone Crawler", CombinedDPS: m, TotalDPS: m }
			: null,
	});
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: side(14575, 274508), user: side(7696, 150000) },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
	} as unknown as CompareReport;
}

function summary(md: string): string {
	const s = md.indexOf("\n## How this was measured"); // R-11-first-screen: moved out of the Summary
	return md.slice(s, md.indexOf("\n## ", s + 1));
}

describe("minion DPS in the summary (R-17i)", () => {
	test("[R-17] main skill line names the minion and its DPS when the skill has one", () => {
		const full = buildFullReport(compare(true), okVersion);
		const sum = summary(renderMarkdown(full));
		const guideLine = sum
			.split("\n")
			.find((l) => l.includes("**Guide main skill:**"));
		expect(guideLine).toContain("14,575");
		expect(guideLine).toContain("Bone Crawler");
		expect(guideLine).toContain("274,508");
		const userLine = sum
			.split("\n")
			.find((l) => l.includes("**User main skill:**"));
		expect(userLine).toContain("150,000");
	});

	test("[R-17] no minion text when the main skill has no minion", () => {
		const full = buildFullReport(compare(false), okVersion);
		expect(summary(renderMarkdown(full))).not.toMatch(/minion/i);
	});
});
