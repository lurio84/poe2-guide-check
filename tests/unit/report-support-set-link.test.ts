import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const row = (key: string, name: string, dpsPercent: number): Row => ({
	key,
	category: "Support gem",
	name,
	dps: 0,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const setUnit = (op: "add" | "remove", name: string, rowKeys: string[]) =>
	({
		kind: "support",
		op,
		name,
		groupKey: "ThrashingVinesPlayer",
		groupOccurrence: 1,
		measuredBy: "loop",
		setKey: "gem-set-swap:1:a->b",
		dpsPct: 13.7,
		ehpPct: 0,
		rowKeys,
	}) as unknown as ClassifiedUnit;

function makeCompare(): CompareReport {
	const skill = {
		group: 1,
		gem: "Ice Shot",
		CombinedDPS: 1,
		FullDPS: 0,
		TotalDPS: 1,
	};
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill, user: skill },
		dpsComparable: true,
		config: [],
		units: [
			setUnit("remove", "Physical Mastery", []),
			setUnit("add", "Brutality II", ["support:5:Brutality II"]),
			setUnit("add", "Prolonged Duration II", []),
		],
		rows: [row("support:5:Brutality II", "Brutality II", 30)],
		unmappedRows: [],
	} as unknown as CompareReport;
}

describe("support single-swap row and support-set row are linked", () => {
	const full = buildFullReport(makeCompare(), okVersion);
	const ranked = full.rankedDifferences;
	const single = ranked.findIndex((e) => e.key === "support:5:Brutality II");
	const loop = ranked.findIndex((e) => e.source === "loop");

	test("both rows stay, with their own values, and point at each other", () => {
		expect(single).toBeGreaterThanOrEqual(0);
		expect(loop).toBeGreaterThanOrEqual(0);
		expect(ranked[single]?.dpsPercent).toBe(30);
		expect(ranked[loop]?.dpsPercent).toBe(13.7);
		expect(ranked[single]?.relatedRanks).toEqual([loop + 1]);
		expect(ranked[loop]?.relatedRanks).toEqual([single + 1]);
	});

	test("Markdown and HTML carry the relation", () => {
		const md = renderMarkdown(full);
		expect(md).toContain(`also in the support-set row #${loop + 1}`);
		expect(md).toContain(`single-swap rows: #${single + 1} (Brutality II)`);
		const html = renderHtml(full, NO_ART);
		expect(html).toContain(`also in the support-set row #${loop + 1}`);
		expect(html).toContain(`single-swap rows: #${single + 1} (Brutality II)`);
	});
});
