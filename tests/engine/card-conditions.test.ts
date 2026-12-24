import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { PresetConfig } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-10d (spec/R-10.md) and R-11i (spec/R-11.md). Oracle: the edited build XML loaded fresh, under the same
// profile values, before and after the change written by hand into the XML.
const read = (f: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));
const okVersion: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

const gemLine = (xml: string, skillId: string) => {
	const m = new RegExp(`<Gem [^>]*skillId="${skillId}"[^>]*/>`).exec(xml);
	if (!m) throw new Error(`no gem ${skillId}`);
	return m[0];
};
/** Replaces text once; the fixture must hold it. */
const swap = (xml: string, from: string, to: string) => {
	if (!xml.includes(from)) throw new Error(`not in the XML: ${from}`);
	return xml.replace(from, () => to);
};

describe("a card's number under the conditions its own change names (R-10d)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});
	const stats = async (xml: string, values: PresetConfig) => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml,
			name: "oracle",
		});
		await host.call("mutate", {
			buildId,
			kind: "configBatch",
			reset: true,
			values,
			questNodes: true,
			customMods: [],
			flasksAndCharms: "all",
		});
		const { output } = await host.call<{ output: Record<string, number> }>(
			"calc",
			{ buildId, keys: ["TotalDPS", "CombinedDPS", "CullingDPS"] },
		);
		return output;
	};
	const userValues = (r: CompareReport): PresetConfig => {
		if (!r.realisticConfig) throw new Error("no realistic profile");
		return r.realisticConfig.user.values as PresetConfig;
	};

	// The player has F4's guide build with Zenith II ("more damage while above 90 % of maximum Mana") in the main
	// skill's group where the guide has Brutality II and Prolonged Duration II, so that swap is the only difference.
	const f4 = () => {
		const guide = read("F4", "guide");
		const zenith = gemLine(read("F4", "user"), "SupportZenithPlayerTwo");
		const group =
			/<Skill (?:(?!<\/Skill>)[\s\S])*skillId="ThrashingVinesPlayer"[\s\S]*?<\/Skill>/.exec(
				guide,
			)?.[0];
		if (!group) throw new Error("no Thrashing Vines group");
		const edited = swap(
			swap(group, gemLine(group, "SupportBrutalityPlayerTwo"), zenith),
			gemLine(group, "ProlongedDurationSupportPlayerTwo"),
			"",
		);
		const user = swap(guide, group, edited);
		return { guide, user };
	};

	test.fails("[R-10d] F4 with Zenith II: the support card is measured again on Full Mana, and is no longer adopt", async () => {
		const { guide, user } = f4();
		const report = await compareReport(host, guide, user, {
			preset: "pinnacle-boss",
		});
		const full = buildFullReport(report, okVersion);
		const card = full.topDifferences.find((e) => e.key.includes("Zenith II"));
		if (!card) throw new Error("no support card");
		const stat = report.dpsStat;
		const pct = async (values: PresetConfig) => {
			const before = await stats(user, values);
			const after = await stats(guide, values);
			return ((after[stat] as number) / (before[stat] as number) - 1) * 100;
		};
		const values = userValues(report);
		expect(values.conditionFullMana ?? false).toBe(false);
		const plain = await pct(values);
		const onFullMana = await pct({ ...values, conditionFullMana: true });
		expect(plain).toBeGreaterThan(0);
		expect(onFullMana).toBeLessThan(0);

		expect(card.dpsPercent).toBeCloseTo(plain, 6);
		const check = report.cardChecks?.find((c) => c.key === card.key);
		expect(check?.conditions).toEqual([
			{
				option: "conditionFullMana",
				label: "Are you always on Full Mana?",
				on: true,
				dpsPercent: expect.closeTo(onFullMana, 6),
			},
		]);
		expect(card.verdict).toBe("depends");
		expect(renderMarkdown(full)).toContain(
			`   - Verdict: it depends on the fight. DPS ${onFullMana.toFixed(1)} % when you are always on Full Mana; the number above is for when that is not true\n`,
		);
	}, 300_000);

	test.fails("[R-10d] a condition is switched by its own checkbox, not by another that implies it", async () => {
		const xml = read("F4", "guide");
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml,
			name: "options",
		});
		const ring = [
			"Rarity: RARE",
			"Test Loop",
			"Iron Ring",
			"30% increased Damage with Hits against Shocked Enemies",
			"18% increased Damage with Hits against Chilled Enemies",
			"25% increased Critical Damage Bonus while Shocked",
		].join("\n");
		const { changes } = await host.call<{
			changes: { key: string; losses?: { with?: true } }[][];
		}>("changeConditions", {
			buildId,
			xml,
			changes: [{ gains: [], losses: [{ kind: "text", text: ring }] }],
		});
		// PoB2 also sets the enemy's Shocked and Chilled from Whirlwind options, and the player's Shocked from "on
		// Shocked Ground".
		expect(changes[0]?.map((c) => [c.key, c.losses?.with])).toEqual([
			["conditionEnemyChilled", true],
			["conditionEnemyShocked", true],
			["conditionShocked", true],
		]);
	}, 300_000);

	test("[R-10d] F4 as saved: Physical Mastery needs no condition, so nothing is said and the cards keep their verdicts", async () => {
		const report = await fixtureReport("F4", "pinnacle-boss");
		expect(report.cardChecks).toBeUndefined();
		const full = buildFullReport(report, okVersion);
		expect(full.topDifferences.map((e) => e.verdict)).toEqual([
			"adopt",
			"adopt",
			"adopt",
		]);
	}, 300_000);

	test.fails("[R-11i] F7 mapping: the gloves card says what is left without the Culling Strike part", async () => {
		const report = await fixtureReport("F7", "mapping");
		const guide = read("F7", "guide");
		const user = read("F7", "user");
		const itemOf = (xml: string, slot: string) => {
			const id = new RegExp(`<Slot itemId="(\\d+)"[^>]*name="${slot}"`).exec(
				xml,
			)?.[1];
			const item = new RegExp(`<Item id="${id}">[\\s\\S]*?</Item>`).exec(
				xml,
			)?.[0];
			if (!item) throw new Error(`no ${slot}`);
			return item;
		};
		const own = itemOf(user, "Gloves");
		expect(own).toContain("Culling Strike");
		const id = /<Item id="(\d+)">/.exec(own)?.[1];
		const adopted = swap(
			user,
			own,
			itemOf(guide, "Gloves").replace(/<Item id="\d+">/, `<Item id="${id}">`),
		);
		const values = userValues(report);
		const before = await stats(user, values);
		const after = await stats(adopted, values);
		const pct = (stat: (o: Record<string, number>) => number) =>
			(stat(after) / stat(before) - 1) * 100;
		const shown = pct((o) => o.CombinedDPS as number);
		const free = pct((o) => (o.CombinedDPS as number) - (o.CullingDPS ?? 0));

		const full = buildFullReport(report, okVersion);
		const card = full.keepYours?.find((e) => e.key === "slot:Gloves");
		expect(card?.dpsPercent).toBeCloseTo(shown, 6);
		expect(
			report.cardChecks?.find((c) => c.key === "slot:Gloves")
				?.dpsWithoutCulling,
		).toBeCloseTo(free, 6);
		expect(renderMarkdown(full)).toContain(
			`   - Mostly Culling Strike: Path of Building counts killing enemies early as extra DPS. Without that part: DPS ${free >= 0 ? "+" : ""}${free.toFixed(1)} %\n`,
		);
	}, 300_000);
});
