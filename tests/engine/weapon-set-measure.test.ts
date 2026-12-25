import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { diffBuilds } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	buildFullReport,
	buildRankedDifferences,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { equipSynthetic, replaceChecked } from "./_synthetic-weapons.ts";

// R-17q (spec/R-17.md), R-33f (spec/R-33.md) and R-07b, the mapping tie-break (spec/R-07.md).
// Every guide here is the F4 user's own build plus a few edits, so a report has a handful of rows and any
// difference is one of the edits. Expected values are never pasted: the same edit is written into the
// user's XML, loaded fresh and read with `calc`. No preset, so both sides keep the user's saved config.
// The F4 user holds a two-handed staff in weapon set 1 (saved active) and wand + focus in set 2, which has
// the higher EHP: DPS is measured in set 1 and EHP in set 2 (R-17k).

/** Percentage points, as tests/engine/loop-items.test.ts. */
const TOL = 0.01;

const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${id}/${side}.txt`, "utf8"));
const USER = xmlOf("F4", "user");

// Guide-only paths of F4, outward from the user's tree; the last node is the notable. The Cast Speed nodes of
// ERRATICISM and OVERZEALOUS have the same mods, and so do the Energy Shield nodes of the two EHP paths, so
// a result cached per mod text instead of per node and set shows up here.
const ERRATICISM = [56703, 28839, 56762, 20032]; // DPS
const OVERZEALOUS = [23382, 17505, 52106, 10295]; // DPS
const COWER = [25570, 21549, 12940]; // DPS
const ENHANCED_BARRIER = [6006, 38105, 44299]; // EHP
const HEAVY_BUFFER = [29432, 4061, 27491]; // EHP
const NATURAL_ESSENCE = [58651, 5777]; // EHP

type AllocMode = 0 | 1 | 2 | 3;
type Slot = "Weapon 1" | "Weapon 2" | "Weapon 1 Swap" | "Weapon 2 Swap";

/** Allocates nodes the build lacks: mode 0 in every weapon set, N only in set N. */
function allocate(
	xml: string,
	byMode: Partial<Record<AllocMode, number[]>>,
): string {
	const added = Object.values(byMode).flat();
	const sets = Object.entries(byMode)
		.filter(([mode]) => mode !== "0")
		.map(([mode, ids]) => `<WeaponSet${mode} nodes="${ids.join(",")}"/>`)
		.join("");
	return replaceChecked(
		xml,
		/(<Spec [^>]*\bnodes=")([^"]*"[^>]*>)/,
		`$1${added.join(",")},$2${sets}`,
	);
}

/** Saves the build with weapon set `set` active. */
function withActiveSet(xml: string, set: 1 | 2): string {
	return xml.replace(
		/(<(?:Items|ItemSet) [^>]*\bweaponSet=")\d"/g,
		`$1${set}"`,
	);
}

/** The same character with weapon sets 1 and 2 exchanged: slots, group flags, set passives and active set. */
function mirrorSets(xml: string): string {
	const other = (n: string) => (n === "1" ? "2" : "1");
	return xml
		.replace(
			/\b(name|slot)="(Weapon [12])( Swap)?"/g,
			(_m, attr: string, slot: string, swap?: string) =>
				`${attr}="${slot}${swap ? "" : " Swap"}"`,
		)
		.replace(/<WeaponSet([12]) /g, (_m, n: string) => `<WeaponSet${other(n)} `)
		.replace(/\bset1="(\w+)" set2="(\w+)"/g, 'set1="$2" set2="$1"')
		.replace(/\bweaponSet="([12])"/g, (_m, n) => `weaponSet="${other(n)}"`);
}

const empty = (xml: string, slot: Slot) =>
	replaceChecked(
		xml,
		new RegExp(`(<Slot itemId=")\\d+(" itemPbURL="" name="${slot}"/>)`),
		"$10$2",
	);

/** Binds the player skill group holding `skillId` to weapon set 2. */
function bindToSet2(xml: string, skillId: string): string {
	return replaceChecked(
		xml,
		new RegExp(
			`set1="true" set2="true"( set3="\\w+">(?:(?!</Skill>)[\\s\\S])*?skillId="${skillId}")`,
		),
		'set1="false" set2="true"$1',
	);
}

/** Text of the two-handed staff the F4 guide holds in Weapon 1. */
const STAFF = (() => {
	const guide = xmlOf("F4", "guide");
	const id = /<Slot itemId="(\d+)" itemPbURL="" name="Weapon 1"\/>/.exec(
		guide,
	)?.[1];
	const text = new RegExp(`<Item id="${id}">([\\s\\S]*?)</Item>`).exec(
		guide,
	)?.[1];
	if (!text?.includes("Staff")) throw new Error("F4 guide staff not found");
	return text.trim();
})();
const withStaff = (xml: string, slot: Slot) =>
	equipSynthetic(xml, [[slot, STAFF]]);

/** The user's build with the guide's staff in Weapon 1 and passives in every kind of weapon set. */
const GUIDE = allocate(withStaff(USER, "Weapon 1"), {
	0: [...OVERZEALOUS, ...NATURAL_ESSENCE],
	1: [...COWER, ...HEAVY_BUFFER],
	2: [...ERRATICISM, ...ENHANCED_BARRIER],
});
/** Staff in Weapon 1 and an empty swap set: both mappings cost the same (3 weapon slots, nothing else). */
const TIE_GUIDE = empty(
	empty(withStaff(USER, "Weapon 1"), "Weapon 1 Swap"),
	"Weapon 2 Swap",
);
const MIRRORED_USER = mirrorSets(USER);

type Pct = { dps: number; ehp: number };
type Row = {
	key: string;
	dpsPercent: number;
	ehpPercent: number;
	weaponSet?: number;
};
type Unit = {
	kind: string;
	op?: string;
	slot?: string;
	target?: number | null;
	measuredBy: string;
	dpsPct?: number;
	weaponSet?: number;
};

const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

let host: EngineHost;
const reports = new Map<string, Promise<CompareReport>>();
/** One report per (guide, user) pair in this file. */
function report(guide: string, user: string): Promise<CompareReport> {
	const key = `${guide}\0${user}`;
	let p = reports.get(key);
	if (!p) {
		p = compareReport(host, guide, user);
		reports.set(key, p);
	}
	return p;
}

const totals = new Map<string, Promise<Pct>>();
/** CombinedDPS (R-17x: the guide poisons) and TotalEHP PoB shows for `xml` as saved. */
function read(xml: string): Promise<Pct> {
	let p = totals.get(xml);
	if (!p) {
		p = (async () => {
			const { buildId } = await host.call<{ buildId: number }>("load", { xml });
			const { output } = await host.call<{
				output: { CombinedDPS: number; TotalEHP: number };
			}>("calc", { buildId, keys: ["CombinedDPS", "TotalEHP"] });
			return { dps: output.CombinedDPS, ehp: output.TotalEHP };
		})();
		totals.set(xml, p);
	}
	return p;
}
const pct = (before: number, after: number) => (after / before - 1) * 100;

/** What `edit` really does to a build whose active set stays `set`. */
async function change(
	xml: string,
	edit: (xml: string) => string,
	set: 1 | 2,
): Promise<Pct> {
	const before = await read(withActiveSet(xml, set));
	const after = await read(withActiveSet(edit(xml), set));
	return { dps: pct(before.dps, after.dps), ehp: pct(before.ehp, after.ehp) };
}

/** What `edit` really does to the F4 user, read as the report measures it: DPS in set 1, EHP in set 2. */
async function gain(edit: (xml: string) => string): Promise<Pct> {
	return {
		dps: (await change(USER, edit, 1)).dps,
		ehp: (await change(USER, edit, 2)).ehp,
	};
}

const rowsOf = (r: CompareReport) => r.rows as unknown as Row[];
const unitsOf = (r: CompareReport) => r.units as unknown as Unit[];
function rowOf(r: CompareReport, key: string): Row {
	const found = rowsOf(r).find((x) => x.key === key);
	if (!found) throw new Error(`row ${key} missing`);
	return found;
}
function treeUnit(r: CompareReport, target: number): Unit {
	const found = unitsOf(r).find(
		(u) => u.kind === "tree" && u.op === "add" && u.target === target,
	);
	if (!found) throw new Error(`tree unit ${target} missing`);
	return found;
}
/** The Tree table line of the path that ends at `target`. */
function treePath(r: CompareReport, target: number) {
	const found = buildFullReport(r, version).tree?.paths.find(
		(p) => p.build === "guide" && p.nodeIds.at(-1) === target,
	);
	if (!found) throw new Error(`tree path ${target} missing`);
	return found;
}
function expectNear(actual: number, expected: number, what: string) {
	expect(Number.isFinite(actual), `${what}: ${actual}`).toBe(true);
	expect(
		Math.abs(actual - expected),
		`${what}: got ${actual}, really ${expected}`,
	).toBeLessThan(TOL);
}

beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

describe("passives of one weapon set are measured in that set (R-17q)", () => {
	const both = [
		["identity", USER],
		["swapped", MIRRORED_USER],
	] as const;

	test.each(both)(
		"[R-17] control, %s mapping: passives of the measured set and of every set keep their real figure",
		async (mapping, user) => {
			const r = await report(GUIDE, user);
			expect(r.weaponSetMapping).toBe(mapping);
			expect(r.dpsStat).toBe("CombinedDPS");
			const sets = r.basis.ehpWeaponSet?.user;
			expect([sets?.saved, sets?.measured]).toEqual(
				mapping === "identity" ? [1, 2] : [2, 1],
			);

			const set1 = await gain((x) => allocate(x, { 1: [25570] }));
			expect(set1.dps).toBeGreaterThan(1);
			expectNear(rowOf(r, "node:25570").dpsPercent, set1.dps, "set 1, DPS");
			const set2 = await gain((x) => allocate(x, { 2: [6006] }));
			expect(set2.ehp).toBeGreaterThan(0.5);
			expectNear(rowOf(r, "node:6006").ehpPercent, set2.ehp, "set 2, EHP");
			const always = await gain((x) => allocate(x, { 0: [58651] }));
			expect(always.ehp).toBeGreaterThan(0.5);
			expectNear(rowOf(r, "node:58651").ehpPercent, always.ehp, "always, EHP");
			// 17505 is not next to the user's tree; 56703 has the same mods and is.
			const speed = await gain((x) => allocate(x, { 0: [56703] }));
			expect(speed.dps).toBeGreaterThan(1);
			expectNear(rowOf(r, "node:17505").dpsPercent, speed.dps, "always, DPS");
		},
	);

	test.each(both)(
		"[R-17q] %s mapping: a guide path of weapon set 2 gives the DPS it really gives in set 1, per node and as a path",
		async (_mapping, user) => {
			const real = await gain((x) => allocate(x, { 2: ERRATICISM }));
			const always = await gain((x) => allocate(x, { 0: ERRATICISM }));
			expect(always.dps).toBeGreaterThan(5);
			const r = await report(GUIDE, user);
			for (const id of ERRATICISM)
				expectNear(rowOf(r, `node:${id}`).dpsPercent, real.dps, `node ${id}`);
			expectNear(
				treePath(r, 20032).dpsPercent ?? Number.NaN,
				real.dps,
				"Erraticism path",
			);
		},
	);

	test.each(both)(
		"[R-17q] %s mapping: a guide path of weapon set 1 gives the EHP it really gives in set 2, per node and as a path",
		async (_mapping, user) => {
			const real = await gain((x) => allocate(x, { 1: HEAVY_BUFFER }));
			const always = await gain((x) => allocate(x, { 0: HEAVY_BUFFER }));
			expect(always.ehp).toBeGreaterThan(2);
			const r = await report(GUIDE, user);
			for (const id of HEAVY_BUFFER)
				expectNear(rowOf(r, `node:${id}`).ehpPercent, real.ehp, `node ${id}`);
			expectNear(
				treePath(r, 27491).ehpPercent ?? Number.NaN,
				real.ehp,
				"Heavy Buffer path",
			);
		},
	);

	test("[R-17q] a passive of one weapon set names it in its row, its unit, the ranked list and the Tree table", async () => {
		const r = await report(GUIDE, USER);
		expect(rowOf(r, "node:44299").weaponSet).toBe(2);
		expect(rowOf(r, "node:12940").weaponSet).toBe(1);
		expect(treeUnit(r, 44299).weaponSet).toBe(2);
		expect(treeUnit(r, 12940).weaponSet).toBe(1);
		// R-11-path: the ranked entry is the path's.
		const ranked = (notable: string) =>
			buildRankedDifferences(r).find((e) =>
				e.name.startsWith(`Path to ${notable}`),
			)?.name;
		expect(ranked("Enhanced Barrier")).toMatch(/weapon set 2/);
		// The player has not The Unseen Path, which unlocks it: listed with its set, not ranked (R-08-path).
		expect(ranked("Cower Before the First Ones")).toBeUndefined();
		expect(treePath(r, 12940)).toMatchObject({
			path: expect.stringMatching(/weapon set 1/),
			measured: false,
		});
		expect(treePath(r, 44299).path).toMatch(/weapon set 2/);
		// A passive of every set names none.
		expect(rowOf(r, "node:5777").weaponSet).toBeUndefined();
		expect(treeUnit(r, 5777).weaponSet).toBeUndefined();
		expect(ranked("Natural Essence")).toBe(
			"Path to Natural Essence: 2 passive points",
		);
	});

	test("[R-33f] a guide path of weapon set 3 is listed, names its set and is not measured or ranked", async () => {
		const guide = allocate(USER, { 0: NATURAL_ESSENCE, 3: ERRATICISM });
		const r = await report(guide, USER);
		expect(r.weaponSetMapping).toBe("identity");
		// Control: the path of every set stays measured and ranked.
		const ranked = buildRankedDifferences(r).map((e) => e.key);
		expect(treeUnit(r, 5777).measuredBy).toBe("loop");
		expect(buildRankedDifferences(r).map((e) => e.name)).toContain(
			"Path to Natural Essence: 2 passive points",
		);

		expect(treeUnit(r, 20032).measuredBy).toBe("none");
		expect(treePath(r, 20032).measured).toBe(false);
		expect(
			ranked.filter(
				(k) =>
					k.includes("Erraticism") ||
					ERRATICISM.some((id) => k === `node:${id}`),
			),
		).toEqual([]);
		expect(treeUnit(r, 20032).weaponSet).toBe(3);
	});
});

describe("a two-handed guide weapon removes only its own set's off-hand (R-17r)", () => {
	const staffIn = (slot: Slot) => (x: string) => withStaff(x, slot);

	/** The loop's figures for the staff in `slot`, on `xml` with its saved set active. */
	async function loopStaff(xml: string, slot: Slot): Promise<Pct> {
		const { buildId } = await host.call<{ buildId: number }>("load", { xml });
		const { units } = await host.call<{
			units: { dpsPct: number; ehpPct: number }[];
		}>("loopMeasure", {
			buildId,
			xml: GUIDE,
			stat: "CombinedDPS",
			units: [{ id: "staff", kind: "item", slot, guideText: STAFF }],
		});
		return {
			dps: units[0]?.dpsPct ?? Number.NaN,
			ehp: units[0]?.ehpPct ?? Number.NaN,
		};
	}

	test("[R-17r] the slot:Weapon 1 row gives the DPS and EHP of really equipping the staff", async () => {
		const real = await gain(staffIn("Weapon 1"));
		expect(real.dps).toBeGreaterThan(50);
		const row = rowOf(await report(GUIDE, USER), "slot:Weapon 1");
		expectNear(row.dpsPercent, real.dps, "DPS");
		expectNear(row.ehpPercent, real.ehp, "EHP");
	});

	test.each([
		["Weapon 1", "set 2", withActiveSet(USER, 2), 2],
		["Weapon 1 Swap", "set 1", withActiveSet(MIRRORED_USER, 1), 1],
	] as const)(
		"[R-17r] the staff in %s leaves the wand and focus of the active %s alone",
		async (slot, _name, xml, set) => {
			const real = await change(xml, staffIn(slot), set);
			const loop = await loopStaff(xml, slot);
			expectNear(loop.dps, real.dps, "DPS");
			expectNear(loop.ehp, real.ehp, "EHP");
		},
	);

	test.each([
		["Weapon 1 Swap", "Weapon 2 Swap", withActiveSet(USER, 2), 2],
		["Weapon 1", "Weapon 2", withActiveSet(MIRRORED_USER, 1), 1],
	] as const)(
		"[R-08] control: the staff in %s still removes the focus in %s",
		async (slot, offHand, xml, set) => {
			const real = await change(
				xml,
				(x) => empty(withStaff(x, slot), offHand),
				set,
			);
			const focusKept = await change(xml, staffIn(slot), set);
			expect(Math.abs(focusKept.ehp - real.ehp)).toBeGreaterThan(1);
			const loop = await loopStaff(xml, slot);
			expectNear(loop.dps, real.dps, "DPS");
			expectNear(loop.ehp, real.ehp, "EHP");
		},
	);
});

describe("weapon-set mapping on a cost tie (R-07b)", () => {
	const THRASHING_VINES = "ThrashingVinesPlayer";

	test("[R-07] control: a tie with both main skills in set 1 stays identity", async () => {
		const r = await report(TIE_GUIDE, USER);
		expect(r.weaponSetMapping).toBe("identity");
	});

	test("[R-07] control: a tie reads the guide's main skill after it follows the user's (R-17l), not as saved", async () => {
		// The guide is saved on Entangle (group 3), bound to set 2; it also runs the user's Thrashing Vines.
		const guide = replaceChecked(
			bindToSet2(TIE_GUIDE, "EntanglePlayer"),
			/(<Build [^>]*\bmainSocketGroup=")5"/,
			'$13"',
		);
		const r = await report(guide, USER);
		expect(r.mainSkill.guide.switchedFrom?.gem).toBe("Entangle");
		expect(r.weaponSetMapping).toBe("identity");
	});

	test("[R-07] control: F4 to F7 keep the identity mapping", async () => {
		for (const id of ["F4", "F5", "F6", "F7"]) {
			const load = async (side: "guide" | "user") =>
				(await host.call<{ buildId: number }>("load", { xml: xmlOf(id, side) }))
					.buildId;
			const diff = await diffBuilds(
				host,
				await load("guide"),
				await load("user"),
			);
			expect(diff.weaponSetMapping, id).toBe("identity");
		}
	});

	test("[R-07b] the same character saved with sets 1 and 2 exchanged gets the swapped mapping", async () => {
		// Same totals: the mirrored save really is the same character.
		expect(await read(MIRRORED_USER)).toEqual(await read(USER));
		const r = await report(TIE_GUIDE, MIRRORED_USER);
		expect(r.weaponSetMapping).toBe("swapped");
	});

	test("[R-07b] the same character saved with sets 1 and 2 exchanged gets the same weapon advice", async () => {
		const real = await gain((x) => withStaff(x, "Weapon 1"));
		const weapon = async (user: string) => {
			const r = await report(TIE_GUIDE, user);
			const unit = unitsOf(r).find(
				(u) => u.kind === "item" && u.slot === "Weapon 1",
			);
			const dps =
				unit?.measuredBy === "loop"
					? unit.dpsPct
					: rowOf(r, "slot:Weapon 1").dpsPercent;
			const entry = buildRankedDifferences(r).find(
				(e) => Math.abs(e.dpsPercent - real.dps) < TOL,
			);
			return { dps: dps ?? Number.NaN, verdict: entry?.verdict };
		};
		const asSaved = await weapon(USER);
		expectNear(asSaved.dps, real.dps, "as saved");
		expect(asSaved.verdict).toBe("adopt");
		const mirrored = await weapon(MIRRORED_USER);
		expectNear(mirrored.dps, real.dps, "sets exchanged");
		expect(mirrored.verdict).toBe("adopt");
	});

	test("[R-07b] a tie follows the set the main skill is used in, not the saved active set", async () => {
		// The guide holds its staff in the swap set and uses its main skill only there, but is saved with
		// set 1 active; the user's main skill is computed in set 1.
		const guide = empty(
			empty(withStaff(USER, "Weapon 1 Swap"), "Weapon 1"),
			"Weapon 2 Swap",
		);
		const r = await report(bindToSet2(guide, THRASHING_VINES), USER);
		expect(r.weaponSetMapping).toBe("swapped");
	});
});
