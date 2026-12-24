import { describe, expect, test } from "vitest";
import { itemAnoints, setItemAnoints } from "../../src/diff/anoints.ts";

// R-08-anoint (spec/R-08.md): the spellings PoB writes and reads for an anoint line. `{unscalable}{enchant}`, `{custom}`
// and the bare line come from builds shared in public.

const amulet = (implicits: number, ...lines: string[]) =>
	[
		"Rarity: RARE",
		"Test Beads",
		"Stellar Amulet",
		`Implicits: ${implicits}`,
		...lines,
	].join("\n");

describe("anoint line spellings (R-08-anoint)", () => {
	test.fails.each([
		"{unscalable}{enchant}",
		"{custom}",
		"{tags:life}{enchant}",
		"",
	])("[R-08-anoint] `%sAllocates` is an anoint line", (tags) => {
		const text = amulet(
			2,
			`${tags}Allocates Zarokh's Gift`,
			"+7 to all Attributes",
		);
		expect(itemAnoints(text)).toEqual(["Zarokh's Gift"]);
		expect(setItemAnoints(text, ["Iron Will"])).toBe(
			amulet(2, "{enchant}Allocates Iron Will", "+7 to all Attributes"),
		);
		expect(setItemAnoints(text, [])).toBe(amulet(1, "+7 to all Attributes"));
	});

	test("[R-08-anoint] jewel sockets and a switched-off line are not anoints", () => {
		for (const line of [
			"Allocates 2 Sinister Jewel sockets",
			"{variant:2}Allocates 3 Sinister Jewel sockets",
			"{disabled}{enchant}Allocates Iron Will",
		])
			expect(itemAnoints(amulet(1, line)), line).toEqual([]);
	});

	test.fails("[R-08-anoint] removing a line that `Implicits` does not count leaves the count", () => {
		const text = amulet(
			1,
			"+7 to all Attributes",
			"+30 to maximum Life",
			"Allocates Polymathy",
		);
		expect(setItemAnoints(text, [])).toBe(
			amulet(1, "+7 to all Attributes", "+30 to maximum Life"),
		);
		expect(setItemAnoints(text, ["Iron Will", "Warlord Berserker"])).toBe(
			amulet(
				2,
				"{enchant}Allocates Warlord Berserker",
				"+7 to all Attributes",
				"+30 to maximum Life",
				"{enchant}Allocates Iron Will",
			),
		);
	});
});
