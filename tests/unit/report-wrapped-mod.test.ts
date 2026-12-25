import { expect, test } from "vitest";
import { itemMods } from "../../src/report/top-detail.ts";

// R-11 top detail: PoB's mod data holds some mods as two lines; the item text keeps both.

const item = (name: string, mods: string[], uncounted?: string[]) => ({
	name,
	uncounted,
	rarity: "UNIQUE",
	text: [
		"Rarity: UNIQUE",
		name,
		"Abyssal Signet",
		"Implicits: 0",
		...mods,
	].join("\n"),
});

test("[R-11] a mod written on two lines is one mod line", () => {
	const mods = itemMods(
		item("G", [
			"{tags:attack}20% chance to gain Onslaught for 3 seconds when you kill an",
			"{tags:attack} enemy affected by Abyssal Wasting",
		]),
		item("U", ["38% increased Critical Hit Chance"]),
	);
	expect(mods).toEqual([
		"Guide has: 20% chance to gain Onslaught for 3 seconds when you kill an enemy affected by Abyssal Wasting",
		"You have: 38% increased Critical Hit Chance",
	]);
});

test("[R-11] two mods that share their first line stay told apart", () => {
	const first = "Wind Skills count";
	expect(
		itemMods(
			item("G", [first, "as being boosted by Shocked Ground"]),
			item("U", [first, "as being boosted by Chilled Ground"]),
		),
	).toEqual([
		"Guide has: Wind Skills count as being boosted by Shocked Ground",
		"You have: Wind Skills count as being boosted by Chilled Ground",
	]);
});

test("[R-11] [R-11m] a line Path of Building leaves out by itself does not go on from the mod above", () => {
	const second = "additional Elemental Infusion of the same type";
	const resistance = "+20% to Chaos Resistance";
	expect(
		itemMods(
			item("G", [resistance, second], [second]),
			item("U", [resistance]),
		),
	).toEqual([`Guide has: ${second}`]);
	const first = "18% chance when collecting an Elemental Infusion to gain an";
	expect(
		itemMods(item("G", [first, second], [`${first} ${second}`]), item("U", [])),
	).toEqual([`Guide has: ${first} ${second}`]);
});
