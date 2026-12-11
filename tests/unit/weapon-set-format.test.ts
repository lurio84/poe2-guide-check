import { describe, expect, test } from "vitest";

// R-30 target tests (spec/R-30.md). Dynamic import: the module lands with the implementation.
const MOD = "../../src/weapon-set-format.ts";
type Mod = {
	normalizeWeaponSetFormat: (xml: string) => string;
	assertNoActiveWeaponSet3: (xml: string, opts: { label: string }) => void;
};
const load = async () => (await import(/* @vite-ignore */ MOD)) as Mod;

const build = (items: string, sets: string[]) =>
	`<PathOfBuilding2><Build/><Items ${items}>${sets.map((s) => `<ItemSet ${s}><Slot name="Weapon 1" itemId="0"/></ItemSet>`).join("")}</Items></PathOfBuilding2>`;

describe("R-30 weapon set format", () => {
	test.fails("[R-30] weaponSet 1/2 on <Items> and every <ItemSet> maps onto useSecondWeaponSet; weaponSet wins over a stale value", async () => {
		const m = await load();
		const out = m.normalizeWeaponSetFormat(
			build('activeItemSet="2" weaponSet="2"', [
				'id="1" weaponSet="1" useSecondWeaponSet="true"',
				'id="2" weaponSet="2"',
			]),
		);
		expect(out).toMatch(/<Items [^>]*useSecondWeaponSet="true"/);
		expect(out).toMatch(/<ItemSet id="1" [^>]*useSecondWeaponSet="false"/);
		expect(out).not.toMatch(/<ItemSet id="1" [^>]*useSecondWeaponSet="true"/);
		expect(out).toMatch(/<ItemSet id="2" [^>]*useSecondWeaponSet="true"/);
		expect(out).toContain('weaponSet="2"');
		expect(m.normalizeWeaponSetFormat(out)).toBe(out);
	});

	test.fails("[R-30] old-format and non-integer weaponSet XML is returned byte-identical", async () => {
		const m = await load();
		const old = build('activeItemSet="1" useSecondWeaponSet="true"', [
			'id="1" useSecondWeaponSet="true"',
		]);
		expect(m.normalizeWeaponSetFormat(old)).toBe(old);
		const odd = build('weaponSet="x" activeItemSet="1"', ['id="1"']);
		expect(m.normalizeWeaponSetFormat(odd)).toBe(odd);
	});

	test.fails("[R-30] weapon set 3 on the active item set is refused by name; on an inactive set it is not", async () => {
		const m = await load();
		const active3 = build('activeItemSet="2" weaponSet="3"', [
			'id="1" weaponSet="1"',
			'id="2" weaponSet="3"',
		]);
		expect(() =>
			m.assertNoActiveWeaponSet3(active3, { label: "User build" }),
		).toThrow(
			"User build has weapon set 3 active, which this tool does not support yet. In Path of Building 2, switch to weapon set 1 or 2 and export again.",
		);
		const inactive3 = build('activeItemSet="1" weaponSet="1"', [
			'id="1" weaponSet="1"',
			'id="2" weaponSet="3"',
		]);
		expect(() =>
			m.assertNoActiveWeaponSet3(inactive3, { label: "Guide build" }),
		).not.toThrow();
		const noSets = build('weaponSet="3"', []);
		expect(() =>
			m.assertNoActiveWeaponSet3(noSets, { label: "Guide build" }),
		).toThrow(/^Guide build has weapon set 3 active/);
	});
});
