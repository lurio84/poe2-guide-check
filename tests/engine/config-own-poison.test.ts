import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type { ConfigSignalsResult } from "../../src/config/signals.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";
import {
	addMod,
	itemBench,
	pct,
	TOL,
	type Totals,
	xmlOf,
} from "./_item-edits.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09x (spec/R-09.md). F4's guide poisons only through First Sting: "against Enemies that are not Poisoned".

const KEY = "conditionEnemyPoisoned";
const GUIDE = xmlOf("F4/guide.txt");
const USER = xmlOf("F4/user.txt");
const GUIDE_RING = 5;
const USER_RING = 7;

const rowOf = (r: CompareReport, side: "guide" | "user") =>
	r.realisticConfig?.[side].rows.find((x) => x.key === KEY);

describe("[R-09x] the box stays off when it would take poison from the main skill", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});
	const { report, oracle, load } = itemBench(() => host);

	/** PoB's totals for `xml` loaded on its own, under `values`. */
	async function fresh(xml: string, values: object): Promise<Totals> {
		const buildId = await load(xml);
		await host.call("mutate", {
			buildId,
			kind: "configBatch",
			reset: true,
			values,
			questNodes: true,
			customMods: [],
			flasksAndCharms: "all",
		});
		const keys = ["TotalDPS", "PoisonDPS", "CombinedDPS"];
		return (await host.call<{ output: Totals }>("calc", { buildId, keys }))
			.output;
	}

	test("[R-09x] F4 guide: the box stays off, its poison counts, and First Sting is worth something to the player", async () => {
		const r = await fixtureReport("F4", "pinnacle-boss");
		const guide = r.realisticConfig?.guide.values ?? {};
		expect(KEY in guide).toBe(false);
		expect(rowOf(r, "guide")).toEqual({
			key: KEY,
			class: 3,
			status: "review",
			source:
				"Poison uptime 100 % from Thrashing Vines, but left off: ticking it lowers this build's own poison uptime to 0 %",
		});
		const off = await fresh(GUIDE, guide);
		const on = await fresh(GUIDE, { ...guide, [KEY]: true });
		expect(off.PoisonDPS).toBeGreaterThan(10_000);
		expect(on.PoisonDPS ?? 0).toBe(0);
		expect(on.TotalDPS).toBe(off.TotalDPS);
		expect(r.profiles?.realistic.guide?.CombinedDPS).toBeCloseTo(
			off.CombinedDPS ?? 0,
			6,
		);
		// The player has no poison and no row, so a passive that adds it is measured with the box off too (its worth:
		// tests/engine/dps-ailments.test.ts).
		expect(rowOf(r, "user")).toBeUndefined();
		const row = r.rows.find((x) => x.key === "node:6088");
		expect(row?.dpsPercent).toBeGreaterThan(20);
	}, 300_000);

	test("[R-09x] a poison that does not need it keeps the box on; the two sides may differ, and each row says its own", async () => {
		const other = addMod(
			USER,
			USER_RING,
			`100% chance to Poison on Hit
60% increased Magnitude of Poison you inflict on targets that are not Poisoned`,
		);
		const r = await report(GUIDE, other);
		expect(r.realisticConfig?.user.values[KEY]).toBe(true);
		expect(rowOf(r, "user")?.source).toBe(
			"Poison uptime 100 % from Thrashing Vines",
		);
		expect(KEY in (r.realisticConfig?.guide.values ?? {})).toBe(false);
		expect(rowOf(r, "guide")?.status).toBe("review");
	}, 300_000);

	test("[R-09x] First Sting and a small poison of its own: every ring adds DPS, and taking one away costs what PoB says", async () => {
		const ring = (percent: number) =>
			addMod(GUIDE, GUIDE_RING, `${percent}% chance to Poison on Hit`);
		const dps = async (xml: string) => {
			const buildId = await load(xml);
			const { signals } = await host.call<ConfigSignalsResult>(
				"configSignals",
				{ buildId, values: PRESETS["pinnacle-boss"] },
			);
			const { values } = evaluateRealisticConfig(signals, "pinnacle-boss", {
				input: {},
				customMods: [],
			});
			expect(KEY in values).toBe(false);
			return (await fresh(xml, values)).CombinedDPS ?? 0;
		};
		let before = await dps(GUIDE);
		for (const percent of [3, 5, 10, 20]) {
			const now = await dps(ring(percent));
			expect(now, `${percent} %`).toBeGreaterThan(before);
			before = now;
		}
		const r = await report(GUIDE, ring(10));
		const swap = r.units.find((u) => u.kind === "item");
		const cost = pct(
			await oracle(r, ring(10), "dps"),
			await oracle(r, GUIDE, "dps"),
		);
		expect(cost).toBeCloseTo(-0.106, 3);
		const got = swap?.measuredBy === "loop" ? swap.dpsPct : Number.NaN;
		expect(Math.abs(got - cost)).toBeLessThan(TOL);
		expect(r.rows.some((x) => x.key === `config:${KEY}`)).toBe(false);
	}, 300_000);

	test("[R-09x] with the box off, a line for hits against Poisoned Enemies counts nothing: known cost", async () => {
		const both = addMod(
			GUIDE,
			GUIDE_RING,
			"30% increased Damage with Hits against Poisoned Enemies",
		);
		const r = await report(GUIDE, both);
		const values = r.realisticConfig?.user.values ?? {};
		expect(KEY in values).toBe(false);
		const off = await fresh(both, values);
		const on = await fresh(both, { ...values, [KEY]: true });
		expect(off.TotalDPS).toBe((await fresh(GUIDE, values)).TotalDPS);
		expect(on.TotalDPS).toBeGreaterThan(off.TotalDPS ?? 0);
		expect(on.PoisonDPS ?? 0).toBe(0);
	}, 300_000);

	test("[R-09x] the second reading leaves the build as it was, and is there only for a build that poisons", async () => {
		const buildId = await load(GUIDE);
		const keys = ["TotalDPS", "PoisonDPS", "CombinedDPS"];
		const before = await host.call("calc", { buildId, keys });
		const read = async () =>
			(
				await host.call<ConfigSignalsResult>("configSignals", {
					buildId,
					values: {},
				})
			).signals.skills;
		const vines = (await read()).find((s) => s.name === "Thrashing Vines");
		expect(vines?.ailments.Poison).toBeGreaterThanOrEqual(50);
		expect(vines?.poisonChanceWhenPoisoned).toBe(0);
		expect(await host.call("calc", { buildId, keys })).toEqual(before);
		const id = await load(USER);
		const { signals } = await host.call<ConfigSignalsResult>("configSignals", {
			buildId: id,
			values: {},
		});
		expect(
			signals.skills.every((s) => s.poisonChanceWhenPoisoned === undefined),
		).toBe(true);
	}, 300_000);

	test("[R-09x] Poisoned is the only state of the enemy PoB2 asks not to have: Bleeding and Ignited need no such reading", () => {
		const cache = readFileSync(
			join(runtimePaths().pob2, "src/Data/ModCache.lua"),
			"utf8",
		);
		const asked = cache.matchAll(
			/\{actor="enemy",neg=true,type="ActorCondition",(var(?:List)?=(?:"[^"]*"|\{[^}]*\}))/g,
		);
		expect([...new Set([...asked].map((m) => m[1]))]).toEqual([
			'var="Poisoned"',
		]);
	});
});
