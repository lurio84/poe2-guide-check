import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";
import { replaceChecked } from "./_synthetic-weapons.ts";

// R-08-path (spec/R-08-path.md): a guide path is measured as one change. The expected values are never pasted: the
// same passives are written into the user's XML by hand, loaded fresh and read. No preset, so both sides keep the
// player's saved config.
// The F4 player's DPS is read in weapon set 1 and the EHP in set 2 (R-17k).

/** Percentage points, as tests/engine/loop-items.test.ts. */
const TOL = 0.01;

const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${id}/${side}.txt`, "utf8"));
const USER = xmlOf("F4", "user");

/** Guide-only paths of F4, outward from the player's tree; the last one is the notable. */
const OVERZEALOUS = [23382, 17505, 52106, 10295]; // DPS
const HEAVY_BUFFER = [29432, 4061, 27491]; // EHP
const NATURAL_ESSENCE = [58651, 5777]; // EHP
/** Its first four are attribute passives. */
const DESENSITISATION = [21568, 30494, 11741, 39131, 55596, 45569, 2672, 28267];
const CASTING_CASCADE = [23382, 17505, 52106, 44005];
/** "Cower Before the First Ones" and the way to it: all three are locked until The Unseen Path is taken. */
const COWER = [25570, 21549, 12940]; // DPS
/** The Oracle's passive and the one before it. The F4 player is an Oracle without them. */
const UNSEEN_PATH = [11335, 5571];

/** Allocates passives the build lacks: set 0 in every weapon set, N only in set N. */
function allocate(
	xml: string,
	ids: readonly number[],
	set: 0 | 1 | 2 = 0,
): string {
	return replaceChecked(
		xml,
		/(<Spec [^>]*\bnodes=")([^"]*"[^>]*>)/,
		`$1${ids.join(",")},$2${set === 0 ? "" : `<WeaponSet${set} nodes="${ids.join(",")}"/>`}`,
	);
}
const withActiveSet = (xml: string, set: 1 | 2): string =>
	xml.replace(/(<(?:Items|ItemSet) [^>]*\bweaponSet=")\d"/g, `$1${set}"`);

type Pct = { dps: number; ehp: number };
let host: EngineHost;
const reports = new Map<string, Promise<CompareReport>>();
const report = (guide: string, user = USER): Promise<CompareReport> => {
	const key = `${guide}\0${user}`;
	const p = reports.get(key) ?? compareReport(host, guide, user);
	reports.set(key, p);
	return p;
};

async function totals(xml: string, stat: string): Promise<Pct> {
	const { buildId } = await host.call<{ buildId: number }>("load", { xml });
	const { output } = await host.call<{ output: Record<string, number> }>(
		"calc",
		{ buildId, keys: [stat, "TotalEHP"] },
	);
	return { dps: output[stat] as number, ehp: output.TotalEHP as number };
}
const pct = (before: number, after: number) => (after / before - 1) * 100;

/** What `edit` really does, DPS read in weapon set `dpsSet` and EHP in `ehpSet`. */
async function real(
	xml: string,
	edit: (xml: string) => string,
	stat = "TotalDPS",
	dpsSet: 1 | 2 = 1,
	ehpSet: 1 | 2 = 2,
): Promise<Pct> {
	const at = async (x: string, set: 1 | 2) =>
		totals(withActiveSet(x, set), stat);
	const after = edit(xml);
	return {
		dps: pct((await at(xml, dpsSet)).dps, (await at(after, dpsSet)).dps),
		ehp: pct((await at(xml, ehpSet)).ehp, (await at(after, ehpSet)).ehp),
	};
}

type PathUnit = {
	nodes: number[];
	measuredBy: string;
	dpsPct: number;
	ehpPct: number;
	apart?: number[];
	note?: string;
};
function pathTo(r: CompareReport, target: number): PathUnit {
	const found = r.units.find(
		(u) => u.kind === "tree" && u.op === "add" && u.target === target,
	);
	if (!found) throw new Error(`no path to ${target}`);
	return found as unknown as PathUnit;
}
function expectNear(unit: PathUnit, expected: Pct): void {
	expect(unit.measuredBy).toBe("loop");
	expect(Math.abs(unit.dpsPct - expected.dps), "DPS").toBeLessThan(TOL);
	expect(Math.abs(unit.ehpPct - expected.ehp), "EHP").toBeLessThan(TOL);
}

beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

describe("a guide path measured as one change (R-08-path)", () => {
	const guide = allocate(
		allocate(allocate(USER, OVERZEALOUS), [CASTING_CASCADE[3] as number]),
		HEAVY_BUFFER,
		2,
	);

	test("[R-08-path] two paths that share passives each count them, and equal a fresh load", async () => {
		const r = await report(guide);
		const first = await real(USER, (x) => allocate(x, OVERZEALOUS));
		expect(first.dps).toBeGreaterThan(5);
		expect(pathTo(r, 10295).nodes).toEqual(OVERZEALOUS);
		expectNear(pathTo(r, 10295), first);
		expectNear(
			pathTo(r, 44005),
			await real(USER, (x) => allocate(x, CASTING_CASCADE)),
		);
	});

	test("[R-08-path] a path of one weapon set works only in that set", async () => {
		const r = await report(guide);
		const inSet = await real(USER, (x) => allocate(x, HEAVY_BUFFER, 2));
		expect(inSet.ehp).toBeGreaterThan(1);
		expectNear(pathTo(r, 27491), inSet);
		const other = await report(allocate(USER, HEAVY_BUFFER, 1));
		const outside = await real(USER, (x) => allocate(x, HEAVY_BUFFER, 1));
		expect(Math.abs(outside.ehp)).toBeLessThan(0.05);
		expectNear(pathTo(other, 27491), outside);
	});

	test("[R-08-path] the path is ranked once, with its points, and its passives are not", async () => {
		const ranked = buildRankedDifferences(await report(guide));
		expect(ranked.filter((e) => e.key.startsWith("node:"))).toEqual([]);
		expect(ranked.map((e) => e.name)).toContain(
			"Path to Overzealous: 4 passive points",
		);
	});

	test("[R-08-path] an attribute passive, for which Compare has no row, counts with the attribute the guide chose", async () => {
		const withAttribute = (attr: "strNodes" | "intNodes") => (x: string) =>
			replaceChecked(
				allocate(x, DESENSITISATION),
				new RegExp(`(<AttributeOverride [^>]*\\b${attr}=")`),
				`$1${DESENSITISATION.slice(0, 4).join(",")},`,
			);
		const strength = await real(USER, withAttribute("strNodes"));
		const intelligence = await real(USER, withAttribute("intNodes"));
		expect(Math.abs(strength.ehp - intelligence.ehp)).toBeGreaterThan(0.1);
		const r = await report(withAttribute("strNodes")(USER));
		expect(r.rows.map((x) => x.key)).not.toContain(
			`node:${DESENSITISATION[0]}`,
		);
		expectNear(pathTo(r, 28267), strength);
	});

	test("[R-08-path] a passive of every set beyond the player's weapon set 1 points is not measured: loaded fresh it is not there", async () => {
		const [near, far] = NATURAL_ESSENCE as [number, number];
		const user = allocate(USER, [near], 1);
		const r = await report(allocate(USER, NATURAL_ESSENCE), user);
		const unit = pathTo(r, far);
		expect(unit).toMatchObject({
			nodes: [far],
			measuredBy: "none",
			apart: [1],
			note: "it connects only through your weapon set 1 points",
		});
		expect(buildRankedDifferences(r).map((e) => e.key)).not.toContain(
			`node:${far}`,
		);
		const fresh = await real(user, (x) =>
			replaceChecked(x, /(<Spec [^>]*\bnodes=")/, `$1${far},`),
		);
		expect([fresh.dps, fresh.ehp]).toEqual([0, 0]);
	});

	test("[R-08-path] a passive behind another guide path is not measured, and says which path leads to it", async () => {
		const behind = 49455; // Energy Shield, next to Enhanced Barrier and to nothing of the player's
		const r = await report(xmlOf("F4", "guide"));
		const barrier = pathTo(r, 44299);
		expect(barrier).toMatchObject({
			measuredBy: "loop",
			name: "Enhanced Barrier",
		});
		const unit = r.units.find(
			(u) => u.kind === "tree" && u.op === "add" && u.nodes.includes(behind),
		);
		expect(unit).toMatchObject({
			nodes: [behind],
			measuredBy: "none",
			note: "it connects once you take the path to Enhanced Barrier",
		});
		// Loaded fresh it is worth nothing alone and something after that path.
		const alone = await real(USER, (x) => allocate(x, [behind]));
		expect([alone.dps, alone.ehp]).toEqual([0, 0]);
		const path = await real(USER, (x) => allocate(x, barrier.nodes));
		const both = await real(USER, (x) =>
			allocate(x, [...barrier.nodes, behind]),
		);
		expect(both.ehp - path.ehp).toBeGreaterThan(0.5);
	});

	test("[R-08-path] a passive that another one unlocks is not measured or ranked until the player has that one", async () => {
		const note = "it is locked until you take The Unseen Path";
		// The guide has The Unseen Path, which is a difference of its own.
		const r = await report(xmlOf("F4", "guide"));
		for (const target of [12940, 49153])
			expect(pathTo(r, target)).toMatchObject({ measuredBy: "none", note });
		const names = buildRankedDifferences(r).map((e) => e.name);
		expect(names.join("\n")).toContain("Path to ");
		expect(names.join("\n")).not.toMatch(/Cower Before|Comradery/);

		// A fresh load is no proof here: PoB counts a locked passive saved in a build, and only refuses to allocate it.
		const saved = await real(USER, (x) => allocate(x, COWER, 1));
		expect(saved.dps).toBeGreaterThan(5);

		const user = allocate(USER, UNSEEN_PATH);
		const open = await report(allocate(user, COWER, 1), user);
		expect(pathTo(open, 12940).nodes).toEqual(COWER);
		const taken = await real(user, (x) => allocate(x, COWER, 1));
		expect(taken.dps).toBeGreaterThan(5);
		expectNear(pathTo(open, 12940), taken);
		expect(buildRankedDifferences(open).map((e) => e.name)).toContain(
			"Path to Cower Before the First Ones (weapon set 1): 3 passive points",
		);
	});
});
