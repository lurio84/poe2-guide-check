import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import type { ConfigDiffUnit } from "../../src/diff/config.ts";
import type { BuildFactsWithConfig } from "../../src/diff/config-types.ts";
import { type BuildDiff, diffBuilds, readFacts } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-07 config part through the engine: facts invariants and exact unit lists on F1-F3. Expected
// values come from the engine probe (post-load `configTab.input` against varList defaults,
// %TEMP%/r07-config-probe.json, 2026-11-29), not from the XML: PoB2 seeds every default into
// `input` (`ConfigTab.lua:1317-1334`). Contract: contracts/R-07-config.md.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
type Loaded = { buildId: number };

const KINDS = new Set(["config", "custom-mods"]);
const configUnits = (d: BuildDiff) =>
	d.units.filter((u) => KINDS.has(u.kind)) as unknown as ConfigDiffUnit[];
const keysOf = (us: ConfigDiffUnit[]) =>
	us.map((u) => (u.kind === "config" ? u.key : "<custom-mods>"));
const unit = (us: ConfigDiffUnit[], key: string) =>
	us.find((u) => u.kind === "config" && u.key === key);

// Keys differing per pair (probe 2026-11-29), already in byte order.
const EXPECTED: Record<string, string[]> = {
	F1: [
		"DisableEHPGainOnBlock",
		"conditionCritRecently",
		"conditionEnemyBleeding",
		"conditionEnemyBlinded",
		"conditionEnemyChilled",
		"conditionEnemyIgnited",
		"flameWallAddedDamage",
		"multiplierNearbyEnemies",
		"multiplierNearbyRareOrUniqueEnemies",
		"questAct 3Venom CryptsVenom Draught",
		"questAct 4Halls Of The DeadNgamahu's Test",
		"questAct 4Halls Of The DeadTasalio's Test",
		"questAct 4Halls Of The DeadTawhoa's Test",
		"questInterlude 2QimahSeven Pillars",
	],
	F2: [
		"DisableEHPGainOnBlock",
		"buffOnslaught",
		"conditionCritInPast8Sec",
		"conditionEnemyBleeding",
		"conditionEnemyIgnited",
		"conditionEnemyShocked",
		"conditionFullLife",
		"conditionGainedPowerChargeRecently",
		"conditionHaveEnergyShield",
		"conditionNonCritRecently",
		"enemyDistance",
		"multiplierCombo",
		"multiplierNearbyEnemies",
		"multiplierNearbyRareOrUniqueEnemies",
		"multiplierRage",
		"questAct 2Valley of the TitansMedallion",
		"<custom-mods>",
	],
	F3: [
		"DisableEHPGainOnBlock",
		"conditionCritRecently",
		"conditionEnemyBleeding",
		"conditionEnemyBlinded",
		"conditionEnemyChilled",
		"conditionEnemyDazed",
		"conditionEnemyIgnited",
		"multiplierNearbyEnemies",
		"multiplierNearbyRareOrUniqueEnemies",
		"multiplierRage",
		"questAct 2Valley of the TitansMedallion",
		"questAct 3Venom CryptsVenom Draught",
		"useEnduranceCharges",
		"useFrenzyCharges",
		"usePowerCharges",
		"windDancerStacks",
	],
};

describe("config diff through the engine (R-07)", () => {
	let host: EngineHost;
	const diffPair = async (pair: string) => {
		const g = await host.call<Loaded>("load", {
			xml: xmlOf(`${pair}/guide.txt`),
		});
		const u = await host.call<Loaded>("load", {
			xml: xmlOf(`${pair}/user.txt`),
		});
		return diffBuilds(host, g.buildId, u.buildId);
	};
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	for (const pair of ["F1", "F2", "F3"]) {
		test(`[R-07] ${pair}: exact config unit keys, options before custom mods`, async () => {
			const d = await diffPair(pair);
			expect(keysOf(configUnits(d))).toEqual(EXPECTED[pair]);
		});
	}

	test("[R-07] facts: set options only, sorted, no value at its default, read-only and stable", async () => {
		for (const side of ["F1/guide", "F2/guide", "F3/user"]) {
			const { buildId } = await host.call<Loaded>("load", {
				xml: xmlOf(`${side}.txt`),
			});
			const before = await host.call<{ output: Record<string, unknown> }>(
				"calc",
				{ buildId },
			);
			const a = (await readFacts(host, buildId)) as BuildFactsWithConfig;
			const b = (await readFacts(host, buildId)) as BuildFactsWithConfig;
			const after = await host.call<{ output: Record<string, unknown> }>(
				"calc",
				{ buildId },
			);
			expect(b).toEqual(a);
			expect(after.output).toEqual(before.output);
			const c = a.config;
			expect(c.configSetId).toBe("1");
			const keys = c.options.map((o) => o.key);
			expect(keys).toEqual(
				[...keys].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)),
			);
			expect(new Set(keys).size).toBe(keys.length);
			for (const o of c.options) {
				expect(o.value).not.toBe(o.default);
				if (o.type === "check" && o.default !== true)
					expect(o.value).not.toBe(false);
				if (o.type === "count") expect(o.value).not.toBe(0);
			}
		}
	});

	test("[R-07] F2: values per side, unset = null (false, count 0 and absent alike)", async () => {
		const us = configUnits(await diffPair("F2"));
		expect(unit(us, "enemyDistance")).toMatchObject({
			type: "count",
			guide: 19,
			user: null,
		});
		expect(unit(us, "multiplierRage")).toMatchObject({
			type: "count",
			guide: 30,
			user: null,
		});
		expect(unit(us, "multiplierCombo")).toMatchObject({
			guide: 10,
			user: null,
		});
		expect(unit(us, "multiplierNearbyEnemies")).toMatchObject({
			guide: null,
			user: 1,
		});
		expect(unit(us, "buffOnslaught")).toMatchObject({
			type: "check",
			guide: true,
			user: null,
		});
		expect(unit(us, "DisableEHPGainOnBlock")).toMatchObject({
			guide: null,
			user: true,
		});
		expect(unit(us, "questAct 2Valley of the TitansMedallion")).toMatchObject({
			type: "list",
			guide: "30% increased Charm Effect Duration\n\t+1 Charm Slot",
			user: "30% increased Charm Charges Gained\n\t+1 Charm Slot",
			default: "None",
		});
		expect(us.at(-1)).toEqual({
			kind: "custom-mods",
			guide: [
				{
					title: "Default",
					text: "Runic Meridians\n+44% Lightning Resistance\n\nMantra Buff\nGain 69% of Damage as Chaos Damage",
				},
			],
			user: [],
		});
	});

	test("[R-07] F3: countAllowZero absent vs 3 is a unit (guide null)", async () => {
		const us = configUnits(await diffPair("F3"));
		expect(unit(us, "windDancerStacks")).toMatchObject({
			type: "countAllowZero",
			guide: null,
			user: 3,
		});
	});

	test("[R-07] a build against itself gives no config units", async () => {
		const a = await host.call<Loaded>("load", { xml: xmlOf("F2/guide.txt") });
		const b = await host.call<Loaded>("load", { xml: xmlOf("F2/guide.txt") });
		const d = await diffBuilds(host, a.buildId, b.buildId);
		expect(
			(d.guide as BuildFactsWithConfig).config.options.length,
		).toBeGreaterThan(0);
		expect(configUnits(d)).toEqual([]);
	});
});
