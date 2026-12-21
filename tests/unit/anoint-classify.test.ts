import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import type { AnointUnit } from "../../src/diff/anoints.ts";
import type { ItemUnit } from "../../src/diff/items.ts";
import type { ItemFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";

// R-08-anoint classification on synthetic units (spec/R-08.md).

const fact = (name: string, anoints: string[]): ItemFact => ({
	name,
	rarity: "UNIQUE",
	text: [
		"Rarity: UNIQUE",
		name,
		"Base",
		`Implicits: ${anoints.length}`,
		...anoints.map((a) => `{enchant}Allocates ${a}`),
		"+10 to Dexterity",
	].join("\n"),
});
const itemUnit = (slot: string, guide: ItemFact, user: ItemFact): ItemUnit => ({
	kind: "item",
	slot,
	user,
	guide,
	sameName: guide.name === user.name,
});
const row = (key: string) => ({
	key,
	category: "Item",
	name: key,
	dps: 1,
	dpsPercent: 1,
	ehp: 0,
	ehpPercent: 0,
});
const classify = (
	units: (ItemUnit | AnointUnit)[],
	rows = [row("slot:Amulet")],
) =>
	classifyUnits({
		units,
		rows,
		weaponSetMapping: "identity",
		userFlags: userFlagsFor("identity", false),
		guideGroups: [],
	});

describe("anoint classification (R-08-anoint)", () => {
	test("[R-08] equal anoint sets in another order and case keep the Compare row", () => {
		const r = classify([
			itemUnit(
				"Amulet",
				fact("A", ["Iron Will", "Zarokh's Gift"]),
				fact("B", ["zarokh's gift", "IRON WILL"]),
			),
		]);
		expect(r.units[0]).toMatchObject({
			measuredBy: "compare",
			rowKeys: ["slot:Amulet"],
		});
		expect(r.loopRequests).toEqual([]);
	});

	test("[R-08] differing sets: the guide item takes the user's whole anoint set", () => {
		const r = classify([
			itemUnit(
				"Amulet",
				fact("A", ["Iron Will", "Zarokh's Gift"]),
				fact("B", ["Warlord Berserker"]),
			),
		]);
		expect(r.unmappedRows).toEqual([]);
		expect(r.loopRequests).toHaveLength(1);
		const text = (r.loopRequests[0] as { guideText: string }).guideText;
		expect(text).toContain(
			"Implicits: 1\n{enchant}Allocates Warlord Berserker\n",
		);
		expect(text).not.toContain("Iron Will");
		expect(text).not.toContain("Zarokh's Gift");
	});

	test("[R-08] Kalandra ring slots keep their set measurement and drop anoint units", () => {
		const guideRing = fact("Kalandra's Touch", ["Iron Will"]);
		const userRing = fact("Ring X", []);
		const anoint: AnointUnit = {
			kind: "anoint",
			slot: "Ring 1",
			notable: "Iron Will",
			user: userRing,
			guideAnoints: ["Iron Will"],
		};
		const r = classify([itemUnit("Ring 1", guideRing, userRing), anoint], []);
		expect(r.units.map((u) => u.kind)).toEqual(["item"]);
		expect(r.loopRequests.map((q) => q.kind)).toEqual(["slotset"]);
	});
});
