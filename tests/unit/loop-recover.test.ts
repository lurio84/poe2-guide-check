import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import { withoutReplacedRows } from "../../src/compare/loop-recovery.ts";
import type { CompareReport, FailedChange } from "../../src/compare/types.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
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

	test("[R-08-recover] a change with a Compare number whose requirements could not be read has none", () => {
		const { units, unmappedRows } = classified(new Set(["slot:Belt"]));
		expect(units.at(-1)).toMatchObject({ measuredBy: "none", note: NOTE });
		expect(units.at(-1)).not.toHaveProperty("rowKeys");
		expect(unmappedRows).toEqual([]);
		const rows = ROWS as unknown as CompareReport["rows"];
		expect(
			withoutReplacedRows(rows, units, ["slot:Belt"]).map((r) => r.key),
		).not.toContain("slot:Belt");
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

	test("[R-08-recover] the Compare row of an item or a jewel that failed is left out", () => {
		const { units } = classified(new Set(["slotset:Ring 1+Ring 2"]));
		const rows = ROWS as unknown as CompareReport["rows"];
		expect(withoutReplacedRows(rows, units).map((r) => r.key)).toEqual([
			"slot:Belt",
		]);
		const jewel = (name: string, line: string): ItemFact => ({
			name,
			rarity: "UNIQUE",
			text: `Rarity: UNIQUE\n${name}\nDiamond\nImplicits: 0\n${line}`,
		});
		const jewelRow = [row("jewel:100", 5)] as unknown as CompareReport["rows"];
		const failed = classifyUnits({
			units: [
				{
					kind: "jewel",
					nodeId: 100,
					user: jewel("From Nothing", "without being connected to your tree"),
					guide: jewel("Test Jewel", "1% increased Movement Speed"),
					sameName: false,
				},
			],
			rows: jewelRow,
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
			loopResults: [],
			failedLoops: new Set(["jewel:100"]),
		});
		expect(failed.units[0]).toMatchObject({ measuredBy: "none", note: NOTE });
		expect(withoutReplacedRows(jewelRow, failed.units)).toEqual([]);
	});

	// Compare's `group:` row adds the guide's whole group next to the player's; a measured support change replaces it
	// (R-17j), so the row must not come back as advice when that change fails.
	test("[R-08-recover] the Compare group row of a support change that failed is left out", () => {
		const gem = (skillId: string, name: string, support: boolean): GemFact => ({
			skillId,
			name,
			support,
			enabled: true,
			level: 20,
			corruptLevel: 0,
			quality: 0,
		});
		const spark = gem("SparkPlayer", "Spark", false);
		const [mastery, tempo, focus] = [
			gem("SupportColdMasteryPlayer", "Cold Mastery", true),
			gem("SupportArcaneTempoPlayer", "Arcane Tempo", true),
			gem("SupportFocusPlayer", "Focus", true),
		];
		const support = (op: "add" | "remove", g: GemFact): DiffUnit => ({
			kind: "support",
			op,
			groupKey: "SparkPlayer",
			groupOccurrence: 1,
			gemKey: g.skillId ?? g.name,
			name: g.name,
			occurrence: 1,
			guide: op === "add" ? g : null,
			user: op === "add" ? null : g,
		});
		const group = (gems: GemFact[]): SkillGroupFact => ({
			label: null,
			source: null,
			set1: true,
			set2: true,
			enabled: true,
			gems,
		});
		const rows = [
			row("group:1", 3),
			row("support:1:Cold Mastery", 2),
		] as unknown as CompareReport["rows"];
		const left = (
			units: DiffUnit[],
			guide: GemFact[],
			user: GemFact[],
			failed: string[],
			measured: string[] = [],
		) => {
			const res = classifyUnits({
				units,
				rows,
				weaponSetMapping: "identity",
				userFlags: userFlagsFor("identity", false),
				guideGroups: [group([spark, ...guide])],
				userGroups: [group([spark, ...user])],
				loopResults: measured.map((id) => ({ id, dpsPct: -4, ehpPct: 0 })),
				failedLoops: new Set(failed),
			});
			expect(res.unmappedRows).toEqual([]);
			return withoutReplacedRows(rows, res.units, res.failedGroupRows).map(
				(r) => r.key,
			);
		};
		const swap = [support("add", mastery), support("remove", tempo)];
		const swapId =
			"gem-swap:1:SupportArcaneTempoPlayer#1->SupportColdMasteryPlayer#1";
		expect(left(swap, [mastery], [tempo], [swapId])).toEqual([
			"support:1:Cold Mastery",
		]);
		// Measured, the change claims the row and the ranking leaves it out itself (R-17j).
		expect(left(swap, [mastery], [tempo], [], [swapId])).toHaveLength(2);
		// One of two added supports fails and the other is measured.
		const adds = [support("add", mastery), support("add", focus)];
		const [one, two] = [mastery, focus].map((g) => `gem-add:1:${g.skillId}#1`);
		expect(
			left(adds, [mastery, focus], [], [one as string], [two as string]),
		).toEqual(["support:1:Cold Mastery"]);
	});

	// Six failures were enough to put the summary of a real pair over its limit, and MCP answered with an error.
	test("[R-08-recover] the MCP summary lists the first three, short, and the total", () => {
		const many = Array.from({ length: 20 }, (_, i) => ({
			id: `gem-set-swap:${i}:${"SupportSomethingLongPlayer#1+".repeat(9)}`,
			error: `bridge.lua:550: ${"changed ".repeat(40)}`,
		}));
		const { failedChanges, ...rest } = JSON.parse(
			summarize(report(many), "r.md"),
		);
		expect(rest.failedChangesTotal).toBe(20);
		expect(rest.failedChangesWarning).toMatch(/^20 changes could not/);
		expect(failedChanges).toHaveLength(3);
		expect(failedChanges[2].id).toMatch(/^gem-set-swap:2:.*…$/);
		expect(JSON.stringify(failedChanges).length).toBeLessThan(850);
	});

	test("[R-08-recover] nothing is said when nothing failed", () => {
		expect(failedChangesWarning(undefined)).toBeUndefined();
		const full = buildFullReport(report(), version);
		expect(renderMarkdown(full)).not.toContain("could not be measured");
		expect(summarize(report(), "r.md")).not.toContain("failedChanges");
	});
});
