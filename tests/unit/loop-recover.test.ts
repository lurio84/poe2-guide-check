import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import type { CompareReport, FailedChange } from "../../src/compare/types.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { failedChangesWarning } from "../../src/report/failed-changes.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-08-recover (spec/R-08-recover.md) without the engine: how a change that failed is classified and counted.

const NOTE = "Path of Building failed on this change";
const ring = (name: string): ItemFact => ({
	name,
	rarity: "UNIQUE",
	text: `Rarity: UNIQUE\n${name}\nRing\nImplicits: 0`,
});
const item = (slot: string, user: string, guide: string): DiffUnit => ({
	kind: "item",
	slot,
	user: ring(user),
	guide: ring(guide),
	sameName: false,
});
const row = (key: string, ehpPercent: number) => ({
	key,
	category: "Item",
	name: key,
	dps: 0,
	dpsPercent: 0,
	ehp: ehpPercent,
	ehpPercent,
	zero: false,
});
const RINGS = [
	item("Ring 1", "Praxis", "Dream Fragments"),
	item("Ring 2", "Kalandra's Touch", "Ming's Heart"),
	item("Belt", "Headhunter", "Mageblood"),
];
const ROWS = [
	row("slot:Ring 1", 5),
	row("slot:Ring 2", 4),
	row("slot:Belt", 3),
];
const classified = (failedLoops?: ReadonlySet<string>) =>
	classifyUnits({
		units: RINGS,
		rows: ROWS,
		weaponSetMapping: "identity",
		userFlags: userFlagsFor("identity", false),
		guideGroups: [],
		loopResults: [],
		...(failedLoops ? { failedLoops } : {}),
	});

const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};
const report = (failedChanges?: FailedChange[]): CompareReport => {
	const side = {
		group: 1,
		gem: "Spark",
		CombinedDPS: 10,
		FullDPS: 0,
		TotalDPS: 10,
		minion: null,
	};
	return {
		basis: {
			config: "each build's own active set",
			preset: "none",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: side, user: side },
		dpsComparable: true,
		config: [],
		units: classified(new Set(["slotset:Ring 1+Ring 2"])).units,
		rows: [row("slot:Belt", 3)],
		unmappedRows: [],
		...(failedChanges ? { failedChanges } : {}),
	} as unknown as CompareReport;
};
const LOST: FailedChange = {
	id: "slotset:Ring 1+Ring 2",
	error: "bridge.lua:431: restore mismatch",
};

describe("changes the engine failed on (R-08-recover)", () => {
	test("[R-08-recover] every unit of the failed request says so and keeps its rows claimed", () => {
		const { units, unmappedRows } = classified(
			new Set(["slotset:Ring 1+Ring 2"]),
		);
		expect(units.map((u) => [u.measuredBy, "note" in u && u.note])).toEqual([
			["none", NOTE],
			["none", NOTE],
			["compare", false],
		]);
		expect(unmappedRows).toEqual([]);
	});

	test("[R-08-recover] the count reaches Markdown, HTML and the MCP summary", () => {
		const one = failedChangesWarning([LOST]);
		expect(one).toBe(
			'1 change could not be measured: Path of Building failed on it. It is marked "not measured" in the checklist; the other numbers are not affected.',
		);
		expect(failedChangesWarning([LOST, { ...LOST, id: "x" }])).toBe(
			'2 changes could not be measured: Path of Building failed on them. They are marked "not measured" in the checklist; the other numbers are not affected.',
		);
		const full = buildFullReport(report([LOST]), version);
		const md = renderMarkdown(full);
		expect(md).toContain(`> ⚠ ${one}`);
		expect(
			md.match(new RegExp(`not measured[^\\n]*${NOTE}`, "g")),
		).toHaveLength(2);
		expect(renderHtml(full)).toContain("1 change could not be measured");
		expect(JSON.parse(summarize(report([LOST]), "r.md"))).toMatchObject({
			failedChangesWarning: one,
			failedChanges: [LOST],
		});
	});

	test("[R-08-recover] nothing is said when nothing failed", () => {
		expect(failedChangesWarning(undefined)).toBeUndefined();
		const full = buildFullReport(report(), version);
		expect(renderMarkdown(full)).not.toContain("could not be measured");
		expect(summarize(report(), "r.md")).not.toContain("failedChanges");
	});
});
