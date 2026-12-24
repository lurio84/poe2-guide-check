import { afterAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";
import {
	field,
	htmlBeforeFlags,
	mods,
	type Rendered,
	remarks,
	render,
} from "./_cards.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11-card (spec/R-11.md "One card, one change"). Target tests written by Claude before the
// implementation. Bug audit 2026-12-22, preset pinnacle-boss:
// - F7 card "Ring 1 + Ring 2, EHP -48.6 %, yours is better, keep it": the number is the guide's Ring 2 alone;
//   the tool measured both rings together at DPS +36.9 % / EHP -10.9 %, which it would call "adopt".
// - F6 card "Support gems in Wolf Pounce, Avg hit +17.0 %, adopt": that support swap measured 0.0 %; the
//   number is the guide's whole group, and the gain is its Freezing Mark, which the card did not name.
//   Read under preset mapping since R-17s (2026-12-24): there it is still a headline card, +30.0 %; under
//   pinnacle-boss Close Combat II alone (+19.6 %) now takes the third place from it (+17.0 %).

const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} %`;
const RAW_KEYS = /loop|slotset|gem-set-swap|group:\d|slot:/;

type Measured = {
	setKey?: string;
	rowKeys?: string[];
	dpsPct?: number;
	ehpPct?: number;
};

/** The combined measurement that also covers `rowKey`, from the report JSON. */
function together(compare: CompareReport, rowKey: string, setKey: string) {
	const u = (compare.units as readonly Measured[]).find(
		(x) => x.setKey?.startsWith(setKey) && x.rowKeys?.includes(rowKey),
	);
	if (u?.dpsPct === undefined || u.ehpPct === undefined)
		throw new Error(`no ${setKey} measurement covers ${rowKey}`);
	return { dps: pct(u.dpsPct), ehp: pct(u.ehpPct) };
}

const report = async (
	id: "F6" | "F7",
	preset: "pinnacle-boss" | "mapping" = "pinnacle-boss",
): Promise<{ compare: CompareReport; out: Rendered }> => {
	const compare = await fixtureReport(id, preset);
	return { compare, out: render(compare) };
};

afterAll(shutdownReportHost);

describe("R-11-card: F7, the guide's Ring 2", () => {
	const KEY = "slot:Ring 2";

	test("[R-11] F7 control: Ring 2 alone reads keep-yours, both rings together read adopt", async () => {
		const { compare, out } = await report("F7");
		const card = out.card(KEY);
		expect(card.entry.verdict).toBe("keep-yours");
		expect(field(card, "On your build")).toBe("DPS +0.0 %, EHP -48.6 %");
		expect(together(compare, KEY, "slotset:Ring 1+Ring 2")).toEqual({
			dps: "+36.9 %",
			ehp: "-10.9 %",
		});
	}, 300_000);

	test("[R-11-card] F7: the Ring 2 card names Ring 2's own items and mods only", async () => {
		const { out } = await report("F7");
		const card = out.card(KEY);
		expect(card.md[0]).toMatch(/\bRing 2\b/);
		expect(card.md[0]).not.toMatch(/\bRing 1\b/);
		expect(field(card, "Guide")).toBe("Kalandra's Touch");
		expect(field(card, "You")).toBe("Hate Band");
		// Mods of the Ring 1 pair (Andvarius, Apocalypse Twirl).
		for (const m of mods(card))
			expect(m).not.toMatch(/\+302 to maximum Mana|\+10 to Dexterity/);
		expect(card.html).toContain("Guide: Kalandra's Touch");
		expect(card.html).toContain("You: Hate Band");
	}, 300_000);

	test("[R-11-card] F7: the Ring 2 card gives both rings' figures on a readable line", async () => {
		const { compare, out } = await report("F7");
		const card = out.card(KEY);
		const both = together(compare, KEY, "slotset:Ring 1+Ring 2");
		const line = remarks(card).find(
			(l) => l.includes(`DPS ${both.dps}`) && l.includes(`EHP ${both.ehp}`),
		);
		expect(line).toBeDefined();
		expect(line).toMatch(/ring/i);
		expect(line).not.toMatch(RAW_KEYS);
		expect(htmlBeforeFlags(card)).toContain(`DPS ${both.dps}`);
		expect(htmlBeforeFlags(card)).toContain(`EHP ${both.ehp}`);
	}, 300_000);

	test("[R-11-card] F7: the Ring 2 card limits its keep-yours advice to changing that ring alone", async () => {
		const { out } = await report("F7");
		const card = out.card(KEY);
		const limited = /\b(only|alone|by itself|on its own)\b/i;
		expect(remarks(card).join("\n")).toMatch(limited);
		expect(htmlBeforeFlags(card)).toMatch(limited);
	}, 300_000);
});

describe("R-11-card: F6, the guide's Pounce group", () => {
	const KEY = "group:8";

	test("[R-11] F6 control: the group row gives +30.0 %, the support swap 0.0 %", async () => {
		const { compare, out } = await report("F6", "mapping");
		const card = out.card(KEY);
		expect(card.entry.verdict).toBe("adopt");
		expect(field(card, "On your build")).toBe("Avg hit +30.0 %, EHP +0.0 %");
		expect(together(compare, KEY, "gem-set-swap:")).toEqual({
			dps: "+0.0 %",
			ehp: "+0.0 %",
		});
		// Under pinnacle-boss it is ranked with its +17.0 %, below the three cards.
		const boss = buildRankedDifferences((await report("F6")).compare).find(
			(e) => e.key === KEY,
		);
		expect(boss?.verdict).toBe("adopt");
		expect(pct(boss?.dpsPercent ?? Number.NaN)).toBe("+17.0 %");
	}, 300_000);

	test("[R-11-card] F6: the Pounce group card names the gems the guide's group has and the user's lacks", async () => {
		const { out } = await report("F6", "mapping");
		const card = out.card(KEY);
		const guide = field(card, "Guide");
		expect(guide).toContain("Freezing Mark");
		expect(guide).toContain("Eternal Mark");
		// The user's Pounce group already has these two.
		expect(guide).not.toMatch(/Pounce|Cooldown Recovery II/);
		// The row adds the guide's group; it takes none of the user's supports away.
		expect(field(card, "You")).not.toMatch(
			/Rapid Attacks II|Rage III|Helbrym's Hide/,
		);
		// Freezing Mark is a skill gem, so this is not a support change.
		expect(card.md[0]).toMatch(/Pounce/);
		expect(card.md[0]).not.toMatch(/support/i);
		expect(card.html).toContain("Freezing Mark");
	}, 300_000);

	test("[R-11-card] F6: the Pounce group card gives the support swap's figures on a readable line", async () => {
		const { compare, out } = await report("F6", "mapping");
		const card = out.card(KEY);
		const swap = together(compare, KEY, "gem-set-swap:");
		const line = remarks(card).find(
			(l) => l.includes(`Avg hit ${swap.dps}`) && l.includes(`EHP ${swap.ehp}`),
		);
		expect(line).toBeDefined();
		expect(line).toMatch(/support/i);
		expect(line).not.toMatch(RAW_KEYS);
		expect(htmlBeforeFlags(card)).toContain(`Avg hit ${swap.dps}`);
	}, 300_000);
});

describe("R-11-card: cards that are right today", () => {
	test("[R-11] F6 and F7: the first card keeps every line", async () => {
		expect((await report("F7")).out.md).toContain(
			`
1. Gem level: Spark
   - Guide: Spark level 21 (20 +1 corruption), quality 20
   - You: Spark level 7, quality 20
   - On your build: DPS +534.1 %, EHP +0.0 %
   - Verdict: adopt the guide's version (+534.1 % DPS)
   - Not usable yet: you would be 17 Int short (Spark needs 157)
   - Usable now: level 18, DPS +346.9 %, EHP +0.0 %
2. `,
		);
		// R-17s: Close Combat II alone is card 3, so the title says which of the two this is.
		expect((await report("F6")).out.md).toContain(
			`
1. Support gems in Hollow Focus (1 of 2)
   - Guide: Magnified Area II, Close Combat II, Heft
   - You: Overabundance II
   - On your build: Avg hit +39.7 %, EHP +0.0 %
   - Verdict: adopt the guide's version (+39.7 % Avg hit)
   - Flags: supports swapped together
2. `,
		);
	}, 300_000);

	test.each([
		[
			"F7",
			// Was Weapon 1, which the user cannot wear (2 Int short), so it has no card now (R-11-usable).
			"slot:Helmet",
			"Helmet",
			"The Vertex",
			"Myris Uxor",
			"DPS +89.6 %, EHP -3.9 %",
		],
		[
			"F7",
			"slot:Amulet",
			"Amulet",
			"Doom Medallion",
			"Armageddon Rosary",
			"DPS +139.5 %, EHP -28.2 %",
		],
		[
			"F6",
			"slot:Boots",
			"Boots",
			"Decree of Flight",
			"Viper Dash",
			"Avg hit +0.0 %, EHP -24.6 %",
		],
	] as const)(
		"[R-11] %s %s: a single-item card keeps its title, sides and numbers",
		async (id, key, title, guide, you, numbers) => {
			const card = (await report(id)).out.card(key);
			expect(card.md[0]).toBe(title);
			expect(field(card, "Guide")).toBe(guide);
			expect(field(card, "You")).toBe(you);
			expect(field(card, "On your build")).toBe(numbers);
		},
		300_000,
	);
});
