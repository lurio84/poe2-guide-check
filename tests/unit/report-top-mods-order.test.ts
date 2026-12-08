import { describe, expect, it } from "vitest";
import { itemMods } from "../../src/report/top-detail.ts";

const item = (implicits: string[], explicits: string[]) => ({
	name: "Test Belt",
	rarity: "UNIQUE",
	text: [
		"Rarity: UNIQUE",
		"Test Belt",
		"Leather Belt",
		`Implicits: ${implicits.length}`,
		...implicits,
		...explicits,
	].join("\n"),
});

describe("[R-11-top] explicit mods before implicit lines", () => {
	it("puts explicit differences first, implicits fill the rest, in item order", () => {
		const guide = item(["G imp 1", "G imp 2"], ["G exp 1", "G exp 2"]);
		const user = item(["U imp 1", "U imp 2"], ["U exp 1", "U exp 2"]);
		const mods = itemMods(guide, user);
		expect(mods).toEqual([
			"Guide has: G exp 1",
			"You have: U exp 1",
			"Guide has: G exp 2",
			"You have: U exp 2",
			"Guide has: G imp 1",
			"You have: U imp 1",
			"Guide has: G imp 2",
			"You have: U imp 2",
		]);
		expect(mods.slice(0, 4).some((m) => m.includes("imp"))).toBe(false);
	});

	it("keeps shared lines out and treats text without Implicits as explicit", () => {
		const guide = item(["same"], ["G exp"]);
		const user = { ...item(["same"], []), text: "a\nb\nc\nsame\nU exp" };
		expect(itemMods(guide, user)).toEqual([
			"Guide has: G exp",
			"You have: U exp",
		]);
	});
});
