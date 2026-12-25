import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { WEAPON_SWAP } from "../../src/diff/weaponsets.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";

// R-08-swap (spec/R-08-swap.md). No F4-F7 pair is swapped, so both pairs are in-test XML edits of F7
// (tests/fixtures is protected):
// - swapped: the F7 guide (active set 1, Weapon 1 wand + Weapon 2 focus) against the F7 user with its weapon
//   sets mirrored (slots, tree nodes, skill-group set flags) and saved in set 2, so the user's wand and
//   shield sit in Weapon 1/2 Swap. Oracle = direct itemEquip on the user's mapped slots under the user's
//   realistic pinnacle-boss config, computed in-test. On a 1_0 tree that realistic profile also allocates the
//   fixed quest nodes (R-09q, `questNodes` on configBatch, as compareReport's rows window does), so the
//   oracle sets it too.
// - identity: the F7 pair with the guide's Weapon 2 replaced by the user's own shield plus two mod lines, so
//   Weapon 2 is a same-name item (measured by the loop) and Weapon 1 keeps its Compare row.
// Probe 2026-12-21 at the current pin (pinnacle-boss realistic, dpsStat CombinedDPS, TotalEHP): swapped
// oracle +505.4549 % DPS (at 60e8e7c4; +309.2427 % before PoB2 #3049 counted Rathpith Globe's spell damage) / -65.3458 % EHP, main skill Spark before and after (group 7 -> 5); the user's EHP
// is measured in its saved set 2, the mapped set, so the slotset's EHP equals the oracle's. Identity:
// Weapon 1 Compare row +286.3785 % / -2.6112 %; Weapon 2 same-name loop +19.3562 % / +1.3056 %, equal to
// an independent oracle (the guide's item text written into the user's XML, a fresh load, the user's
// realistic config with quest nodes, one calc).
// assumed: tolerance 0.01 percentage points (as tests/engine/loop-items.test.ts).

type Unit = {
	kind: string;
	slot?: string;
	userSlot?: string;
	guide?: { text: string } | null;
	measuredBy: string;
	reason?: string;
	dpsPct?: number;
	ehpPct?: number;
	setKey?: string;
	rowKeys?: string[];
};

const TOL = 0.01;
const fx = (id: string, side: "guide" | "user") =>
	`tests/fixtures/${id}/${side}.txt`;
const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(fx(id, side), "utf8"));
const has = ["guide", "user"].every((s) =>
	existsSync(fx("F7", s as "guide" | "user")),
);
const unitsOf = (r: CompareReport) => r.units as unknown as Unit[];
const weaponUnit = (r: CompareReport, slot: string) =>
	unitsOf(r).find((u) => u.kind === "item" && u.slot === slot);

function guideActiveSlots(guideXml: string): [string, string] {
	const items = guideXml.match(/<Items [^>]*>/)?.[0] ?? "";
	// PoB2 v0.25+ saves weaponSet="1|2" (R-30); older saves use useSecondWeaponSet.
	return /weaponSet="2"|useSecondWeaponSet="true"/.test(items)
		? ["Weapon 1 Swap", "Weapon 2 Swap"]
		: ["Weapon 1", "Weapon 2"];
}

/** Mirrors weapon sets 1 and 2 (slots, tree nodes, skill-group set flags), as diff-weaponsets.test.ts. */
function mirrorWeaponSets(xml: string): string {
	return xml
		.replace(/(name|slot)="Weapon 1"/g, '$1="__W1__"')
		.replace(/(name|slot)="Weapon 1 Swap"/g, '$1="Weapon 1"')
		.replace(/(name|slot)="__W1__"/g, '$1="Weapon 1 Swap"')
		.replace(/(name|slot)="Weapon 2"/g, '$1="__W2__"')
		.replace(/(name|slot)="Weapon 2 Swap"/g, '$1="Weapon 2"')
		.replace(/(name|slot)="__W2__"/g, '$1="Weapon 2 Swap"')
		.replace(/<WeaponSet1\b/g, "<__WS1__")
		.replace(/<WeaponSet2\b/g, "<WeaponSet1")
		.replace(/<__WS1__/g, "<WeaponSet2")
		.replace(
			/(<Skill\b[^>]*?\b)set1="(\w+)"(\s+)set2="(\w+)"/g,
			'$1set1="$4"$3set2="$2"',
		);
}

/** The F7 user mirrored and saved in weapon set 2 (`<Items>` and its `<ItemSet>`). */
function swappedUser(): string {
	const mirrored = mirrorWeaponSets(xmlOf("F7", "user"));
	expect(mirrored.match(/weaponSet="1"/g)).toHaveLength(2);
	return mirrored.replace(/weaponSet="1"/g, 'weaponSet="2"');
}

function slotItem(xml: string, slot: string) {
	const id = new RegExp(`<Slot [^>]*itemId="(\\d+)"[^>]*name="${slot}"`).exec(
		xml,
	)?.[1];
	expect(id, slot).toBeTruthy();
	const m = new RegExp(`(<Item id="${id}"[^>]*>)([\\s\\S]*?)</Item>`).exec(xml);
	expect(m, slot).toBeTruthy();
	return { full: m?.[0] ?? "", open: m?.[1] ?? "", body: m?.[2] ?? "" };
}

/** The F7 guide with Weapon 2 = the user's shield plus two mod lines (same name, different item). */
function sameNameGuide(): string {
	const guide = xmlOf("F7", "guide");
	const shield = slotItem(xmlOf("F7", "user"), "Weapon 2");
	const body = shield.body.replace(
		/(\s*<ModRange)/,
		"\n+40 to maximum Life\n20% increased Spell Damage$1",
	);
	expect(body).not.toBe(shield.body);
	const focus = slotItem(guide, "Weapon 2");
	const out = guide.replace(focus.full, () => `${focus.open}${body}</Item>`);
	expect(out).not.toBe(guide);
	return out;
}

describe.skipIf(!has)("swapped weapon set as one loop unit (R-08-swap)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const report = (guide: string, user: string) =>
		compareReport(host, guide, user, { preset: "pinnacle-boss" });

	async function oracle(
		r: CompareReport,
		userXml: string,
		guideSlots: readonly string[],
	): Promise<[number, number]> {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: userXml,
			name: "user",
		});
		const realistic = (
			r as unknown as {
				realisticConfig: { user: { values: Record<string, unknown> } };
			}
		).realisticConfig.user.values;
		await host.call("mutate", {
			buildId,
			kind: "configBatch",
			reset: true,
			values: realistic,
			questNodes: true,
			customMods: [],
			flasksAndCharms: "all",
		});
		const keys = [r.dpsStat, "TotalEHP"];
		type Calc = { output: Record<string, number> };
		const before = (await host.call<Calc>("calc", { buildId, keys })).output;
		const tokens: number[] = [];
		for (const slot of guideSlots) {
			const text = weaponUnit(r, slot)?.guide?.text ?? null;
			const userSlot = WEAPON_SWAP[slot] ?? slot;
			const { token } = await host.call<{ token: number }>("mutate", {
				buildId,
				kind: "itemEquip",
				slot: userSlot,
				text,
			});
			tokens.push(token);
		}
		const after = (await host.call<Calc>("calc", { buildId, keys })).output;
		for (const t of tokens.reverse())
			await host.call("restore", { buildId, token: t });
		const pct = (k: string) =>
			(((after[k] ?? Number.NaN) - (before[k] ?? Number.NaN)) /
				(before[k] ?? Number.NaN)) *
			100;
		return [pct(r.dpsStat), pct("TotalEHP")];
	}

	test("[R-08-swap] mirrored F7 user (swapped): guide active-set weapons are one ranked loop unit equal to a direct itemEquip on the mapped slots", async () => {
		const user = swappedUser();
		const r = await report(xmlOf("F7", "guide"), user);
		expect(r.weaponSetMapping).toBe("swapped");
		const guideSlots = guideActiveSlots(xmlOf("F7", "guide"));
		expect(guideSlots).toEqual(["Weapon 1", "Weapon 2"]);
		const setKey = `slotset:${guideSlots.join("+")}`;

		const [oDps, oEhp] = await oracle(r, user, guideSlots);
		// The oracle itself is pinned to the probe, so a broken oracle cannot pass.
		expect(Math.abs(oDps - 505.4549)).toBeLessThan(TOL);
		expect(Math.abs(oEhp - -65.3458)).toBeLessThan(TOL);

		// R-17k: EHP is measured in the user's saved set 2 here (probe 2026-12-21), the set the mapped slots
		// (Weapon 1/2 Swap) belong to, so the slotset's EHP is the oracle's (F1, measured in its other set,
		// had 0).
		expect(r.basis.ehpWeaponSet?.user.measured).toBe(2);
		const unitEhp = oEhp;

		// (a)+(b) members: both guide active-set weapon units carry the one measurement.
		for (const slot of guideSlots) {
			const u = weaponUnit(r, slot);
			expect(u, slot).toBeDefined();
			expect(u?.measuredBy, slot).toBe("loop");
			expect(u?.setKey, slot).toBe(setKey);
			expect(u?.rowKeys ?? [], slot).toEqual([]);
			expect(Math.abs((u?.dpsPct ?? Number.NaN) - oDps)).toBeLessThan(TOL);
			expect(Math.abs((u?.ehpPct ?? Number.NaN) - unitEhp)).toBeLessThan(TOL);
		}

		// (a) ranked once, as one entry carrying the setKey (R-11g).
		const ranked = buildRankedDifferences(r).filter((e) =>
			e.flags.includes(setKey),
		);
		expect(ranked).toHaveLength(1);
		const entry = ranked[0];
		expect(entry?.source).toBe("loop");
		expect(Math.abs((entry?.dpsPercent ?? Number.NaN) - oDps)).toBeLessThan(
			TOL,
		);
		expect(Math.abs((entry?.ehpPercent ?? Number.NaN) - unitEhp)).toBeLessThan(
			TOL,
		);
		// Probe: Spark stays the main skill after the swap.
		expect(entry?.flags.some((f) => f.startsWith("main skill changed"))).toBe(
			false,
		);

		// (c) no swap-slot left on the active-set slots; the inactive-set weapon stays out of scope.
		for (const slot of guideSlots)
			expect(weaponUnit(r, slot)?.reason, slot).not.toBe("swap-slot");
		expect(weaponUnit(r, "Weapon 1 Swap")?.reason).toBe("swap-slot");
	}, 600_000);

	test("[R-08-swap] F7 with a same-name guide Weapon 2 (identity): weapon units keep Compare and same-name loop measurement, no weapon slotset", async () => {
		const r = await report(sameNameGuide(), xmlOf("F7", "user"));
		expect(r.weaponSetMapping).toBe("identity");
		const w1 = weaponUnit(r, "Weapon 1");
		expect(w1?.measuredBy).toBe("compare");
		expect(w1?.rowKeys).toEqual(["slot:Weapon 1"]);
		const row = r.rows.find((x) => x.key === "slot:Weapon 1");
		expect(Math.abs((row?.dpsPercent ?? Number.NaN) - 286.3785)).toBeLessThan(
			TOL,
		);
		expect(Math.abs((row?.ehpPercent ?? Number.NaN) - -2.6112)).toBeLessThan(
			TOL,
		);
		const w2 = weaponUnit(r, "Weapon 2");
		expect(w2?.measuredBy).toBe("loop");
		expect(Math.abs((w2?.dpsPct ?? Number.NaN) - 19.3562)).toBeLessThan(TOL);
		expect(Math.abs((w2?.ehpPct ?? Number.NaN) - 1.3056)).toBeLessThan(TOL);
		expect(
			unitsOf(r).filter((u) => u.setKey?.startsWith("slotset:Weapon")),
		).toEqual([]);
	}, 600_000);
});
