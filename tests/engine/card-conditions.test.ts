import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { PresetConfig } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { addMod } from "./_item-edits.ts";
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

const itemOf = (xml: string, slot: string) => {
	const id = new RegExp(`<Slot itemId="(\\d+)"[^>]*name="${slot}"`).exec(
		xml,
	)?.[1];
	const item = new RegExp(`<Item id="${id}">[\\s\\S]*?</Item>`).exec(xml)?.[0];
	if (!item) throw new Error(`no ${slot}`);
	return item;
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
			{ buildId, keys: ["TotalDPS", "CombinedDPS", "CullingDPS", "FullDPS"] },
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

	test("[R-10d] F4 with Zenith II: the support card is measured again on Full Mana, and is no longer adopt", async () => {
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
			`   - Verdict: it depends on the fight. DPS ${onFullMana.toFixed(1)} % when you are always on Full Mana. The number above is for the opposite case.\n`,
		);
	}, 300_000);

	// The guide is F4's user as saved; the player has Biting Frost II ("more damage to Frozen targets") where it
	// has Heft. Nothing in the build Freezes: the profile's own Frozen rule finds no source, so no row.
	test("[R-10d] a condition the profile found no source for is not measured: the card stays adopt", async () => {
		const guide = read("F4", "user");
		const group =
			/<Skill (?:(?!<\/Skill>)[\s\S])*skillId="ThrashingVinesPlayer"[\s\S]*?<\/Skill>/.exec(
				guide,
			)?.[0];
		if (!group) throw new Error("no Thrashing Vines group");
		const heft = gemLine(group, "SupportHeftPlayer");
		const bitingFrost = `<Gem corruptLevel="nil" corrupted="nil" count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SkillGemBitingFrostSupportTwo" level="1" nameSpec="Biting Frost II" quality="0" skillId="SupportBitingFrostPlayerTwo" variantId="BitingFrostSupportTwo"/>`;
		const user = swap(guide, group, swap(group, heft, bitingFrost));
		const report = await compareReport(host, guide, user, {
			preset: "pinnacle-boss",
		});
		expect(report.realisticConfig?.user.rows.map((r) => r.key)).not.toContain(
			"conditionEnemyFrozen",
		);
		const values = userValues(report);
		const pct = async (v: PresetConfig) => {
			const before = await stats(user, v);
			const after = await stats(guide, v);
			const stat = report.dpsStat;
			return ((after[stat] as number) / (before[stat] as number) - 1) * 100;
		};
		// Frozen would turn the card round, so a check of it could not go unnoticed.
		const plain = await pct(values);
		expect(plain).toBeGreaterThan(0);
		expect(await pct({ ...values, conditionEnemyFrozen: true })).toBeLessThan(
			0,
		);
		const full = buildFullReport(report, okVersion);
		const card = full.topDifferences.find((e) =>
			e.key.includes("Biting Frost II"),
		);
		expect(card?.dpsPercent).toBeCloseTo(plain, 6);
		expect(card?.verdict).toBe("adopt");
		expect(report.cardChecks).toBeUndefined();
	}, 300_000);

	test("[R-10d] a condition is switched by its own checkbox, not by another that implies it", async () => {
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
		// Its gloves lose Lightning Resistance, which is another check (R-11l).
		expect(report.cardChecks).toEqual([
			{ source: "compare", key: "slot:Gloves", resist: expect.anything() },
		]);
		const full = buildFullReport(report, okVersion);
		expect(full.topDifferences.map((e) => e.verdict)).toEqual([
			"adopt",
			"adopt",
			"adopt",
		]);
	}, 300_000);

	test("[R-11i] F7 mapping: the gloves card says what is left without the Culling Strike part", async () => {
		const report = await fixtureReport("F7", "mapping");
		const guide = read("F7", "guide");
		const user = read("F7", "user");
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

	// PoB2 adds the cull multiplier to Full DPS too (Calcs.lua:480-483). F7's guide counts Spark in it; here the
	// player does as well. Oracle: the Culling Strike rune taken out of the player's gloves.
	test("[R-11i] the same with Full DPS", async () => {
		const guide = read("F7", "guide");
		const saved = read("F7", "user");
		const group =
			/<Skill (?:(?!<\/Skill>)[\s\S])*skillId="SparkPlayer"[\s\S]*?<\/Skill>/.exec(
				saved,
			)?.[0];
		if (!group) throw new Error("no Spark group");
		const user = swap(
			saved,
			group,
			swap(group, 'includeInFullDPS="nil"', 'includeInFullDPS="true"'),
		);
		const report = await compareReport(host, guide, user, {
			preset: "mapping",
		});
		expect(report.dpsStat).toBe("FullDPS");
		const own = itemOf(user, "Gloves");
		const id = /<Item id="(\d+)">/.exec(own)?.[1];
		const adopted = swap(
			user,
			own,
			itemOf(guide, "Gloves").replace(/<Item id="\d+">/, `<Item id="${id}">`),
		);
		// The whole rune goes: PoB2 writes a rune's lines again from its "Rune:" header.
		const noRune = own
			.replace("Rune: Legacy of Deathblow", "Rune: None")
			.replace(/^\{enchant\}\{rune\}.*\r?\n/gm, "")
			.replace("Implicits: 3", "Implicits: 1");
		const noCull = swap(user, own, noRune);
		const values = userValues(report);
		const before = (await stats(user, values)).FullDPS as number;
		const after = (await stats(adopted, values)).FullDPS as number;
		const free = await stats(noCull, values);
		expect(free.CullingDPS).toBe(0);
		const beforeFree = free.FullDPS as number;

		const card = buildFullReport(report, okVersion).keepYours?.find(
			(e) => e.key === "slot:Gloves",
		);
		expect(card?.dpsPercent).toBeCloseTo((after / before - 1) * 100, 6);
		expect(
			report.cardChecks?.find((c) => c.key === "slot:Gloves")
				?.dpsWithoutCulling,
		).toBeCloseTo((after / beforeFree - 1) * 100, 6);
	}, 300_000);

	// PoB2 multiplies Combined DPS by 100 / (100 - the Life % the enemy has reserved) (CalcOffence.lua:4397, :6983-6986 at 60e8e7c4).
	// Blood Price's line, on the guide's amulet of F5 and on the player's gloves. Oracle: the same swap without the line.
	test.each([
		["guide", "Amulet", 10, "Partly"],
		["user", "Gloves", 15, "Mostly"],
	] as const)(
		"[R-11i] F5, enemy Life reserved by the %s's %s: the card says what is left without it",
		async (side, slot, reserved, share) => {
			const line = `Enemies in your Presence have at least ${reserved}% of Life Reserved`;
			const [guide, user] = [read("F5", "guide"), read("F5", "user")];
			const idOf = (xml: string) =>
				Number(/<Item id="(\d+)">/.exec(itemOf(xml, slot))?.[1]);
			const withLine = (xml: string) => addMod(xml, idOf(xml), line);
			const guideLine = side === "guide" ? withLine(guide) : guide;
			const userLine = side === "user" ? withLine(user) : user;
			const report = await compareReport(host, guideLine, userLine, {
				preset: "pinnacle-boss",
			});
			expect(report.dpsStat).toBe("CombinedDPS");
			const values = userValues(report);
			const change = async (mine: string, theirs: string) => {
				const item = itemOf(theirs, slot).replace(
					/<Item id="\d+">/,
					`<Item id="${idOf(mine)}">`,
				);
				const before = await stats(mine, values);
				const after = await stats(swap(mine, itemOf(mine, slot), item), values);
				return (
					((after.CombinedDPS as number) / (before.CombinedDPS as number) - 1) *
					100
				);
			};
			const free = await change(user, guide);
			const full = buildFullReport(report, okVersion);
			const card = [...full.topDifferences, ...(full.keepYours ?? [])].find(
				(e) => e.key === `slot:${slot}`,
			);
			expect(card?.dpsPercent).toBeCloseTo(
				await change(userLine, guideLine),
				6,
			);
			const checks = report.cardChecks?.filter(
				(c) => c.dpsWithoutReservation !== undefined,
			);
			expect(checks?.map((c) => c.key)).toEqual([`slot:${slot}`]);
			expect(checks?.[0]?.dpsWithoutReservation).toBeCloseTo(free, 6);
			expect(renderMarkdown(full)).toContain(
				`   - ${share} enemy Life reservation: Path of Building counts the Life enemies have reserved as extra DPS. Without that part: DPS ${free >= 0 ? "+" : ""}${free.toFixed(1)} %\n`,
			);
		},
		300_000,
	);

	// Voices gives sockets of its own, so its loop unit makes PoB2 number the sockets: the row is "Voices, Sapphire, Socket"
	// the first time and "Voices, Sapphire, Socket #1" the second.
	test("[R-11i] F5, a jewel whose socket gets a number in between: the card's second number is its own, not 0", async () => {
		const jewelId = (xml: string) =>
			/itemId="(\d+)"/.exec(
				/<Socket [^>]*nodeId="11753"[^>]*>/.exec(xml)?.[0] ?? "",
			)?.[1] as string;
		const byId = (xml: string, id: string) =>
			new RegExp(`<Item id="${id}">[\\s\\S]*?</Item>`).exec(xml)?.[0] as string;
		const own = /Allocates \d Sinister Jewel sockets/;
		const voices = read("F6", "guide")
			.match(/<Item id="\d+">[\s\S]*?<\/Item>/g)
			?.find((i) => own.test(i)) as string;
		const withVoices = (xml: string, lines: string) => {
			const id = jewelId(xml);
			const item = voices
				.replace(/<Item id="\d+">/, `<Item id="${id}">`)
				.replace(own, (m) => `${m}\n150% increased Damage${lines}`);
			return swap(xml, byId(xml, id), item);
		};
		const line =
			"\nEnemies in your Presence have at least 10% of Life Reserved";
		const [guide, user] = [read("F5", "guide"), read("F5", "user")];
		const report = await compareReport(host, withVoices(guide, line), user, {
			preset: "pinnacle-boss",
		});
		const values = userValues(report);
		const dps = async (xml: string) =>
			(await stats(xml, values)).CombinedDPS as number;
		const before = await dps(user);
		const change = async (lines: string) =>
			((await dps(withVoices(user, lines))) / before - 1) * 100;
		const row = report.rows.find((r) => r.key === "jewel:11753");
		expect(row?.dpsPercent).toBeCloseTo(await change(line), 6);
		const check = report.cardChecks?.find((c) => c.key === "jewel:11753");
		expect(check?.dpsWithoutReservation).toBeCloseTo(await change(""), 6);
	}, 300_000);
});
