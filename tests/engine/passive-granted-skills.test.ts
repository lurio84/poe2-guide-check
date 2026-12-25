import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { buildFullReport } from "../../src/report/render.ts";
import { CLEAN_VERSION } from "./_cards.ts";
import { groupOf } from "./_group-edits.ts";
import { edit, itemBench, xmlOf } from "./_item-edits.ts";
import { fixtureReport, pairReport, shutdownReportHost } from "./_reports.ts";

// R-08-usable item 8. F7: the guide has As the Whispers Demand, the player (same ascendancy) has not. F6 turned round:
// the guide has Hollow Form Technique with a gem and supports in its skill, the player (same ascendancy) has not.
// What PoB2 does with the skill is read from the player's XML edited by hand and loaded fresh.

const has = ["F6", "F7"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);
const PASSIVE = 1739;
const SOURCE = `Tree:${PASSIVE}`;
const KEYS = ["TotalDPS", "CombinedDPS", "FullDPS", "TotalEHP", "Life", "Mana"];

describe.skipIf(!has)("a skill a passive grants (R-08-usable)", () => {
	let host: EngineHost;
	let f7: CompareReport;
	let lacks: CompareReport;
	let owns: CompareReport;
	const bench = itemBench(() => host);
	const guide = xmlOf("F6/user.txt");
	const player = xmlOf("F6/guide.txt");
	/** The player's code with the guide's whole Hollow Form group pasted in its active skill set. */
	const pasted = edit(
		player,
		/<SkillSet id="2"[^>]*>/,
		`${/<SkillSet id="2"[^>]*>/.exec(player)?.[0]}${groupOf(guide, "Hollow Form")}`,
	);
	/** `xml` with the guide's ascendancy passives in its active tree. */
	const withPassive = (xml: string, ids: number[]) =>
		edit(
			xml,
			/(?<=<Spec [^>]*nodes=")[^"]*/,
			[
				...new Set([
					...(/<Spec [^>]*nodes="([^"]*)/.exec(xml)?.[1] ?? "").split(","),
					...ids.map(String),
				]),
			].join(","),
		);
	const facts = async (xml: string) =>
		host.call<BuildFacts>("facts", { buildId: await bench.load(xml) });
	const sources = async (xml: string) =>
		(await facts(xml)).skills.groups.map((g) => g.source);
	const grantedRow = (r: CompareReport, passive: number): Row => {
		const rows = r.rows.filter((x) => x.grantedBy?.passive === passive);
		expect(rows).toHaveLength(1);
		return rows[0] as Row;
	};

	beforeAll(async () => {
		host = new EngineHost();
		const ascendancy = (await facts(guide)).tree.nodes
			.filter((n) => n.ascendancy)
			.map((n) => n.id);
		expect(ascendancy).toContain(PASSIVE);
		const allocated = withPassive(player, ascendancy);
		f7 = await fixtureReport("F7", "pinnacle-boss");
		lacks = await pairReport("F6-turned", guide, player, "pinnacle-boss");
		owns = await pairReport("F6-form", guide, allocated, "pinnacle-boss");
		await shutdownReportHost();
	}, 600_000);
	afterAll(async () => {
		await host?.shutdown();
	});

	test("[R-08-usable] PoB drops the guide's group from a build without the passive, and keeps it with the passive", async () => {
		expect(pasted).toContain(`source="${SOURCE}"`);
		expect(await sources(pasted)).not.toContain(SOURCE);
		const today = await bench.totals(await bench.load(player), KEYS);
		expect(await bench.totals(await bench.load(pasted), KEYS)).toEqual(today);
		const nodes = (await facts(guide)).tree.nodes
			.filter((n) => n.ascendancy)
			.map((n) => n.id);
		expect(await sources(withPassive(pasted, nodes))).toContain(SOURCE);
	}, 120_000);

	test("[R-08-usable] without the passive the row is locked: no rank, no card, one Checklist line", () => {
		const row = grantedRow(lacks, PASSIVE);
		expect(row).toMatchObject({
			grantedBy: {
				item: "Hollow Form Technique",
				slot: "Martial Artist",
				passive: PASSIVE,
			},
			locked: { until: ["Hollow Form Technique"] },
		});
		expect(row.needs).toBeUndefined();
		expect(row.flags).toBeUndefined();
		const units = lacks.units.filter(
			(u) => u.kind === "skill-group" && u.name === "Hollow Form",
		);
		expect(units).toEqual([
			expect.objectContaining({
				op: "add",
				measuredBy: "none",
				note: "it is locked until you take Hollow Form Technique",
			}),
		]);
		const full = buildFullReport(lacks, CLEAN_VERSION);
		expect(full.rankedDifferences.map((e) => e.key)).not.toContain(row.key);
		const summary = JSON.parse(summarize(lacks, "r.json")) as {
			rows: { key: string }[];
			zeroRows: string[];
		};
		expect(summary.rows.map((r) => r.key)).not.toContain(row.key);
		expect(summary.zeroRows).not.toContain(row.key);
	});

	test("[R-08-usable] with the passive the row is measured as before and says what grants it", () => {
		const row = grantedRow(owns, PASSIVE);
		expect(row.locked).toBeUndefined();
		expect(
			owns.units.filter(
				(u) =>
					u.kind === "skill-group" &&
					u.op === "add" &&
					u.name === "Hollow Form",
			),
		).toEqual([]);
	});

	test("[R-08-usable] F7: the guide's Ritual Sacrifice waits for its passive", () => {
		expect(grantedRow(f7, 30233)).toMatchObject({
			grantedBy: { item: "As the Whispers Demand", slot: "Ritualist" },
			locked: { until: ["As the Whispers Demand"] },
		});
	});
});
