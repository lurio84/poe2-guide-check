import { describe, expect, test } from "vitest";
import { configLabel, questLabel } from "../../src/compare/report.ts";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// The PoB2 quest config keys before v0.27.0 (R-09q removed them from src/config/rules.ts; the
// R-11 labels stay for older saved builds).
const QUEST_KEYS = [
	"questAct 1ClearfellBeira",
	"questAct 1FreythornKing In The Mists",
	"questAct 1Ogham ManorCandlemass",
	"questAct 2Spires of DesharSisters of Garukhan Shrine",
	"questAct 3Azak BogIgnagduk",
	"questAct 3Jiquani's MachinariumBlackjaw",
	"questAct 4Eye of HinekoraSilent Hall",
	"questInterlude 2Khari CrossingMolten Shrine",
	"questInterlude 3Kriar VillageLythara",
	"questAct 2Valley of the TitansMedallion",
	"questAct 3Venom CryptsVenom Draught",
	"questAct 4Eye of HinekoraTribal Medicine",
	"questAct 4Halls Of The DeadTawhoa's Test",
	"questAct 4Halls Of The DeadTasalio's Test",
	"questAct 4Halls Of The DeadNgamahu's Test",
	"questAct 4Abandoned PrisonGoddess of Justice",
	"questInterlude 2QimahSeven Pillars",
];

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function makeRow(overrides: Partial<Row> & { key: string }): Row {
	return {
		category: "Tree",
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
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 120000,
				FullDPS: 0,
				TotalDPS: 120000,
			},
			user: {
				group: 1,
				gem: "Spark",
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

describe("report render polish (R-11a)", () => {
	test("[R-11] Ranked differences heading is printed exactly once", () => {
		const withRows = renderMarkdown(
			buildFullReport(
				makeCompare({
					rows: [makeRow({ key: "node:1", dpsPercent: 5.5, ehpPercent: 1.2 })],
				}),
				okVersion,
			),
		);
		expect(withRows.match(/^## Ranked differences$/gm)).toHaveLength(1);

		const empty = renderMarkdown(buildFullReport(makeCompare(), okVersion));
		expect(empty.match(/^## Ranked differences$/gm)).toHaveLength(1);
	});

	test("[R-11] configLabel produces readable labels for all PoB2 quest keys and unknown quest fallback", () => {
		const emptyRows = new Map<string, Row>();
		const allQuestKeys = QUEST_KEYS;
		for (const key of allQuestKeys) {
			const label = configLabel(key, emptyRows);
			expect(label, key).not.toBe(key);
			expect(label, key).not.toMatch(/^quest/);
			expect(label, key).toMatch(/^(Act|Interlude) \d+: .+ — .+$/);
		}

		expect(configLabel("questAct 1Ogham ManorCandlemass", emptyRows)).toBe(
			"Act 1: Ogham Manor — Candlemass",
		);
		expect(
			configLabel("questAct 3Jiquani's MachinariumBlackjaw", emptyRows),
		).toBe("Act 3: Jiquani's Machinarium — Blackjaw");
		expect(configLabel("questAct 3Venom CryptsVenom Draught", emptyRows)).toBe(
			"Act 3: Venom Crypts — Venom Draught",
		);
		expect(configLabel("questInterlude 2QimahSeven Pillars", emptyRows)).toBe(
			"Interlude 2: Qimah — Seven Pillars",
		);
		expect(questLabel("questAct 5Crimson KeepBoss")).toBe(
			"Act 5: Crimson Keep — Boss",
		);
		expect(questLabel("conditionEnemyShocked")).toBeNull();
	});

	test("[R-11] configLabel strips trailing diff suffix even when label or values contain ')'", () => {
		const rows = new Map<string, Row>([
			[
				"config:resistancePenalty",
				makeRow({
					key: "config:resistancePenalty",
					category: "Config",
					name: "Elemental Resistance penalty  (Act 1 (0%) -> Endgame (-60%))",
				}),
			],
			[
				"config:enemyIsBoss",
				makeRow({
					key: "config:enemyIsBoss",
					category: "Config",
					name: "Is the enemy a Boss? (Pinnacle)  (No -> Yes)",
				}),
			],
		]);

		expect(configLabel("resistancePenalty", rows)).toBe(
			"Elemental Resistance penalty",
		);
		expect(configLabel("enemyIsBoss", rows)).toBe(
			"Is the enemy a Boss? (Pinnacle)",
		);
	});

	test("[R-11] config table renders readable quest labels and falls back to the key when no label is known", () => {
		const compare = makeCompare({
			config: [
				{
					key: "questAct 1Ogham ManorCandlemass",
					label: "questAct 1Ogham ManorCandlemass",
					guide: true,
					user: null,
					setBy: "guide",
					same: false,
				},
				{
					key: "customUnlabelledFlag",
					label: "customUnlabelledFlag",
					guide: true,
					user: false,
					setBy: "both",
					same: false,
				},
				{
					key: "conditionEnemyShocked",
					label: "Enemy is Shocked",
					guide: true,
					user: null,
					setBy: "guide",
					same: false,
				},
			],
		});

		const md = renderMarkdown(buildFullReport(compare, okVersion));
		const cfg = section(md, "Config");
		const tableLines = cfg
			.split("\n")
			.filter(
				(l) =>
					l.startsWith("| ") &&
					!l.startsWith("| Option") &&
					!l.startsWith("| ---"),
			);

		expect(tableLines).toContain(
			"| Act 1: Ogham Manor — Candlemass | `questAct 1Ogham ManorCandlemass` | `true` | unset |",
		);
		expect(tableLines).toContain(
			"| customUnlabelledFlag | `customUnlabelledFlag` | `true` | `false` |",
		);
		expect(tableLines).toContain(
			"| Enemy is Shocked | `conditionEnemyShocked` | `true` | unset |",
		);
	});

	test("[R-11] summary appends (loaded config) to main-skill DPS lines only when basis.rowsConfig is realistic", () => {
		const realisticCompare = makeCompare({
			basis: {
				config: "each build's own active set",
				preset: "pinnacle-boss",
				configSetId: { guide: "1", user: "1" },
				rowsConfig: "realistic",
			},
		});
		const realisticSummary = section(
			renderMarkdown(buildFullReport(realisticCompare, okVersion)),
			"Summary",
		);
		expect(realisticSummary).toContain(
			"- **Guide main skill:** Spark (group 1, CombinedDPS: 120,000) (loaded config: the build's own saved settings, not the realistic profile)",
		);
		expect(realisticSummary).toContain(
			"- **User main skill:** Spark (group 1, CombinedDPS: 95,000) (loaded config: the build's own saved settings, not the realistic profile)",
		);

		const loadedCompare = makeCompare();
		const loadedSummary = section(
			renderMarkdown(buildFullReport(loadedCompare, okVersion)),
			"Summary",
		);
		expect(loadedSummary).toContain(
			"- **Guide main skill:** Spark (group 1, CombinedDPS: 120,000)",
		);
		expect(loadedSummary).toContain(
			"- **User main skill:** Spark (group 1, CombinedDPS: 95,000)",
		);
		expect(loadedSummary).not.toContain("(loaded config)");
	});
});
