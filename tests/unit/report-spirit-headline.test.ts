import { describe, expect, test } from "vitest";
import type {
	BuildSpirit,
	CompareProfiles,
	CompareReport,
} from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	renderMarkdown,
	renderPlainSummary,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11 Spirit size in the headline (spec/R-11.md). F4 shape: guide 201 reserved, 160 total.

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

const guideOver: BuildSpirit = {
	total: 160,
	reserved: 201,
	unreserved: -41,
	groups: [
		{ group: 3, name: "Blink", reserved: 60 },
		{ group: 5, name: "Convalescence", reserved: 50 },
		{ group: 2, name: "Cast on Critical", reserved: 91 },
	],
};

const userOk: BuildSpirit = {
	total: 100,
	reserved: 90,
	unreserved: 10,
	groups: [{ group: 1, name: "Blink", reserved: 90 }],
};

const userOver: BuildSpirit = {
	total: 100,
	reserved: 130,
	unreserved: -30,
	groups: [
		{ group: 1, name: "Herald of Ice", reserved: 30 },
		{ group: 2, name: "Archmage", reserved: 50 },
		{ group: 4, name: "Herald of Ice", reserved: 30 },
		{ group: 6, name: "Zero", reserved: 0 },
	],
};

const pair = {
	guide: { CombinedDPS: 4000, TotalEHP: 2000 },
	user: { CombinedDPS: 1000, TotalEHP: 1000 },
};
const profiles: CompareProfiles = {
	guideConfig: pair,
	realistic: pair,
	pobDefault: pair,
} as CompareProfiles;

function makeCompare(spirit: {
	guide: BuildSpirit;
	user: BuildSpirit;
}): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 4000,
				FullDPS: 0,
				TotalDPS: 4000,
			},
			user: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 1000,
				FullDPS: 0,
				TotalDPS: 1000,
			},
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		profiles,
		spirit,
	} as CompareReport;
}

const base = {
	dpsRatio: 0.25,
	ehpRatio: 0.5,
	profile: "realistic" as const,
	preset: "pinnacle-boss",
};

describe("[R-11] Spirit size in the headline", () => {
	test("guide over: overage and every reserving skill, largest first (F4 shape)", () => {
		const text = renderPlainSummary(
			{ ...base, spiritOver: { guide: true, user: false } },
			undefined,
			{ guide: guideOver, user: userOk },
		);
		expect(text).toContain(
			"The guide reserves 201 Spirit but has only 160 available (Cast on Critical 91, Blink 60, Convalescence 50), so only the guide's DPS and EHP may be higher than in game (yours are not affected).",
		);
	});

	test("user over: skills summed by name, zero reservations left out", () => {
		const text = renderPlainSummary(
			{ ...base, spiritOver: { guide: false, user: true } },
			undefined,
			{ guide: userOk, user: userOver },
		);
		expect(text).toContain(
			"You reserve 130 Spirit but have only 100 available (Herald of Ice 60, Archmage 50), so only your DPS and EHP may be higher than in game (the guide's are not affected).",
		);
		expect(text).not.toContain("Zero");
	});

	test("both over: one clause per side, guide first", () => {
		const text = renderPlainSummary(
			{ ...base, spiritOver: { guide: true, user: true } },
			undefined,
			{ guide: guideOver, user: userOver },
		);
		expect(text).toContain(
			"The guide reserves 201 Spirit but has only 160 available (Cast on Critical 91, Blink 60, Convalescence 50) and you reserve 130 Spirit but have only 100 available (Herald of Ice 60, Archmage 50), so the DPS and EHP shown for both may be higher than in game.",
		);
	});

	test("percentage reservations are listed too: flat first (largest first), then percentage (largest first)", () => {
		const pctOver: BuildSpirit = {
			total: 100,
			reserved: 140,
			unreserved: -40,
			groups: [
				{ group: 1, name: "Herald of Ash", reserved: 0, reservedPercent: 30 },
				{ group: 2, name: "Blink", reserved: 60 },
				{
					group: 3,
					name: "Companion: Wolf",
					reserved: 0,
					reservedPercent: 12.5,
				},
				{ group: 4, name: "Archmage", reserved: 20, reservedPercent: 10 },
			],
		};
		const text = renderPlainSummary(
			{ ...base, spiritOver: { guide: true, user: false } },
			undefined,
			{ guide: pctOver, user: userOk },
		);
		expect(text).toContain(
			"The guide reserves 140 Spirit but has only 100 available (Blink 60, Archmage 20 + 10 %, Herald of Ash 30 %, Companion: Wolf 12.5 %), so only",
		);
	});

	test("no side over: no Spirit clause", () => {
		const text = renderPlainSummary(
			{ ...base, spiritOver: { guide: false, user: false } },
			undefined,
			{ guide: userOk, user: userOk },
		);
		expect(text).not.toContain("Spirit");
	});

	test("Markdown and HTML in-short lines carry the sized clause; JSON spiritOver stays boolean", () => {
		const full = buildFullReport(
			makeCompare({ guide: guideOver, user: userOk }),
			okVersion,
		);
		expect(full.plainSummary?.spiritOver).toEqual({ guide: true, user: false });
		const clause =
			"The guide reserves 201 Spirit but has only 160 available (Cast on Critical 91, Blink 60, Convalescence 50)";
		const md = renderMarkdown(full);
		expect(md.split("\n").find((l) => l.startsWith("In short: "))).toContain(
			clause,
		);
		const html = renderHtml(full);
		const inShort = /<p class="in-short">([^<]*)<\/p>/.exec(html)?.[1] ?? "";
		expect(inShort.replaceAll("&#39;", "'")).toContain(clause);
	});

	test("HTML attention box lists the Spirit item first", () => {
		const full = buildFullReport(
			makeCompare({ guide: guideOver, user: userOk }),
			badVersion,
		);
		const html = renderHtml(full);
		const box =
			/<div class="attention"[^>]*>([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "";
		const kinds = [
			...box.matchAll(/<span class="att-kind">([^<]*)<\/span>/g),
		].map((m) => m[1]);
		expect(kinds.length).toBeGreaterThan(1);
		expect(kinds[0]).toBe("Spirit");
		expect(kinds).toContain("Version");
	});

	test("[R-11e] a gem whose buff an item grants too is not counted, and the table says why", () => {
		const user: BuildSpirit = {
			total: 160,
			reserved: 170,
			unreserved: -10,
			groups: [
				{ group: 1, name: "Eternal Rage", reserved: 107, notCounted: true },
				{ group: 2, name: "Blink", reserved: 70 },
				{ group: 3, name: "War Banner", reserved: 100 },
				{ group: 4, name: "War Banner", reserved: 120, notCounted: true },
			],
		};
		const full = buildFullReport(
			makeCompare({ guide: userOk, user }),
			okVersion,
		);
		const md = renderMarkdown(full);
		const why = "not counted: an item or passive already grants it";
		expect(md).toContain(`| Eternal Rage | — | 0 (107 ${why}) |`);
		expect(md).toContain(`| War Banner | — | 100 (120 ${why}) |`);
		expect(md).toContain(
			"You reserve 170 Spirit but have only 160 available (War Banner 100, Blink 70)",
		);
	});
});
