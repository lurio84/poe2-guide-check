import { describe, expect, test } from "vitest";

// R-11-verdict (spec/R-11.md). Target test written by Claude before the implementation:
// `test` until the integrator removes `.fails`. Dynamic import: the helpers do not exist yet,
// and a static import of a missing export would fail the whole file.
// biome-ignore lint/suspicious/noExplicitAny: module shape checked by the tests
const render = (): Promise<any> => import("../../src/report/render.ts");

type E = {
	source: "compare" | "loop";
	key: string;
	name: string;
	category: string;
	dpsPercent: number;
	ehpPercent: number;
	flags: string[];
};

const e = (
	key: string,
	dpsPercent: number,
	ehpPercent: number,
	flags: string[] = [],
): E => ({
	source: "compare",
	key,
	name: key,
	category: key.startsWith("config:") ? "config" : "item",
	dpsPercent,
	ehpPercent,
	flags,
});

describe("verdictOf (R-11-verdict)", () => {
	test("[R-11] dominant metric decides", async () => {
		const { verdictOf } = await render();
		expect(verdictOf(e("slot:A", 12, 0))).toBe("adopt");
		expect(verdictOf(e("slot:B", 0, -8))).toBe("keep-yours");
		// F1 Belt: DPS +1.1 %, EHP -70.9 % -> yours is better
		expect(verdictOf(e("slot:Belt", 1.1, -70.9))).toBe("keep-yours");
		// F1 Body Armour: DPS -4.1 %, EHP +101.2 % -> adopt (trade-off)
		expect(verdictOf(e("slot:Body Armour", -4.1, 101.2))).toBe("adopt");
		expect(verdictOf(e("slot:C", -24.5, 27.5))).toBe("adopt");
	});

	test("[R-11] exact tie with opposite signs is unclear", async () => {
		const { verdictOf } = await render();
		expect(verdictOf(e("slot:T", 5, -5))).toBe("unclear");
	});

	test("[R-11] config rows are check-config whatever their sign", async () => {
		const { verdictOf } = await render();
		expect(verdictOf(e("config:multiplierRage", -45.6, 0))).toBe(
			"check-config",
		);
		expect(verdictOf(e("config:multiplierCombo", 50.5, 0))).toBe(
			"check-config",
		);
	});

	test("[R-11] illegal / ambiguous flags (exact) are unclear", async () => {
		const { verdictOf } = await render();
		expect(verdictOf(e("support:7:Minion Pact II", 35, 0, ["illegal"]))).toBe(
			"unclear",
		);
		expect(verdictOf(e("slot:Ring 1", 9, 0, ["ambiguous"]))).toBe("unclear");
		expect(verdictOf(e("slot:Ring 2", 9, 0, ["ambiguous-replacement"]))).toBe(
			"unclear",
		);
		// free-text flags don't count
		expect(
			verdictOf(e("slot:Helmet", -3.4, -25.8, ["loop: x (DPS 1 %, EHP 2 %)"])),
		).toBe("keep-yours");
		expect(
			verdictOf(
				e("loop:set", 22.4, -3.3, ["jewelset:61419", "set members disagree"]),
			),
		).toBe("adopt");
	});
});

describe("selectHeadlines (R-11-verdict)", () => {
	// already in rankedDifferences order (descending |impact|)
	const ranked = [
		e("loop:Belt", 0, 67.9),
		e("config:multiplierCombo", 50.5, 0),
		e("support:7:Minion Pact II", 35, 0, ["illegal"]),
		e("slot:Gloves", -24.5, 27.5),
		e("slot:Helmet", -3.4, -25.8),
		e("group:10", 17.7, 0),
		e("loop:Pounce", -16.7, 0),
		e("jewel:61834", -16.3, 0),
		e("node:1", 12.2, 0),
		e("slot:Tie", 10, -10),
		e("jewel:2", -9, 0),
		e("config:buffOnslaught", 9.8, 0),
	];

	test("[R-11] top = first 3 adopt, keep = first 3 keep-yours, config = all", async () => {
		const { selectHeadlines } = await render();
		const { top, keepYours, configChecks } = selectHeadlines(ranked);
		expect(top.map((x: E) => x.key)).toEqual([
			"loop:Belt",
			"slot:Gloves",
			"group:10",
		]);
		expect(keepYours.map((x: E) => x.key)).toEqual([
			"slot:Helmet",
			"loop:Pounce",
			"jewel:61834",
		]);
		expect(configChecks.map((x: E) => x.key)).toEqual([
			"config:multiplierCombo",
			"config:buffOnslaught",
		]);
	});

	test("[R-11] never backfilled; does not reorder or mutate ranked", async () => {
		const { selectHeadlines } = await render();
		const small = [e("slot:A", -5, 0), e("support:1:X", 4, 0, ["illegal"])];
		const before = JSON.stringify(small);
		const { top, keepYours, configChecks } = selectHeadlines(small);
		expect(top).toEqual([]);
		expect(keepYours.map((x: E) => x.key)).toEqual(["slot:A"]);
		expect(configChecks).toEqual([]);
		expect(JSON.stringify(small.map(({ key }) => key))).toBe(
			JSON.stringify(JSON.parse(before).map((x: E) => x.key)),
		);
	});
});
