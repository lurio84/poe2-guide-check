import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { setItemAnoints } from "../../src/diff/anoints.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-anoint (spec/R-08.md): expected numbers probed at pin fe64d19 (pinnacle-boss) on 1.0
// fixtures F6 (real amulet anoint split) and in-test XML edits of F5 (already-owned notable with
// differing helmet anoint; helmet anoint unit with equal amulet anoints unchanged).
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
const has = ["F5", "F6"].every((f) =>
	existsSync(`tests/fixtures/${f}/user.txt`),
);
const xml = (f: "F5" | "F6", side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));

function withSlotAnoint(
	buildXml: string,
	slot: string,
	notables: string[],
): string {
	const tag = new RegExp(`<Slot\\b[^>]*\\bname="${slot}"[^>]*>`).exec(
		buildXml,
	)?.[0];
	const id = tag ? /\bitemId="(\d+)"/.exec(tag)?.[1] : undefined;
	if (!id) throw new Error(`slot ${slot} not found`);
	const itemRe = new RegExp(`(<Item id="${id}"[^>]*>)([\\s\\S]*?)(</Item>)`);
	const m = itemRe.exec(buildXml);
	if (!m) throw new Error(`item ${id} not found`);
	const edited = setItemAnoints(m[2] as string, notables);
	if (edited === null) throw new Error(`no Implicits line on ${slot}`);
	return buildXml.replace(itemRe, `$1${edited}$3`);
}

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
	let host: EngineHost | undefined;
	const synth = async (guideXml: string, userXml: string): Promise<Rep> => {
		host ??= new EngineHost();
		return (await compareReport(host, guideXml, userXml, {
			preset: "pinnacle-boss",
		})) as unknown as Rep;
	};
	afterAll(async () => {
		await host?.shutdown();
		await shutdownReportHost();
	});

	test("[R-08] F6: Greatsword anoint is its own unit; the amulet keeps its number", async () => {
		const r = (await fixtureReport("F6", "pinnacle-boss")) as unknown as Rep;
		const a = anoints(r);
		expect(a.map((u) => [u.slot, u.notable])).toEqual([
			["Amulet", "Greatsword"],
		]);
		const [ad, ae] = impact(r, a[0]);
		expect(ad).toBeCloseTo(-6.83, 1);
		expect(ae).toBeCloseTo(0, 1);
		const [d, e] = impact(r, item(r, "Amulet"));
		expect(d).toBeCloseTo(0, 1);
		expect(e).toBeCloseTo(-11.64, 1);
	}, 300_000);

	test("[R-08] F5 synthetic: user already has guide notable, no anoint unit; helmet keeps the user's anoint", async () => {
		const r = await synth(
			withSlotAnoint(xml("F5", "guide"), "Helmet", ["The Frenzied Bear"]),
			withSlotAnoint(xml("F5", "user"), "Helmet", ["Bestial Rage"]),
		);
		expect(anoints(r)).toEqual([]);
		const helmet = item(r, "Helmet");
		expect(helmet?.measuredBy).toBe("loop");
		const [hd, he] = impact(r, helmet);
		expect(hd).toBeCloseTo(0, 1);
		expect(he).toBeCloseTo(-10.36, 1);
		const [ad, ae] = impact(r, item(r, "Amulet"));
		expect(ad).toBeCloseTo(20.93, 1);
		expect(ae).toBeCloseTo(-2.45, 1);
	}, 300_000);

	test("[R-08] F5 synthetic: Zarokh's Gift helmet anoint unit; equal amulet anoints unchanged", async () => {
		const r = await synth(
			withSlotAnoint(xml("F5", "guide"), "Helmet", ["Zarokh's Gift"]),
			xml("F5", "user"),
		);
		const a = anoints(r);
		expect(a.map((u) => [u.slot, u.notable])).toEqual([
			["Helmet", "Zarokh's Gift"],
		]);
		const [ad, ae] = impact(r, a[0]);
		expect(ad).toBeCloseTo(0, 1);
		expect(ae).toBeCloseTo(0, 1);
		const [d, e] = impact(r, item(r, "Amulet"));
		expect(d).toBeCloseTo(20.89, 1);
		expect(e).toBeCloseTo(-2.45, 1);
		const [hd, he] = impact(r, item(r, "Helmet"));
		expect(hd).toBeCloseTo(0, 1);
		expect(he).toBeCloseTo(-10.36, 1);
	}, 300_000);
});
