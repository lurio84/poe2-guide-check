import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { remarks, render } from "../engine/_cards.ts";

// R-11-usable on synthetic reports.

const row = (key: string, dpsPercent: number, extra: object = {}): Row =>
	({
		key,
		category: "Item",
		name: `${key} name`,
		dps: dpsPercent,
		dpsPercent,
		ehp: 0,
		ehpPercent: 0,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
		...extra,
	}) as Row;

const level = (need: number, have = 64) => ({
	needs: [{ what: "level", piece: "Piece", own: true, need, have }],
	flags: [`needs level ${need}, you are ${have}`],
});

const report = (rows: Row[]) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
			user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows,
		unmappedRows: [],
	}) as unknown as CompareReport;

const cards = (md: string): string[] =>
	(md.split("### Top differences")[1] ?? "")
		.split("\n###")[0]
		?.split("\n")
		.filter((l) => /^\d\. /.test(l)) ?? [];

describe("the cards are changes the player can make now (R-11-usable)", () => {
	const rows = [
		row("slot:Helmet", 90, level(84)),
		row("slot:Gloves", 40),
		row("slot:Boots", 30, level(70)),
		row("slot:Ring 1", 20),
		row("slot:Ring 2", 10),
		row("slot:Belt", 5, level(66)),
	];

	test("[R-11-usable] usable changes take the cards; the better ones left out get a line each", () => {
		const { md } = render(report(rows));
		expect(cards(md)).toEqual(["1. Gloves", "2. Ring 1", "3. Ring 2"]);
		const lines = md
			.split("\n")
			.filter((l) => l.startsWith("Not shown above: slot:"));
		expect(lines).toEqual([
			"Not shown above: slot:Helmet name is a bigger gain than one of the cards above (DPS +90.0 %), but you can't use it yet: needs level 84, you are 64.",
			"Not shown above: slot:Boots name is a bigger gain than one of the cards above (DPS +30.0 %), but you can't use it yet: needs level 70, you are 64.",
		]);
	});

	test("[R-11-usable] that line gives every figure that is not 0.0, a loss too", () => {
		const line = (dps: number, ehpPercent: number, extra: object = {}) =>
			render(
				report([
					row("slot:Helmet", dps, { ehpPercent, ...level(84), ...extra }),
					...[3, 2, 1].map((n) => row(`slot:Ring ${n}`, n)),
				]),
			)
				.md.split("\n")
				.find((l) => l.startsWith("Not shown above: slot:Helmet"));
		const say = (figures: string, now = "") =>
			`Not shown above: slot:Helmet name is a bigger gain than one of the cards above (${figures}), but you can't use it yet: needs level 84, you are 64${now}.`;
		expect(line(-10, 32.4)).toBe(say("DPS -10.0 %, EHP +32.4 %"));
		expect(line(0.04, 32.4)).toBe(say("EHP +32.4 %"));
		expect(line(50, -0.04)).toBe(say("DPS +50.0 %"));
		const usableNow = { level: 15, dpsPct: 0, ehpPct: 0.2 };
		expect(line(0, 32.4, { usableNow })).toBe(
			say("EHP +32.4 %", "; level 15 works now (EHP +0.2 %)"),
		);
		expect(line(0, 32.4, { usableNow: { ...usableNow, ehpPct: 0 } })).toBe(
			say("EHP +32.4 %", "; level 15 works now (DPS +0.0 %, EHP +0.0 %)"),
		);
	});

	test("[R-11-usable] control: the ranked table keeps its order and numbers, and its Flags say what is missing", () => {
		const { md } = render(report(rows));
		const table = md
			.split("\n")
			.filter((l) => l.startsWith("|") && l.includes("`slot:"));
		expect(table[0]).toContain("slot:Helmet");
		expect(table[0]).toContain("+90.0 %");
		expect(table[0]).toContain("needs level 84, you are 64");
	});

	test("[R-11-usable] an unusable change fills a card only when usable ones run out, and says so", () => {
		const r = render(
			report([
				row("slot:Helmet", 90, level(84)),
				row("slot:Gloves", 40),
				row("slot:Belt", 0.3),
			]),
		);
		expect(cards(r.md)).toEqual(["1. Gloves", "2. Helmet", "3. Belt"]);
		const card = r.card("slot:Helmet");
		expect(remarks(card)).toEqual([
			"Verdict: adopt the guide's version once you can use it (+90.0 % DPS)",
			"Not usable yet: needs level 84, you are 64",
		]);
		expect(card.html).toContain("Not usable yet: needs level 84, you are 64");
		expect(r.md).not.toContain("Not shown above: slot:");
	});

	test("[R-11-usable] too little Spirit moves a card down like a missing attribute", () => {
		const text = "you would reserve 130 Spirit but have 110 (20 over)";
		const spirit = {
			needs: [{ what: "Spirit", piece: "Spirit", need: 130, have: 110 }],
			flags: [text],
		};
		const amulet = row("slot:Amulet", 90, spirit);
		const { md } = render(report([amulet, ...rows.slice(1)]));
		expect(cards(md)).toEqual(["1. Gloves", "2. Ring 1", "3. Ring 2"]);
		expect(md).toContain(
			`Not shown above: slot:Amulet name is a bigger gain than one of the cards above (DPS +90.0 %), but you can't use it yet: ${text}.`,
		);
		const alone = render(report([amulet])).md;
		expect(cards(alone)).toEqual(["1. Amulet"]);
		expect(alone).toContain(`Not usable yet: ${text}`);
	});

	test("[R-11-usable] past three lines, the better ones left out are counted", () => {
		const usable = [40, 30, 20].map((n, i) => row(`slot:Ring ${i + 1}`, n));
		const better = (slots: string[]) =>
			render(
				report([
					...slots.map((s) => row(`slot:${s}`, 90, level(84))),
					...usable,
				]),
			)
				.md.split("\n")
				.filter((l) => l.startsWith("Not shown above: "));
		expect(better(["Helmet", "Gloves", "Boots"])).toHaveLength(3);
		const five = better(["Helmet", "Gloves", "Boots", "Belt", "Amulet"]);
		expect(five).toHaveLength(4);
		expect(five[3]).toBe(
			"Not shown above: and 2 more you can't use yet, see Ranked differences.",
		);
	});

	test("[R-11-usable] a card the player cannot use yet counts with the number it shows, not as 0", () => {
		const { md } = render(
			report([
				row("slot:Helmet", 90, level(84)),
				row("slot:Gloves", 40),
				row("slot:Boots", 30, level(70)),
				row("slot:Belt", 5, level(66)),
			]),
		);
		expect(cards(md)).toEqual(["1. Gloves", "2. Helmet", "3. Boots"]);
		expect(md).not.toContain("Not shown above: slot:");
	});

	test("[R-11-usable] a gem level counts with what the level usable now gives", () => {
		const now = (dpsPct: number) => ({
			...level(84),
			usableNow: { level: 15, dpsPct, ehpPct: 0 },
		});
		const first = render(
			report([
				row("slot:Helmet", 90, now(25)),
				row("slot:Gloves", 40),
				row("slot:Ring 1", 20),
			]),
		);
		expect(cards(first.md)).toEqual(["1. Gloves", "2. Helmet", "3. Ring 1"]);
		expect(remarks(first.card("slot:Helmet"))).toContain(
			"Usable now: level 15, DPS +25.0 %, EHP +0.0 %",
		);
	});

	test("[R-11-usable] a level usable now names the corruption of the user's own gem, when it has one", () => {
		const usableNow = { level: 15, corruptLevel: 1, dpsPct: 25, ehpPct: 0 };
		const { card } = render(
			report([row("slot:Helmet", 90, { ...level(84), usableNow })]),
		);
		expect(remarks(card("slot:Helmet"))).toContain(
			"Usable now: level 16 (15 +1 corruption), DPS +25.0 %, EHP +0.0 %",
		);
	});
});
