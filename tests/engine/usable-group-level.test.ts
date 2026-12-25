import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";
import { buildFullReport } from "../../src/report/render.ts";
import { CLEAN_VERSION } from "./_cards.ts";
import { groupOf } from "./_group-edits.ts";
import { impact } from "./_guide-edits.ts";
import { edit, itemBench, TOL, xmlOf } from "./_item-edits.ts";
import { pairReport, shutdownReportHost } from "./_reports.ts";

// R-08-usable item 5 for whole groups, on F7 with the player put at level 70: the guide's Enfeeble group has its gem
// at level 20, for level 90. Expected values: the player's XML with the group pasted at each level, loaded fresh.

const has = existsSync("tests/fixtures/F7/user.txt");
const GEM = "Enfeeble";
const LEVEL = 70;

describe.skipIf(!has)("a guide group above the player's level", () => {
	let host: EngineHost;
	let report: CompareReport;
	const bench = itemBench(() => host);
	const guide = xmlOf("F7/guide.txt");
	const player = edit(
		xmlOf("F7/user.txt"),
		/(?<=<Build [^>]*\blevel=")\d+/,
		String(LEVEL),
	);
	/** The player's code with the guide's group, its curse at `level`, corrupted (one level more) as the guide has it or not. */
	const withGroup = (level: number, corruptLevel: number) =>
		edit(
			player,
			"</SkillSet>",
			`${groupOf(guide, GEM).replace(/<Gem [^>]*>/, (gem) =>
				gem
					.replace(/ level="\d+"/, ` level="${level}"`)
					.replace(/ corruptLevel="\d+"/, ` corruptLevel="${corruptLevel}"`),
			)}</SkillSet>`,
		);
	const row = (): Row => {
		const found = report.rows.filter(
			(r) => r.key.startsWith("group:") && r.name.startsWith(GEM),
		);
		expect(found).toHaveLength(1);
		return found[0] as Row;
	};
	/** The character level PoB2's data asks for at a level of the gem. */
	const asksFor = (level: number): number => {
		const data = readFileSync(
			join(runtimePaths().pob2, "src/Data/Skills/act_int.lua"),
			"utf8",
		);
		const skill = data.slice(data.indexOf(`skills["${GEM}Player"]`));
		return Number(
			new RegExp(`\\[${level}\\] = \\{ levelRequirement = (\\d+)`).exec(
				skill,
			)?.[1],
		);
	};

	beforeAll(async () => {
		report = await pairReport("F7-level-70", guide, player, "pinnacle-boss");
		await shutdownReportHost();
		host = new EngineHost();
	}, 600_000);
	afterAll(async () => {
		await host?.shutdown();
	});

	test("[R-08-usable] the group is measured again with its gem at the highest level that works", async () => {
		const r = row();
		expect(r.needs).toContainEqual(
			expect.objectContaining({ what: "level", own: true, have: LEVEL }),
		);
		const now = r.usableNow;
		expect(now?.level).toBeGreaterThan(1);
		const level = now?.level ?? 0;
		// The guide's own corruption is not the player's to have now.
		expect(now?.corruptLevel).toBeUndefined();
		for (const [at, corruptLevel, pct] of [
			[20, 1, { dps: r.dpsPercent, ehp: r.ehpPercent }],
			[level, 0, { dps: now?.dpsPct ?? 0, ehp: now?.ehpPct ?? 0 }],
		] as const) {
			const changed = withGroup(at, corruptLevel);
			const real = await impact(bench, report, player, changed);
			expect(Math.abs(pct.dps - real.dps), `DPS at ${at}`).toBeLessThan(TOL);
			expect(Math.abs(pct.ehp - real.ehp), `EHP at ${at}`).toBeLessThan(TOL);
		}
	}, 180_000);

	test("[R-08-usable] it is the last gem level the character can use", async () => {
		const level = row().usableNow?.level ?? 0;
		expect(asksFor(level)).toBeLessThanOrEqual(LEVEL);
		expect(asksFor(level + 1)).toBeGreaterThan(LEVEL);
		const met = await bench.totals(await bench.load(withGroup(level, 0)), [
			"Int",
			"ReqInt",
		]);
		expect(met.Int).toBeGreaterThanOrEqual(met.ReqInt as number);
	}, 120_000);

	test("[R-08-usable] a group that stands against one of the player's gets no level of its own", async () => {
		const buildId = await bench.load(player);
		const change = {
			id: "g",
			kind: "group",
			guideGroup: Number(row().key.slice("group:".length)),
		};
		const usable = async (more: object) => {
			const { changes } = await host.call<{
				changes: { usable?: { level: number } }[];
			}>("requirements", {
				buildId,
				xml: guide,
				changes: [{ ...change, ...more }],
			});
			return changes[0]?.usable?.level;
		};
		expect(await usable({})).toBe(row().usableNow?.level);
		expect(await usable({ replaces: 1 })).toBeUndefined();
	}, 120_000);

	test("[R-08-usable] the ranked change carries that level", () => {
		const { key, usableNow } = row();
		const entry = buildFullReport(report, CLEAN_VERSION).rankedDifferences.find(
			(d) => d.key === key,
		);
		expect(entry).toMatchObject({ usableNow });
	});
});
