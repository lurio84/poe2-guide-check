import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { WEAPON_SWAP } from "../../src/diff/weaponsets.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-swap (spec/R-08-swap.md). Target test written before the implementation: the swapped-set
// test is `test.fails` until the implementer's gate removes `.fails`; never remove it by hand.
// F1 is a swapped pair (R-07, tests/engine/diff-weaponsets.test.ts): guide active set 1 (Widowhail +
// Drillneck in Weapon 1/2), user active set 2. F3 is identity. Oracle = direct itemEquip on the
// user's mapped slots under the user's realistic pinnacle-boss config, computed in-test.
// Probe 2026-12-06 (PoB2 601768b, pinnacle-boss realistic, TotalDPS/TotalEHP): F1 oracle
// -15.0308 % DPS / +25.5668 % EHP, main skill Frostbolt before and after; F3 Weapon 1 Compare row
// +68.934 % / 0 %, Weapon 2 same-name loop +0.5986 % / +2.1664 %.
// assumed: tolerance 0.01 percentage points (as tests/engine/loop-items.test.ts).
// PoB2 868135a (2026-12-13, 1.0 data): F3 Weapon 1 +62.2106 % / 0 % and Weapon 2 +0.7087 % / +0.1089 % are
// re-derived independently of the loop: the guide's item text written into the user's XML, a fresh load,
// the user's realistic config applied, one calc. That oracle reproduces +68.9341 % and +0.5986 % / +2.1664 %
// exactly at 601768b. F3 rests on a tree PoB2 868135a truncates on load, warned by the report (R-35).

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
const has = ["F1", "F3"].every((f) => existsSync(fx(f, "user")));
const get = (f: "F1" | "F3") => fixtureReport(f, "pinnacle-boss");
const unitsOf = (r: CompareReport) => r.units as unknown as Unit[];
const weaponUnit = (r: CompareReport, slot: string) =>
	unitsOf(r).find((u) => u.kind === "item" && u.slot === slot);

function guideActiveSlots(guideXml: string): [string, string] {
	const items = guideXml.match(/<Items [^>]*>/)?.[0] ?? "";
	return /useSecondWeaponSet="true"/.test(items)
		? ["Weapon 1 Swap", "Weapon 2 Swap"]
		: ["Weapon 1", "Weapon 2"];
}

describe.skipIf(!has)("swapped weapon set as one loop unit (R-08-swap)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});

	async function oracle(
		r: CompareReport,
		guideSlots: readonly string[],
	): Promise<[number, number]> {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: xmlOf("F1", "user"),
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

	test("[R-08-swap] F1 (swapped): guide active-set weapons are one ranked loop unit equal to a direct itemEquip on the mapped slots", async () => {
		const r = await get("F1");
		expect(r.weaponSetMapping).toBe("swapped");
		const guideSlots = guideActiveSlots(xmlOf("F1", "guide"));
		expect(guideSlots).toEqual(["Weapon 1", "Weapon 2"]);
		const setKey = `slotset:${guideSlots.join("+")}`;

		const [oDps, oEhp] = await oracle(r, guideSlots);
		// The oracle itself is pinned to the 2026-12-06 probe, so a broken oracle cannot pass.
		// R-09e decision 8 (2026-12-08): the user's realistic config now has flameWallAddedDamage
		// (Flame Wall + Projectile main Frostbolt), DPS -15.0308 -> -15.1936; without that key the
		// oracle still gives -15.0308. EHP unchanged. PoB2 868135a (2026-12-13, 1.0 data): the same in-test
		// oracle gives -14.4683 / +21.2129 (601768b: -15.1936 / +25.5668).
		// fe64d19 (#2951, quest rewards gone on this 0_5 tree): -14.4537 / +18.4805 (was -14.4683 / +21.2129).
		expect(Math.abs(oDps - -14.4537)).toBeLessThan(TOL);
		expect(Math.abs(oEhp - 18.4805)).toBeLessThan(TOL);

		// R-17k (maintainer 2026-12-08): EHP is measured in the user's more defensive weapon set
		// (1; saved 2), where the mapped slots (Weapon 1/2 Swap, set 2) are inactive, so the slotset's
		// EHP is 0. The oracle stays pinned to the 2026-12-06 probe (user in its saved set 2).
		const unitEhp = 0;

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
		// Probe: Frostbolt stays the main skill after the swap.
		expect(entry?.flags.some((f) => f.startsWith("main skill changed"))).toBe(
			false,
		);

		// (c) no swap-slot left on the active-set slots; the inactive-set weapon stays out of scope.
		for (const slot of guideSlots)
			expect(weaponUnit(r, slot)?.reason, slot).not.toBe("swap-slot");
		expect(weaponUnit(r, "Weapon 1 Swap")?.reason).toBe("swap-slot");
	}, 600_000);

	test("[R-08-swap] F3 (identity): weapon units keep Compare and same-name loop measurement, no weapon slotset", async () => {
		const r = await get("F3");
		expect(r.weaponSetMapping).toBe("identity");
		const w1 = weaponUnit(r, "Weapon 1");
		expect(w1?.measuredBy).toBe("compare");
		expect(w1?.rowKeys).toEqual(["slot:Weapon 1"]);
		const row = r.rows.find((x) => x.key === "slot:Weapon 1");
		expect(Math.abs((row?.dpsPercent ?? Number.NaN) - 62.2106)).toBeLessThan(
			TOL,
		);
		expect(Math.abs(row?.ehpPercent ?? Number.NaN)).toBeLessThan(TOL);
		const w2 = weaponUnit(r, "Weapon 2");
		expect(w2?.measuredBy).toBe("loop");
		expect(Math.abs((w2?.dpsPct ?? Number.NaN) - 0.7087)).toBeLessThan(TOL);
		expect(Math.abs((w2?.ehpPct ?? Number.NaN) - 0.0787)).toBeLessThan(TOL); // fe64d19 (#2951): was 0.1089
		expect(
			unitsOf(r).filter((u) => u.setKey?.startsWith("slotset:Weapon")),
		).toEqual([]);
	}, 600_000);
});
