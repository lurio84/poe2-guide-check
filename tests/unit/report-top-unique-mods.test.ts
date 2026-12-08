import { describe, expect, it } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import {
	buildEntryDetail,
	MAX_UNIQUE_EXPLICIT_PER_SIDE,
} from "../../src/report/top-detail.ts";

const item = (
	rarity: string,
	prefix: string,
	implicits: string[],
	explicits: number,
) => ({
	name: `${prefix} item`,
	rarity,
	text: [
		`Rarity: ${rarity}`,
		`${prefix} item`,
		"Leather Belt",
		`Implicits: ${implicits.length}`,
		...implicits,
		...Array.from({ length: explicits }, (_, i) => `${prefix} exp ${i + 1}`),
	].join("\n"),
});

const detail = (guide: unknown, user: unknown) =>
	buildEntryDetail(
		{ source: "loop", key: "slot:Belt", name: "Belt" },
		{} as CompareReport,
		[{ kind: "item", slot: "Belt", guide, user } as unknown as ClassifiedUnit],
	);

describe("[R-11-top] unique-vs-unique explicit mods", () => {
	it("shows every differing explicit line when under the per-side cap", () => {
		const d = detail(item("UNIQUE", "G", [], 6), item("UNIQUE", "U", [], 6));
		expect(d.mods).toHaveLength(12);
		expect(d.mods?.[0]).toBe("Guide has: G exp 1");
		expect(d.mods?.[1]).toBe("You have: U exp 1");
		expect(d.mods).toContain("Guide has: G exp 6");
	});

	it("enforces the per-side cap", () => {
		const n = MAX_UNIQUE_EXPLICIT_PER_SIDE;
		expect(n).toBe(8);
		const d = detail(item("UNIQUE", "G", [], 12), item("UNIQUE", "U", [], 3));
		const g = (d.mods ?? []).filter((m) => m.startsWith("Guide has: "));
		const u = (d.mods ?? []).filter((m) => m.startsWith("You have: "));
		expect(g).toHaveLength(n);
		expect(u).toHaveLength(3);
		expect(g.at(-1)).toBe(`Guide has: G exp ${n}`);
	});

	it("keeps the MAX_MODS cap against a rare item", () => {
		const d = detail(item("UNIQUE", "G", [], 6), item("RARE", "U", [], 6));
		expect(d.mods).toHaveLength(4);
	});

	it("never lets implicit lines exceed the cap", () => {
		const d = detail(
			item("UNIQUE", "G", ["G imp 1", "G imp 2", "G imp 3"], 1),
			item("UNIQUE", "U", ["U imp 1", "U imp 2", "U imp 3"], 1),
		);
		expect(d.mods).toEqual([
			"Guide has: G exp 1",
			"You have: U exp 1",
			"Guide has: G imp 1",
			"You have: U imp 1",
		]);
		const many = detail(
			item("UNIQUE", "G", ["G imp 1", "G imp 2"], 6),
			item("UNIQUE", "U", ["U imp 1", "U imp 2"], 6),
		);
		expect(many.mods?.some((m) => m.includes("imp"))).toBe(false);
		expect(many.mods).toHaveLength(12);
	});
});
