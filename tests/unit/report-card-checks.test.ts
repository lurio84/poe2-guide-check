import { describe, expect, test } from "vitest";
import { checkCards } from "../../src/compare/card-checks.ts";
import type { CardCheck, CompareReport, Row } from "../../src/compare/types.ts";
import type { EngineHost } from "../../src/engine/host.ts";
import { headlinesOf, summarize } from "../../src/mcp/summary.ts";
import { conditionPhrase } from "../../src/report/card-checks.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-10d (spec/R-10.md) and R-11i (spec/R-11.md): what the report says about a card measured a second time.
const okVersion: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

const row = (key: string, dpsPercent: number, ehpPercent = 0): Row => ({
	key,
	category: "Item",
	name: `Name ${key}`,
	dps: dpsPercent,
	dpsPercent,
	ehp: ehpPercent,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

function compareWith(
	rows: Row[],
	cardChecks: CardCheck[],
	dpsStat: CompareReport["dpsStat"] = "CombinedDPS",
): CompareReport {
	const main = {
		group: 1,
		gem: "Ice Shot",
		CombinedDPS: 1000,
		FullDPS: 0,
		TotalDPS: 1000,
	};
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat,
		weaponSetMapping: "identity",
		mainSkill: { guide: main, user: main },
		dpsComparable: true,
		config: [],
		units: [],
		rows,
		unmappedRows: [],
		cardChecks,
	};
}

const mana = {
	option: "conditionFullMana",
	label: "Are you always on Full Mana?",
	on: true,
};
const broken = {
	option: "conditionEnemyArmourBroken",
	label: "Is enemy Armour Broken?",
	on: true,
};
const gloves = (conditions: CardCheck["conditions"]): CardCheck => ({
	source: "compare",
	key: "slot:Gloves",
	conditions,
});
const report = (
	rows: Row[],
	checks: CardCheck[],
	stat?: CompareReport["dpsStat"],
) => buildFullReport(compareWith(rows, checks, stat), okVersion);

describe("a card that depends on the fight (R-10d)", () => {
	test("[R-08-recover] a condition that could not be measured is no adopt, alone or next to one that was", () => {
		const unknown = { ...mana, notMeasured: true as const };
		const alone = report([row("slot:Gloves", 29.4)], [gloves([unknown])]);
		expect(alone.topDifferences[0]?.verdict).toBe("depends");
		expect(renderHtml(alone)).toContain('<p class="verdict v-depends">');
		expect(renderMarkdown(alone)).toContain(
			"   - Verdict: it may depend on the fight. It could not be measured when you are always on Full Mana. The number above is for the opposite case.\n",
		);
		const both = report(
			[row("slot:Gloves", 29.4)],
			[gloves([{ ...broken, dpsPercent: -5.3 }, unknown])],
		);
		expect(renderMarkdown(both)).toContain(
			"   - Verdict: it depends on the fight. DPS -5.3 % when the enemy is Armour Broken. The number above is for the opposite case.\n   - Careful: not measured when you are always on Full Mana\n",
		);
	});

	test('[R-10d] [R-11-usable] a card that depends on the fight keeps its "not usable yet" line, once', () => {
		const text = "needs level 70, you are 64";
		const full = report(
			[
				{
					...row("slot:Gloves", 29.4),
					needs: [{ what: "level", need: 70, have: 64, piece: "Gloves" }],
					flags: [text],
				},
			],
			[gloves([{ ...broken, dpsPercent: -5.3 }])],
		);
		const md = renderMarkdown(full).split(/\n##+ /)[2] ?? "";
		expect(md).toContain(`   - Not usable yet: ${text}\n`);
		expect(md.split(text)).toHaveLength(2);
		expect(renderHtml(full)).toMatch(/Not usable yet/);
	});

	test("[R-10d] PoB's option label reads as part of a sentence, both ways", () => {
		expect(conditionPhrase("Is the enemy Shocked?", true)).toBe(
			"the enemy is Shocked",
		);
		expect(conditionPhrase("Is enemy Armour Broken?", true)).toBe(
			"the enemy is Armour Broken",
		);
		expect(conditionPhrase("Are you always on Full Mana?", true)).toBe(
			"you are always on Full Mana",
		);
		expect(conditionPhrase("Have you been Hit Recently?", false)).toBe(
			"you have not been Hit Recently",
		);
		expect(conditionPhrase("Do you have a Totem summoned?", true)).toBe(
			"you have a Totem summoned",
		);
		expect(conditionPhrase("Do you use Power Charges?", false)).toBe(
			"you do not use Power Charges",
		);
		expect(conditionPhrase("Enemy has Parry Debuff", true)).toBe(
			`Path of Building's "Enemy has Parry Debuff" is on`,
		);
	});

	test("[R-10d] a gain that turns into a loss is not adopt: the verdict gives the condition and the number", () => {
		const full = report(
			[row("slot:Gloves", 29.4)],
			[gloves([{ ...broken, dpsPercent: -5.31 }])],
		);
		expect(full.topDifferences[0]?.verdict).toBe("depends");
		const md = renderMarkdown(full);
		expect(md).toContain("   - On your build: DPS +29.4 %, EHP +0.0 %\n");
		expect(md).toContain(
			"   - Verdict: it depends on the fight. DPS -5.3 % when the enemy is Armour Broken. The number above is for the opposite case.\n",
		);
		expect(md).not.toContain("adopt the guide's version");
	});

	test("[R-10d] two conditions are listed together; a gain that vanishes counts, one that holds is left out", () => {
		const full = report(
			[row("slot:Gloves", 29.4)],
			[
				gloves([
					{ ...broken, dpsPercent: -5.3 },
					{ ...mana, dpsPercent: 0.04 },
					{
						option: "conditionEnemyShocked",
						label: "Is the enemy Shocked?",
						on: true,
						dpsPercent: 27,
					},
				]),
			],
		);
		expect(renderMarkdown(full)).toContain(
			"   - Verdict: it depends on the fight. DPS -5.3 % when the enemy is Armour Broken, DPS +0.0 % when you are always on Full Mana. The number above is for when none of these apply.\n",
		);
	});

	test("[R-10d] none, one, two or three conditions: each with its own figure, and what the number above is for", () => {
		const shocked = {
			option: "conditionEnemyShocked",
			label: "Is the enemy Shocked?",
			on: true,
		};
		const verdict = (conditions: CardCheck["conditions"]) =>
			/^ {3}- Verdict: (.*)$/m.exec(
				renderMarkdown(
					report([row("slot:Gloves", 29.4)], [gloves(conditions)]),
				),
			)?.[1];
		const lost = [
			{ ...broken, dpsPercent: -5.3 },
			{ ...mana, dpsPercent: -0.5 },
			{ ...shocked, dpsPercent: -2 },
		];
		const start =
			"it depends on the fight. DPS -5.3 % when the enemy is Armour Broken";
		expect(verdict([])).toBe("adopt the guide's version (+29.4 % DPS)");
		expect(verdict(lost.slice(0, 1))).toBe(
			`${start}. The number above is for the opposite case.`,
		);
		expect(verdict(lost.slice(0, 2))).toBe(
			`${start}, DPS -0.5 % when you are always on Full Mana. The number above is for when none of these apply.`,
		);
		expect(verdict(lost)).toBe(
			`${start}, DPS -0.5 % when you are always on Full Mana, DPS -2.0 % when the enemy is Shocked. The number above is for when none of these apply.`,
		);

		const unknown = [shocked, mana, broken].map((c) => ({
			...c,
			notMeasured: true as const,
		}));
		const may =
			"it may depend on the fight. It could not be measured when the enemy is Shocked";
		expect(verdict(unknown.slice(0, 1))).toBe(
			`${may}. The number above is for the opposite case.`,
		);
		expect(verdict(unknown.slice(0, 2))).toBe(
			`${may} or when you are always on Full Mana. The number above is for when none of these apply.`,
		);
		expect(verdict(unknown)).toBe(
			`${may}, when you are always on Full Mana or when the enemy is Armour Broken. The number above is for when none of these apply.`,
		);
	});

	test("[R-10d] a gain that loses more than half but stays a gain is still adopt, with the lower number", () => {
		const full = report(
			[row("slot:Gloves", 29.4)],
			[gloves([{ ...mana, dpsPercent: 9.1 }])],
		);
		expect(full.topDifferences[0]?.verdict).toBe("adopt");
		const md = renderMarkdown(full);
		expect(md).toContain("   - Verdict: adopt the guide's version");
		expect(md).toContain(
			"   - Careful: only DPS +9.1 % when you are always on Full Mana\n",
		);
	});

	test("[R-10d] the smaller change decides when the bigger one is gone, as in any verdict", () => {
		const lost = report(
			[row("slot:Gloves", 20, -6)],
			[gloves([{ ...mana, dpsPercent: 4 }])],
		);
		expect(lost.topDifferences[0]?.verdict).toBe("depends");
		const ehp = report(
			[row("slot:Gloves", 2, 30)],
			[gloves([{ ...mana, ehpPercent: -8 }])],
		);
		expect(renderMarkdown(ehp)).toContain(
			"it depends on the fight. EHP -8.0 % when you are always on Full Mana. ",
		);
	});

	test("[R-10d] the card keeps its place, and no other change takes it", () => {
		const rows = [40, 30, 20, 10].map((v, i) => row(`slot:S${i}`, v));
		const full = report(rows, [
			{
				source: "compare",
				key: "slot:S0",
				conditions: [{ ...mana, dpsPercent: -3 }],
			},
		]);
		expect(full.topDifferences.map((e) => [e.key, e.verdict])).toEqual([
			["slot:S0", "depends"],
			["slot:S1", "adopt"],
			["slot:S2", "adopt"],
		]);
		expect(full.rankedDifferences.map((e) => e.key)).toEqual(
			rows.map((r) => r.key),
		);
	});

	test("[R-10d] the page marks the verdict apart from adopt; the MCP summary repeats it by key", () => {
		const full = report(
			[row("slot:Gloves", 29.4), row("slot:Belt", 10)],
			[gloves([{ ...broken, dpsPercent: -5.3 }])],
		);
		// Figures stand in their own no-wrap element.
		const html = renderHtml(full).replace(
			/<span class="nw">([^<]*)<\/span>/g,
			"$1",
		);
		expect(html).toMatch(
			/<p class="verdict v-depends">[^\n]*it depends on the fight\. DPS -5\.3 %/,
		);
		expect(html.match(/<p class="verdict v-adopt">/g)).toHaveLength(1);
		const h = headlinesOf(full);
		expect(h.cardNotes).toEqual({
			"slot:Gloves": [
				"it depends on the fight. DPS -5.3 % when the enemy is Armour Broken. The number above is for the opposite case.",
			],
		});
		const text = summarize(full.compare, "x.json", { headlines: h });
		expect(JSON.parse(text).cardNotes).toEqual(h.cardNotes);
		expect(
			headlinesOf(report([row("slot:Belt", 10)], [])).cardNotes,
		).toBeUndefined();
	});
});

describe("a card whose number is mostly Culling Strike (R-11i)", () => {
	test("[R-11i] the card says so and gives the change without that part; the verdict stays", () => {
		const full = report(
			[row("slot:Gloves", -76.8)],
			[{ source: "compare", key: "slot:Gloves", dpsWithoutCulling: 2.6 }],
		);
		expect(full.keepYours?.[0]?.verdict).toBe("keep-yours");
		const md = renderMarkdown(full);
		expect(md).toContain("   - Verdict: yours is better, keep it\n");
		expect(md).toContain(
			"   - Mostly Culling Strike: Path of Building counts killing enemies early as extra DPS. Without that part: DPS +2.6 %\n",
		);
		expect(renderHtml(full)).toContain("Mostly Culling Strike");
	});
});

describe("a card whose number counts Life enemies have reserved (R-11i)", () => {
	const notes = (
		dpsPercent: number,
		check: Omit<CardCheck, "source" | "key">,
	) =>
		report(
			[row("slot:Helmet", dpsPercent)],
			[{ source: "compare", key: "slot:Helmet", ...check }],
		);
	const why =
		"enemy Life reservation: Path of Building counts the Life enemies have reserved as extra DPS. Without that part:";

	test("[R-11i] the card says how much of it that is, and the verdict stays", () => {
		const mostly = notes(17.6, { dpsWithoutReservation: 5.9 });
		expect(mostly.topDifferences[0]?.verdict).toBe("adopt");
		expect(renderMarkdown(mostly)).toContain(`   - Mostly ${why} DPS +5.9 %\n`);
		expect(renderHtml(mostly)).toContain("Mostly enemy Life reservation");
		expect(headlinesOf(mostly).cardNotes).toEqual({
			"slot:Helmet": [`Mostly ${why} DPS +5.9 %`],
		});
		expect(
			renderMarkdown(notes(34.3, { dpsWithoutReservation: 20.9 })),
		).toContain(`   - Partly ${why} DPS +20.9 %\n`);
		expect(renderMarkdown(notes(-8, { dpsWithoutReservation: 2.2 }))).toContain(
			`   - Mostly ${why} DPS +2.2 %\n`,
		);
	});

	test("[R-11i] [R-08-recover] a part Path of Building failed on is named, once per card", () => {
		const failed =
			"Path of Building failed when its part of this number was measured";
		const one = renderMarkdown(notes(17.6, { reservationNotMeasured: true }));
		expect(one).toContain(`   - Enemy Life reservation: ${failed}\n`);
		const both = notes(17.6, {
			cullingNotMeasured: true,
			dpsWithoutReservation: 5.9,
		});
		expect(both.topDifferences[0]?.cardNotes).toEqual([
			`Culling Strike: ${failed}`,
			`Mostly ${why} DPS +5.9 %`,
		]);
	});
});

describe("what of an EHP loss is resistances (R-11l)", () => {
	const loss = (
		key: string,
		before: number[],
		after: number[],
		back: number,
	): CardCheck => ({
		source: "compare",
		key,
		resist: { before, after, back },
	});

	test("[R-11l] the card names the resistances that fall and the EHP with them back; when that turns the advice, it says so", () => {
		const full = report(
			[row("slot:Amulet", 1.2, -29.8), row("slot:Body Armour", -3, -45.3)],
			[
				loss("slot:Amulet", [74, 75, 75, 75], [29, 66, 56, 75], 2.4),
				loss("slot:Body Armour", [75, 75, 75, 20], [75, 60, 75, 31], -41.2),
			],
		);
		expect(full.keepYours?.map((e) => e.key)).toEqual([
			"slot:Body Armour",
			"slot:Amulet",
		]);
		const md = renderMarkdown(full);
		expect(md).toContain(
			"   - Resistances: fire 74 → 29 %, cold 75 → 66 %, lightning 75 → 56 %. With those points back from other items: EHP +2.4 %. Better for you only if other items give those resistances back.\n",
		);
		expect(md).toContain(
			"   - Resistances: cold 75 → 60 %. With those points back from other items: EHP -41.2 %.\n",
		);
		expect(renderHtml(full)).toContain("EHP -41.2 %.");
		// The number, the verdict and the order are the card's own.
		expect(full.keepYours?.map((e) => e.verdict)).toEqual([
			"keep-yours",
			"keep-yours",
		]);
	});

	test("[R-11l] a card to adopt that costs resistances says it, without the last sentence", () => {
		const full = report(
			[row("slot:Ring 2", 14.6, -11.7)],
			[loss("slot:Ring 2", [75, 75, 75, 0], [71, 75, 75, 0], 1.3)],
		);
		expect(full.topDifferences[0]?.verdict).toBe("adopt");
		expect(headlinesOf(full).cardNotes).toEqual({
			"slot:Ring 2": [
				"Resistances: fire 75 → 71 %. With those points back from other items: EHP +1.3 %.",
			],
		});
	});

	test("[R-11l] a bigger DPS loss still decides with the resistances back: no last sentence", () => {
		const full = report(
			[row("slot:Gloves", -5, -8)],
			[loss("slot:Gloves", [75, 75, 75, 0], [70, 75, 75, 0], 3)],
		);
		expect(renderMarkdown(full)).toContain("EHP +3.0 %.\n");
	});
});

describe("[R-11l] where a card's resistances come from", () => {
	const lost = {
		before: [75, 75, 75, 0],
		after: [44, 75, 75, 0],
		backPct: 0.6,
	};
	const checksOf = (change: Row, resist: [string, unknown][]) =>
		checkCards(
			{} as EngineHost,
			compareWith([change], []),
			{
				rows: [change],
				loopResults: [],
				places: new Map(),
				resist: new Map(resist),
				loopRequests: [],
			} as unknown as Parameters<typeof checkCards>[2],
			undefined,
		);

	test("[R-11l] the first measurement, with no second one; nothing where it read none", async () => {
		const loss = row("slot:Ring 1", 0, -12.7);
		expect(await checksOf(loss, [["slot:Ring 1", lost]])).toEqual([
			{
				source: "compare",
				key: "slot:Ring 1",
				resist: { before: lost.before, after: lost.after, back: 0.6 },
			},
		]);
		expect(await checksOf(loss, [])).toEqual([]);
		expect(
			await checksOf(loss, [["slot:Ring 1", { ...lost, backPct: undefined }]]),
		).toEqual([]);
		expect(
			await checksOf({ ...loss, dpsPercent: -20, ehpNotMeasured: true }, [
				["slot:Ring 1", lost],
			]),
		).toEqual([]);
	});
});

describe("a card with several of these lines", () => {
	const item = (name: string, uncounted: string[]) => ({
		name,
		rarity: "RARE",
		text: `Rarity: RARE\n${name}\nBase\nImplicits: 0`,
		uncounted,
	});
	const cardOf = (
		change: Row,
		check: Omit<CardCheck, "source" | "key">,
		guide: string[],
		user: string[],
	) => {
		const checks = [{ source: "compare" as const, key: change.key, ...check }];
		const compare: CompareReport = {
			...compareWith([change], checks),
			units: [
				{
					kind: "item",
					slot: "Gloves",
					guide: item("Theirs", guide),
					user: item("Mine", user),
					sameName: false,
					measuredBy: "compare",
					rowKeys: [change.key],
				},
			],
		};
		return renderMarkdown(buildFullReport(compare, okVersion));
	};
	/** The label of each line from the verdict on; the item's own mods and flags left out. */
	const labels = (md: string) =>
		(/^ {3}- (?:No verdict|Verdict): .*\n(?: {3}- .*\n)*/m.exec(md)?.[0] ?? "")
			.split("\n")
			.map((l) => l.slice(5).split(":")[0] ?? "")
			.filter((l) => l !== "" && !/^(Mod|Flags|Mods shown)$/.test(l));
	const resist = {
		before: [75, 75, 75, 0],
		after: [60, 75, 75, 0],
		back: 1.3,
	};

	test("[R-11i] [R-11l] [R-11m] a gain: what is missing now, the fight, the DPS part, the resistances, what is not counted", () => {
		const md = cardOf(
			{
				...row("slot:Gloves", 29.4, -6),
				needs: [{ what: "level", need: 70, have: 64, piece: "Gloves" }],
			},
			{
				conditions: [{ ...broken, dpsPercent: 9.1 }],
				cullingNotMeasured: true,
				dpsWithoutReservation: 20.9,
				resist,
			},
			[],
			["Possessed by Spirit Of The Boar"],
		);
		expect(labels(md)).toEqual([
			"Verdict",
			"Not usable yet",
			"Careful",
			"Culling Strike",
			"Partly enemy Life reservation",
			"Resistances",
			"Not counted by Path of Building",
		]);
	});

	test("[R-11l] [R-11m] a loss with no verdict does not say it is better for you only with the resistances", () => {
		const last = "Better for you only if other items give those";
		const loss = (guide: string[]) =>
			cardOf(row("slot:Gloves", 0, -12), { resist }, guide, []);
		const keep = loss([]);
		expect(labels(keep)).toEqual(["Verdict", "Resistances"]);
		expect(keep).toContain(last);
		const open = loss(["10% increased Block chance while Bleeding"]);
		expect(labels(open)).toEqual(["No verdict", "Resistances"]);
		expect(open).not.toContain(last);
	});
});
