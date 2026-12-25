import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport } from "../../src/report/render.ts";
import { CLEAN_VERSION } from "./_cards.ts";
import { gemLevel, impact, itemIn, wear } from "./_guide-edits.ts";
import { edit, itemBench, savedInSet, TOL, xmlOf } from "./_item-edits.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-usable and R-11-usable on F4 (user level 64, guide 90) and F7 (both 90). Expected values: the user's
// XML with the change made by hand, loaded fresh in the engine.

/** The new keys, read loosely so that the tests stand before the implementation. */
type Marked = {
	flags?: string[];
	needs?: {
		what: string;
		piece: string;
		own?: true;
		need: number;
		have: number;
	}[];
	usableNow?: { level: number; dpsPct: number; ehpPct: number };
	grantedBy?: { item: string; slot: string };
	dpsPct?: number;
};
const marked = (v: unknown): Marked => (v ?? {}) as Marked;

const has = ["F4", "F7"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);
const VINES = "Thrashing Vines";

describe.skipIf(!has)("changes the player can make (R-08-usable)", () => {
	let host: EngineHost;
	let f4: CompareReport;
	let f7: CompareReport;
	const bench = itemBench(() => host);
	const F4 = { guide: xmlOf("F4/guide.txt"), user: xmlOf("F4/user.txt") };
	const F7 = { guide: xmlOf("F7/guide.txt"), user: xmlOf("F7/user.txt") };
	const armour = wear(F4.user, "Body Armour", itemIn(F4.guide, "Body Armour"));

	const row = (r: CompareReport, key: string) => {
		const found = r.rows.find((x) => x.key === key);
		expect(found, key).toBeDefined();
		return found as NonNullable<typeof found>;
	};
	const vines = () =>
		marked(f4.units.find((u) => u.kind === "gem-level" && u.name === VINES));
	const attributes = async (xml: string) =>
		bench.totals(await bench.load(xml), [
			"Str",
			"ReqStr",
			"Int",
			"ReqInt",
			"TotalDPS",
			"TotalEHP",
		]);
	const need = (m: Marked, what: string) =>
		(m.needs ?? []).filter((n) => n.what === what);

	beforeAll(async () => {
		f4 = await fixtureReport("F4", "pinnacle-boss");
		f7 = await fixtureReport("F7", "pinnacle-boss");
		await shutdownReportHost();
		host = new EngineHost();
	}, 600_000);
	afterAll(async () => {
		await host?.shutdown();
	});

	test("[R-08-usable] PoB counts an item the character cannot wear in full", async () => {
		const free = edit(
			armour,
			/(?<=<Item id="\d+">(?:(?!<\/Item>)[\s\S])*LevelReq: )65/,
			"1",
		);
		const a = await attributes(armour);
		expect(a).toEqual(await attributes(free));
		expect(a.ReqInt).toBeGreaterThan(a.Int as number);
		expect(a.TotalEHP).toBeGreaterThan(
			(await attributes(F4.user)).TotalEHP as number,
		);
	}, 120_000);

	test("[R-08-usable] an item names its level and the attributes missing after the change, other pieces' too", async () => {
		const m = marked(row(f4, "slot:Body Armour"));
		const after = await attributes(armour);
		expect(need(m, "level")).toEqual([
			expect.objectContaining({ own: true, need: 65, have: 64 }),
		]);
		// Intelligence is short in both weapon sets, by more in the second: 82 there, 112 in the first.
		const second = await attributes(savedInSet(armour, 2));
		expect(second.Int).toBeLessThan(after.Int as number);
		expect(need(m, "Int")).toEqual([
			expect.objectContaining({
				own: true,
				need: second.ReqInt,
				have: second.Int,
				weaponSet: 2,
			}),
		]);
		// The old armour's Strength is gone: a gem the user already has asks for more than is left.
		const str = need(m, "Str");
		expect(str.length).toBeGreaterThan(0);
		for (const n of str) {
			expect(n).toMatchObject({ need: after.ReqStr, have: after.Str });
			expect(n.own).toBeUndefined();
		}
		expect(m.flags?.join()).toMatch(
			/needs level 65, you are 64; you would be 6 Str short \(Entangle needs 57\); you would be 39 Int short in weapon set 2 \(Empyrean Shelter needs 121\)/,
		);
	}, 120_000);

	test("[R-08-usable] an item that takes the attributes another piece needs", async () => {
		const m = marked(row(f7, "slot:Weapon 1"));
		const after = await attributes(
			wear(F7.user, "Weapon 1", itemIn(F7.guide, "Weapon 1")),
		);
		expect(m.needs).toEqual([
			expect.objectContaining({
				what: "Int",
				need: after.ReqInt,
				have: after.Int,
			}),
		]);
	}, 120_000);

	test("[R-08-usable] a change the player can make carries nothing; the numbers stay PoB's", async () => {
		const bow = row(f4, "slot:Weapon 1");
		expect(marked(bow).needs).toBeUndefined();
		expect(bow.flags).toBeUndefined();
		const armourRow = row(f4, "slot:Body Armour");
		const real = await impact(bench, f4, F4.user, armour);
		expect(armourRow.ehpPercent - real.ehp).toBeCloseTo(0, 1);
		expect(marked(armourRow).needs?.length).toBeGreaterThan(0);
	}, 120_000);

	test("[R-08-usable] a gem level above the character's is measured again at the highest one that works", async () => {
		const m = vines();
		expect(need(m, "level")).toEqual([
			expect.objectContaining({ own: true, need: 84, have: 64 }),
		]);
		const at = async (level: number) =>
			impact(bench, f4, F4.user, gemLevel(F4.user, VINES, level));
		const guide = await at(19);
		expect(Math.abs((m.dpsPct ?? Number.NaN) - guide.dps)).toBeLessThan(TOL);
		const now = await at(15);
		expect(m.usableNow?.level).toBe(15);
		expect(
			Math.abs((m.usableNow?.dpsPct ?? Number.NaN) - now.dps),
		).toBeLessThan(TOL);
		expect(
			Math.abs((m.usableNow?.ehpPct ?? Number.NaN) - now.ehp),
		).toBeLessThan(TOL);
	}, 180_000);

	test("[R-08-usable] a weapon set the player does not use does not count: Spark on F7", async () => {
		const spark = marked(
			f7.units.find((u) => u.kind === "gem-level" && u.name === "Spark"),
		);
		expect(need(spark, "Int")).toHaveLength(1);
		const now = spark.usableNow;
		// The guide's Spark is corrupted, one level up; the player's is not, and that is what they can do now.
		expect(spark).toMatchObject({
			guide: { corruptLevel: 1 },
			user: { corruptLevel: 0 },
		});
		const at = (level: number) => gemLevel(F7.user, "Spark", level);
		const real = await impact(bench, f7, F7.user, at(now?.level ?? 0));
		expect(Math.abs((now?.dpsPct ?? Number.NaN) - real.dps)).toBeLessThan(TOL);
		// The next level asks for more Intelligence than the character has.
		const met = await attributes(at(now?.level ?? 0));
		const not = await attributes(at((now?.level ?? 0) + 1));
		expect(met.Int).toBeGreaterThanOrEqual(met.ReqInt as number);
		expect(not.Int).toBeLessThan(not.ReqInt as number);
	}, 180_000);

	test("[R-08-usable] a skill that reserves more Spirit than is left says so: Archmage on F7", async () => {
		const skill = (xml: string, gem: string) =>
			xml
				.match(/<Skill [\s\S]*?<\/Skill>/g)
				?.find((s) => s.includes(`nameSpec="${gem}"`)) ?? "";
		const buildId = await bench.load(
			edit(F7.user, "</SkillSet>", `${skill(F7.guide, "Archmage")}</SkillSet>`),
		);
		await host.call("mutate", {
			buildId,
			kind: "configBatch",
			reset: true,
			values: f7.realisticConfig?.user.values,
			questNodes: true,
			customMods: [],
		});
		const real = await bench.totals(buildId, ["Spirit", "SpiritUnreserved"]);
		const total = real.Spirit as number;
		const reserved = total - (real.SpiritUnreserved as number);
		const archmage = marked(row(f7, "group:5"));
		expect(need(archmage, "Spirit")).toEqual([
			expect.objectContaining({ need: reserved, have: total }),
		]);
		expect(archmage.flags?.join()).toContain(
			"you would reserve 163 Spirit but have 110 (53 over)",
		);
	}, 120_000);

	test("[R-08-usable] a minion main skill of one weapon set does not stop the reading of the other", async () => {
		const mage = `<Skill enabled="true" label="" mainActiveSkill="1" set1="true" set2="false" set3="false"><Gem enabled="true" enableGlobal1="true" enableGlobal2="true" level="10" quality="0" count="1" nameSpec="Skeletal Storm Mage" skillId="SummonSkeletalStormMagesPlayer"/></Skill>`;
		const groups = F4.user.match(/<Skill /g)?.length ?? 0;
		const minion = edit(
			edit(F4.user, "</SkillSet>", `${mage}</SkillSet>`),
			/mainSocketGroup="\d+"/,
			`mainSocketGroup="${groups + 1}"`,
		);
		const needs = async (xml: string) => {
			const { changes } = await host.call<{ changes: Marked[] }>(
				"requirements",
				{
					buildId: await bench.load(xml),
					xml: F4.guide,
					changes: [{ id: "g", kind: "group", guideGroup: 7 }],
				},
			);
			return (changes[0]?.needs ?? []).filter((n) => n.what !== "Spirit");
		};
		expect(await needs(minion)).toEqual(await needs(F4.user));
	}, 120_000);

	test("[R-08-usable] no level is offered when it gives nothing: two gems of F4 outside the main skill", () => {
		for (const name of ["Entangle", "Cast on Critical"]) {
			const m = marked(
				f4.units.find((u) => u.kind === "gem-level" && u.name === name),
			);
			expect(m.needs?.length, name).toBeGreaterThan(0);
			expect(m.usableNow, name).toBeUndefined();
		}
	});

	test("[R-08-usable] a skill an item grants says which item it comes with", () => {
		expect(F4.guide).toContain(
			'slot="Weapon 1 Swap" source="Item:10:Sol Mast, Chiming Staff"',
		);
		const sigil = marked(row(f4, "group:2"));
		expect(sigil.grantedBy).toEqual({
			item: "Sol Mast",
			slot: "Weapon 1 Swap",
		});
		expect(sigil.flags).toBeUndefined();
		expect(sigil.needs).toBeUndefined();
	});

	test("[R-11-usable] F4: the three cards can be used at level 64, the bigger ones are named below", () => {
		const full = buildFullReport(f4, CLEAN_VERSION);
		expect(full.topDifferences).toHaveLength(3);
		for (const e of full.topDifferences)
			expect(marked(e).needs).toBeUndefined();
		// The gem level stays first in the table, with its number.
		const first = full.rankedDifferences[0];
		expect(first?.name).toContain(VINES);
		expect(first?.dpsPercent).toBeGreaterThan(90);
		expect(marked(first).needs?.length).toBeGreaterThan(0);
	});
});
