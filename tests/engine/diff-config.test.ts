import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import type { ConfigDiffUnit } from "../../src/diff/config.ts";
import type { BuildFactsWithConfig } from "../../src/diff/config-types.ts";
import { type BuildDiff, diffBuilds, readFacts } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-07 config part through the engine: facts invariants and exact unit lists on F5 and F7. Expected
// values come from the engine probe (post-load `configTab.input` against varList defaults), not from the
// XML: PoB2 seeds every default into `input` (`ConfigTab.lua:1317-1334`). Contract: contracts/R-07-config.md.
// Moved off the 0.5 fixtures F1-F3 on 2026-12-21 (engine probe at the current pin): F7's guide carries
// guide config and custom mods (was F2), and its user a countAllowZero option the guide lacks (was F3).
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

// Keys differing per pair (probe 2026-12-21), already in byte order. PoB2 v0.27.0 (#2951/#2970)
// removed the quest config options, so no quest* key appears (spec R-09q).
const EXPECTED: Record<string, string[]> = {
	F5: ["conditionUsedWarcryRecently"],
	F7: [
		"DisableEHPGainOnBlock",
		"buffArcaneSurge",
		"conditionCritRecently",
		"conditionEnemyBleeding",
		"conditionEnemyChilled",
		"conditionEnemyIgnited",
		"conditionEnemyShocked",
		"conditionMoving",
		"conditionShockEffect",
		"multiplierNearbyEnemies",
		"multiplierNearbyRareOrUniqueEnemies",
		"<custom-mods>",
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

	for (const pair of ["F5", "F7"]) {
		test(`[R-07] ${pair}: exact config unit keys, options before custom mods`, async () => {
			const d = await diffPair(pair);
			expect(keysOf(configUnits(d))).toEqual(EXPECTED[pair]);
		});
	}

	test("[R-07] facts: set options only, sorted, no value at its default, read-only and stable", async () => {
		for (const side of ["F5/guide", "F7/guide", "F7/user"]) {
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

	test("[R-07] F7: values per side, unset = null (false, count 0 and absent alike)", async () => {
		const us = configUnits(await diffPair("F7"));
		expect(unit(us, "conditionShockEffect")).toMatchObject({
			type: "count",
			guide: 100,
			user: null,
		});
		expect(unit(us, "multiplierNearbyEnemies")).toMatchObject({
			type: "count",
			guide: null,
			user: 1,
		});
		expect(unit(us, "buffArcaneSurge")).toMatchObject({
			type: "check",
			guide: true,
			user: null,
		});
		expect(unit(us, "conditionEnemyShocked")).toMatchObject({
			type: "check",
			guide: true,
			user: null,
		});
		expect(unit(us, "DisableEHPGainOnBlock")).toMatchObject({
			guide: null,
			user: true,
		});
		// PoB2 v0.27.0 (#2951/#2970): no quest config option, so no quest unit (spec R-09q).
		expect(unit(us, "questAct 2Valley of the TitansMedallion")).toBeUndefined();
		expect(us.at(-1)).toEqual({
			kind: "custom-mods",
			guide: [
				{
					title: "Default",
					text: "30% increased critical hit chance\n10% increased skill speed\n5% increased movement speed\n37% more damage\n290% increased critical damage bonus\n44% increased critical hit chance",
				},
			],
			user: [],
		});
	});

	test("[R-07] F7: countAllowZero absent vs 1 is a unit (guide null)", async () => {
		const us = configUnits(await diffPair("F7"));
		expect(unit(us, "multiplierNearbyRareOrUniqueEnemies")).toMatchObject({
			type: "countAllowZero",
			guide: null,
			user: 1,
		});
	});

	test("[R-07] a build against itself gives no config units", async () => {
		const a = await host.call<Loaded>("load", { xml: xmlOf("F7/guide.txt") });
		const b = await host.call<Loaded>("load", { xml: xmlOf("F7/guide.txt") });
		const d = await diffBuilds(host, a.buildId, b.buildId);
		expect(
			(d.guide as BuildFactsWithConfig).config.options.length,
		).toBeGreaterThan(0);
		expect(configUnits(d)).toEqual([]);
	});
});
