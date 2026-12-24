import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { dealsNoWarning } from "../../src/report/deals-no.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const decodeHtml = (s: string) =>
	s
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;|&apos;/g, "'")
		.replace(/&amp;/g, "&");

const baseCompare = {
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
			gem: "Frostbolt",
			CombinedDPS: 1000,
			FullDPS: 1000,
			TotalDPS: 1000,
		},
		user: {
			group: 1,
			gem: "Frostbolt",
			CombinedDPS: 900,
			FullDPS: 900,
			TotalDPS: 900,
		},
	},
	dpsComparable: true,
	config: [],
	units: [],
	rows: [],
	unmappedRows: [],
} as unknown as CompareReport;

const version: VersionCheck = {
	tree: { guide: "0_5", user: "0_5", same: true },
	target: { guide: "0_5", user: "0_5", same: true },
	ok: true,
	warnings: ["Existing version warning"],
};

describe("R-37 main-skill DealNo* warning", () => {
	test("[R-37] formats user and guide-only warnings listing every flagged damage type", () => {
		expect(dealsNoWarning({ guide: {}, user: {} })).toBeUndefined();
		expect(
			dealsNoWarning({ guide: { dealsNo: [] }, user: { dealsNo: [] } }),
		).toBeUndefined();
		expect(
			dealsNoWarning({
				guide: {},
				user: { dealsNo: ["Elemental"] },
			}),
		).toBe(
			"Your main skill deals no Elemental damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add Elemental damage measure 0 % for it.",
		);
		expect(
			dealsNoWarning({
				guide: { dealsNo: ["Fire"] },
				user: { dealsNo: ["Elemental", "Chaos"] },
			}),
		).toBe(
			"Your main skill deals no Elemental or Chaos damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add Elemental or Chaos damage measure 0 % for it.",
		);
		expect(
			dealsNoWarning({
				guide: { dealsNo: ["Physical", "Fire", "Chaos"] },
				user: {},
			}),
		).toBe(
			"Guide's main skill deals no Physical, Fire or Chaos damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add Physical, Fire or Chaos damage measure 0 % for it.",
		);
	});

	test("[R-37] parity across Markdown, HTML, JSON warnings and MCP summary while keeping existing warnings", () => {
		const cleanFull = buildFullReport(baseCompare, version);
		const cleanMd = renderMarkdown(cleanFull);
		const cleanHtml = renderHtml(cleanFull, NO_ART);
		const cleanJson = reportJson(baseCompare, cleanFull) as Record<
			string,
			unknown
		>;
		const cleanSummary = JSON.parse(
			summarize(baseCompare, "r.json", { versionWarnings: version.warnings }),
		) as Record<string, unknown>;

		expect(cleanMd).not.toMatch(/deals no/);
		expect(cleanHtml).not.toMatch(/deals no/);
		expect("warnings" in cleanJson).toBe(false);
		expect("dealsNoWarning" in cleanSummary).toBe(false);
		expect(cleanSummary.versionWarnings).toEqual(["Existing version warning"]);

		const userFlagged: CompareReport = {
			...baseCompare,
			mainSkill: {
				guide: baseCompare.mainSkill.guide,
				user: {
					...baseCompare.mainSkill.user,
					dealsNo: ["Elemental", "Chaos"],
				},
			},
		};
		const expectedUserWarning =
			"Your main skill deals no Elemental or Chaos damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add Elemental or Chaos damage measure 0 % for it.";
		const userFull = buildFullReport(userFlagged, version);
		const userMd = renderMarkdown(userFull);
		const userHtml = renderHtml(userFull, NO_ART);
		const userJson = reportJson(userFlagged, userFull) as Record<
			string,
			unknown
		>;
		const userSummary = JSON.parse(
			summarize(userFlagged, "r.json", { versionWarnings: version.warnings }),
		) as Record<string, unknown>;

		expect(userMd).toContain("> ⚠ Existing version warning");
		expect(userMd).toContain(`> ⚠ ${expectedUserWarning}`);
		expect(userHtml).toContain("Existing version warning");
		expect(userHtml).toContain(expectedUserWarning);
		expect(userJson.warnings).toEqual([expectedUserWarning]);
		expect(userSummary.versionWarnings).toEqual(["Existing version warning"]);
		expect(userSummary.dealsNoWarning).toBe(expectedUserWarning);

		const guideFlagged: CompareReport = {
			...baseCompare,
			mainSkill: {
				guide: {
					...baseCompare.mainSkill.guide,
					dealsNo: ["Elemental"],
				},
				user: baseCompare.mainSkill.user,
			},
		};
		const expectedGuideWarning =
			"Guide's main skill deals no Elemental damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add Elemental damage measure 0 % for it.";
		const guideFull = buildFullReport(guideFlagged, version);
		expect(renderMarkdown(guideFull)).toContain(`> ⚠ ${expectedGuideWarning}`);
		expect(decodeHtml(renderHtml(guideFull, NO_ART))).toContain(
			expectedGuideWarning,
		);
		expect(
			(reportJson(guideFlagged, guideFull) as Record<string, unknown>).warnings,
		).toEqual([expectedGuideWarning]);
		expect(
			(JSON.parse(summarize(guideFlagged, "r.json")) as Record<string, unknown>)
				.dealsNoWarning,
		).toBe(expectedGuideWarning);
	});
});

describe("R-37 the item that stops the damage", () => {
	const item = (slot: string, side: "guide" | "user", mods: string[]) => ({
		kind: "item",
		slot,
		guide: null,
		user: null,
		[side]: {
			name: "Screamcatcher",
			rarity: "UNIQUE",
			text: ["Rarity: UNIQUE", "Screamcatcher", ...mods].join("\n"),
		},
	});
	const MOD = "{range:0.5}Deal no Elemental Damage";
	const user = { user: { dealsNo: ["Elemental"] } };

	test("[R-37] a worn item with the mod is named, with its slot", () => {
		expect(
			dealsNoWarning(user, { units: [item("Weapon 1", "user", [MOD])] }),
		).toBe(
			'Your main skill deals no Elemental damage because of your Weapon 1, Screamcatcher ("Deal no Elemental Damage"): item mods and runes that add Elemental damage measure 0 % until you change it.',
		);
		expect(
			dealsNoWarning(
				{ guide: { dealsNo: ["Elemental"] } },
				{ units: [item("Weapon 1", "guide", [MOD])] },
			),
		).toBe(
			"Guide's main skill deals no Elemental damage because of the guide's Weapon 1, Screamcatcher (\"Deal no Elemental Damage\"): item mods and runes that add Elemental damage measure 0 % for it.",
		);
	});

	test("[R-37] no item is blamed when it is the other build's, in the other weapon set, or covers only part of it", () => {
		const generic = dealsNoWarning(user);
		expect(generic).toContain("by the skill itself or a support");
		for (const units of [
			[item("Weapon 1", "guide", [MOD])],
			[item("Weapon 1 Swap", "user", [MOD])],
			[item("Weapon 1", "user", ["Deal no Chaos Damage"])],
		])
			expect(dealsNoWarning(user, { units })).toBe(generic);
		const both = { user: { dealsNo: ["Elemental", "Chaos"] } };
		expect(
			dealsNoWarning(both, { units: [item("Weapon 1", "user", [MOD])] }),
		).toBe(dealsNoWarning(both));
	});
});
