import { existsSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-anoint (spec/R-08.md): numbers from the agy engine probe of 2026-12-03 (PoB2 601768b,
// pinnacle-boss); probed at 868135a (2026-12-13: the tool's own report output with 1.0 data, not an independent read). F1 and
// F3 EHP numbers rest on a tree PoB2 868135a truncates on load (F1 user Leather Bound Gauntlets, F3
// 8-10 notables), which the report warns about (R-35). Target tests written by Claude; `.fails` is removed only by the gate.
type Unit = {
	kind: string;
	slot?: string;
	notable?: string;
	measuredBy: string;
	dpsPct?: number;
	ehpPct?: number;
	rowKeys?: string[];
};
type Rep = {
	units: Unit[];
	rows: Array<{ key: string; dpsPercent: number; ehpPercent: number }>;
};
const has = ["F1", "F2", "F3"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);
const get = async (f: "F1" | "F2" | "F3") =>
	(await fixtureReport(f, "pinnacle-boss")) as unknown as Rep;
const impact = (r: Rep, u: Unit | undefined): [number, number] => {
	expect(u).toBeDefined();
	const unit = u as Unit;
	if (unit.measuredBy === "loop")
		return [unit.dpsPct ?? NaN, unit.ehpPct ?? NaN];
	expect(unit.measuredBy).toBe("compare");
	const row = r.rows.find((x) => x.key === unit.rowKeys?.[0]);
	return [row?.dpsPercent ?? NaN, row?.ehpPercent ?? NaN];
};
const anoints = (r: Rep) => r.units.filter((u) => u.kind === "anoint");
const item = (r: Rep, slot: string) =>
	r.units.find((u) => u.kind === "item" && u.slot === slot);

describe.skipIf(!has)("anoint split (R-08-anoint)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});

	test("[R-08] F1: Warlord Berserker anoint is its own unit; the amulet keeps its number", async () => {
		const r = await get("F1");
		const a = anoints(r);
		expect(a.map((u) => [u.slot, u.notable])).toEqual([
			["Amulet", "Warlord Berserker"],
		]);
		const [ad, ae] = impact(r, a[0]);
		expect(ad).toBeCloseTo(0, 1);
		expect(ae).toBeCloseTo(0, 1);
		const [d, e] = impact(r, item(r, "Amulet"));
		expect(d).toBeCloseTo(-11.53, 1); // probed at 868135a (was -11.18 at 601768b; -11.35 before R-09e)
		expect(e).toBeCloseTo(0.27, 1); // fe64d19 (#2951): was 3.51; probed at 868135a (was 0.27)
	}, 300_000);

	test("[R-08] F2: user already has both notables, no anoint unit; helmet keeps the user's anoint", async () => {
		const r = await get("F2");
		expect(anoints(r)).toEqual([]);
		const helmet = item(r, "Helmet");
		expect(helmet?.measuredBy).toBe("loop");
		const [hd, he] = impact(r, helmet);
		expect(hd).toBeCloseTo(2.69, 1); // probed at 868135a (was 0)
		expect(he).toBeCloseTo(-20.83, 1); // fe64d19 (#2951): was -22.15; probed at 868135a (was -22.14)
		const [ad, ae] = impact(r, item(r, "Amulet"));
		expect(ad).toBeCloseTo(0, 1);
		expect(ae).toBeCloseTo(12.39, 1); // fe64d19 (#2951): was 0.5; probed at 868135a (was -0.47)
	}, 300_000);

	test("[R-08] F3: Zarokh's Gift helmet anoint unit; equal amulet anoints unchanged", async () => {
		const r = await get("F3");
		const a = anoints(r);
		expect(a.map((u) => [u.slot, u.notable])).toEqual([
			["Helmet", "Zarokh's Gift"],
		]);
		const [ad, ae] = impact(r, a[0]);
		expect(ad).toBeCloseTo(0, 1);
		expect(ae).toBeCloseTo(0, 1);
		const [d, e] = impact(r, item(r, "Amulet"));
		expect(d).toBeCloseTo(18.78, 1); // probed at 868135a (was 20.82)
		expect(e).toBeCloseTo(-1.96, 1); // fe64d19 (#2951): was -1.8; probed at 3d6df1a (868135a: -1.85, PoB2 #2739 charm Guard; 601768b: -3.03)
		const [hd, he] = impact(r, item(r, "Helmet"));
		expect(hd).toBeCloseTo(0, 1);
		expect(he).toBeCloseTo(-2.99, 1); // fe64d19 (#2951): was -3.07; probed at 3d6df1a (868135a: -3.19, PoB2 #2739 charm Guard; 601768b: -4.52)
	}, 300_000);
});
