import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";
import { replaceChecked } from "./_synthetic-weapons.ts";
import {
	compare,
	expectReal,
	hold,
	rare,
	rowOf,
	textIn,
	unitOf,
	xmlOf,
} from "./_weapon-pairs.ts";

// R-08-weapon-pair (spec/R-08-weapon-pair.md): dual wield and Giant's Blood from the tree (F5 holds two
// greatswords with it), swapped weapon sets (F7 with its sets mirrored) and a main skill in weapon set 3
// (F5 on Pounce, as weaponsets-3-main.test.ts).

const F5 = xmlOf("F5", "user");
const GREATSWORD = textIn(F5, "Weapon 1");
const GREATSWORD_2 = textIn(xmlOf("F5", "guide"), "Weapon 1");
const F7 = xmlOf("F7", "user");
const BUCKLER = rare(
	"Test Buckler",
	"Leather Buckler",
	"+50 to maximum Life",
	"+30% to Lightning Resistance",
);
const MAUL = rare("Test Maul", "Felled Greatclub", "+30 to Strength");
const SCEPTRE = rare(
	"Test Sceptre",
	"Rattling Sceptre",
	"+40 to maximum Mana",
	"+30 to Intelligence",
);
const GIANTS_BLOOD = 32349;

/** The same tree without the Giant's Blood keystone. */
const withoutGiantsBlood = (xml: string) =>
	replaceChecked(
		xml,
		new RegExp(`(<Spec [^>]*nodes="[^"]*?)\\b${GIANTS_BLOOD},`),
		"$1",
	);

/** The same character with weapon sets 1 and 2 exchanged, as weapon-set-measure.test.ts. */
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

/** Saves the build with socket group `group` as main skill. */
const withMain = (xml: string, group: number) =>
	replaceChecked(xml, /mainSocketGroup="\d+"/, `mainSocketGroup="${group}"`);

let host: EngineHost;
beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

describe("dual wield and Giant's Blood from the tree (R-08-weapon-pair)", () => {
	test("[R-08-weapon-pair] control: with Giant's Blood a greatsword and a buckler for one of two greatswords stay two changes", async () => {
		const r = await compare(host, hold(F5, GREATSWORD_2, BUCKLER), F5);
		await expectReal(
			host,
			r,
			rowOf(r, "Weapon 1") ?? {},
			F5,
			hold(F5, GREATSWORD_2, textIn(F5, "Weapon 2")),
		);
		await expectReal(
			host,
			r,
			rowOf(r, "Weapon 2") ?? {},
			F5,
			hold(F5, GREATSWORD, BUCKLER),
		);
		expect(unitOf(r, "Weapon 1").setKey).toBeUndefined();
		expect(unitOf(r, "Weapon 2").setKey).toBeUndefined();
	}, 120_000);

	test.fails("[R-08-weapon-pair] without Giant's Blood the guide's second greatsword has no number, its first one does", async () => {
		const user = withoutGiantsBlood(hold(F5, GREATSWORD, null));
		const r = await compare(host, hold(F5, GREATSWORD_2, GREATSWORD), user);
		const second = unitOf(r, "Weapon 2");
		expect(second.measuredBy).toBe("none");
		expect(second.note).toMatch(/Giant's Blood, which your build/);
		expect(rowOf(r, "Weapon 2")).toBeUndefined();
		await expectReal(
			host,
			r,
			rowOf(r, "Weapon 1") ?? {},
			user,
			withoutGiantsBlood(hold(F5, GREATSWORD_2, null)),
		);
	}, 120_000);
});

describe("swapped weapon sets (R-08-weapon-pair)", () => {
	test.fails("[R-08-weapon-pair] a guide pair that needs Giant's Blood leaves only its mace, in the user's mapped set", async () => {
		const user = mirrorSets(F7);
		const r = await compare(host, hold(F7, MAUL, BUCKLER), user);
		expect(r.weaponSetMapping).toBe("swapped");
		const buckler = unitOf(r, "Weapon 2");
		expect(buckler.measuredBy).toBe("none");
		expect(buckler.note).toMatch(/Giant's Blood/);
		const mace = unitOf(r, "Weapon 1");
		await expectReal(host, r, mace, user, hold(user, MAUL, null, " Swap"));
		expect(mace.note).toMatch(/Giant's Blood.* and without yours/);
		const entries = buildRankedDifferences(r).filter((e) =>
			/Test (Maul|Buckler)/.test(e.name),
		);
		expect(entries).toHaveLength(1);
		expect(entries[0]?.name).not.toContain("Buckler");
	}, 120_000);

	test("[R-08-weapon-pair] control: a pair the user can hold still moves together", async () => {
		const user = mirrorSets(F7);
		const guide = hold(F7, SCEPTRE, BUCKLER);
		const r = await compare(host, guide, user);
		expect(r.weaponSetMapping).toBe("swapped");
		const u = unitOf(r, "Weapon 1");
		expect(u.setKey).toBe("slotset:Weapon 1+Weapon 2");
		expect(u.note).toBeUndefined();
		await expectReal(host, r, u, user, hold(user, SCEPTRE, BUCKLER, " Swap"));
	}, 120_000);
});

describe("main skill in weapon set 3 (R-08-weapon-pair)", () => {
	test.fails("[R-08-weapon-pair] a sceptre next to a talisman needs Lord of the Wilds: only the talisman is measured", async () => {
		// The guide's own talisman, so the talisman differs too; F5 does not have the keystone.
		const talisman = textIn(xmlOf("F5", "guide"), "Weapon 1 Set 3");
		const user = withMain(F5, 9);
		const r = await compare(
			host,
			hold(user, talisman, SCEPTRE, " Set 3"),
			user,
		);
		const sceptre = unitOf(r, "Weapon 2 Set 3");
		expect(sceptre.measuredBy).toBe("none");
		expect(sceptre.note).toMatch(/Lord of the Wilds/);
		const main = unitOf(r, "Weapon 1 Set 3");
		await expectReal(host, r, main, user, hold(user, talisman, null, " Set 3"));
		expect(main.note).toMatch(/Lord of the Wilds/);
		expect(main.note).not.toMatch(/without yours/);
		const entry = buildRankedDifferences(r).find((e) => /Set 3/.test(e.key));
		// One slot is not a swap of several.
		expect(entry?.flags.some((f) => f.startsWith("slotset:"))).toBe(false);
	}, 120_000);
});
