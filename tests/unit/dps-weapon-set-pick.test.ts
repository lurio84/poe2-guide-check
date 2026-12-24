import { describe, expect, test } from "vitest";
import {
	type DpsSetReading,
	dpsStatForSets,
	pickDpsWeaponSet,
	type WeaponSetDps,
} from "../../src/compare/dps-stat.ts";
import { activeWeaponSet } from "../../src/diff/weaponsets.ts";
import { ehpWeaponSetNote } from "../../src/report/render.ts";
import { savedOnWeaponSet } from "../../src/weapon-set-format.ts";

// R-17u (spec/R-17.md): the parts that need no engine.

const reading = (
	set: 1 | 2 | 3,
	TotalDPS: number,
	over: Partial<DpsSetReading> = {},
): DpsSetReading => ({
	set,
	shown: ["TotalDPS"],
	average: false,
	countsFull: false,
	infinite: [],
	sidebar: { FullDPS: 0, CombinedDPS: 0, TotalDPS, AverageDamage: 0 },
	...over,
});
const build = (...sets: DpsSetReading[]): WeaponSetDps => ({
	saved: sets[0]?.set ?? 1,
	sets,
});

describe("[R-17u] the weapon set DPS is read in", () => {
	test("[R-17u] the set where the stat is higher, whichever is saved", () => {
		const low = reading(1, 16653);
		const high = reading(2, 89614);
		expect(pickDpsWeaponSet(build(low, high), "TotalDPS")).toBe(2);
		expect(pickDpsWeaponSet(build(high, low), "TotalDPS")).toBe(2);
	});

	test("[R-17u] the saved set on a tie, without another set, without a stat", () => {
		const other = reading(2, 100 * (1 + 1e-10));
		expect(pickDpsWeaponSet(build(reading(1, 100), other), "TotalDPS")).toBe(1);
		expect(
			pickDpsWeaponSet(build(reading(1, 0), reading(2, 0)), "TotalDPS"),
		).toBe(1);
		expect(pickDpsWeaponSet(build(reading(3, 100)), "TotalDPS")).toBe(3);
		expect(pickDpsWeaponSet(build(reading(1, 1), reading(2, 2)), "none")).toBe(
			1,
		);
	});

	test("[R-17u] an infinite value is no reason to pick a set", () => {
		const infinite = reading(2, 0, { infinite: ["TotalDPS"] });
		expect(pickDpsWeaponSet(build(reading(1, 5), infinite), "TotalDPS")).toBe(
			1,
		);
	});

	test("[R-17u] the stat is the saved set's, or the other one's when the skill has no DPS in the saved set", () => {
		const nothing = reading(1, 0, { shown: [] });
		const combined = reading(2, 7, { shown: ["CombinedDPS", "TotalDPS"] });
		expect(dpsStatForSets(build(reading(1, 5), combined), undefined)).toBe(
			"TotalDPS",
		);
		expect(dpsStatForSets(build(nothing, combined), undefined)).toBe(
			"CombinedDPS",
		);
		expect(dpsStatForSets(build(nothing), undefined)).toBe("none");
	});

	test("[R-17u] Full DPS only when the guide counts skills in it, in either set (R-17t)", () => {
		const user = build(
			reading(1, 5, { shown: ["FullDPS", "TotalDPS"], countsFull: true }),
		);
		const counted = reading(2, 5, { countsFull: true });
		expect(dpsStatForSets(user, build(reading(1, 5)))).toBe("TotalDPS");
		expect(dpsStatForSets(user, build(reading(1, 5), counted))).toBe("FullDPS");
	});
});

describe("[R-17u] the build saved on another weapon set", () => {
	const xml = (items: string, sets: string) =>
		`<PathOfBuilding2><Notes><![CDATA[<Items weaponSet="1">]]></Notes><Items ${items}>${sets}</Items></PathOfBuilding2>`;

	test("[R-17u] writes it on Items and the active item set only", () => {
		const before = xml(
			'activeItemSet="7" weaponSet="1" useSecondWeaponSet="false"',
			'<ItemSet id="2" weaponSet="1"/><ItemSet id="7" weaponSet="1"><Slot name="Belt"/></ItemSet>',
		);
		const after = savedOnWeaponSet(before, 2);
		expect(after).toBe(
			xml(
				'activeItemSet="7" weaponSet="2" useSecondWeaponSet="true"',
				'<ItemSet id="2" weaponSet="1"/><ItemSet id="7" weaponSet="2" useSecondWeaponSet="true"><Slot name="Belt"/></ItemSet>',
			),
		);
		expect(activeWeaponSet(before)).toBe(1);
		expect(activeWeaponSet(after)).toBe(2);
	});

	test("[R-17u] old files without weaponSet, and files without item sets", () => {
		const old = savedOnWeaponSet(
			xml('useSecondWeaponSet="true"', '<ItemSet useSecondWeaponSet="true"/>'),
			1,
		);
		expect(activeWeaponSet(old)).toBe(1);
		expect(old).toContain(
			'<ItemSet useSecondWeaponSet="false" weaponSet="1"/>',
		);
		expect(activeWeaponSet(savedOnWeaponSet(xml("", ""), 2))).toBe(2);
	});
});

describe("[R-17u] what the report says", () => {
	test("[R-17u] equal EHP in both sets: read in the DPS set", () => {
		const side = { saved: 1, measured: 2, keptBy: "equal" };
		expect(
			ehpWeaponSetNote({ guide: side, user: { ...side, measured: 1 } }),
		).toContain(
			"the guide is measured in set 2, where its DPS is read, because both sets give the same EHP; your build stays in set 1 because both sets give the same EHP",
		);
	});
});
