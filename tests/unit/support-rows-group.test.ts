import { describe, expect, test } from "vitest";
import { supportRowGroup } from "../../src/compare/rows.ts";
import type { SkillGroupFact } from "../../src/diff/skills-types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";

// R-17s (spec/R-17.md): the parts that need no engine.

const group = (names: string[], source: string | null = null) =>
	({
		source,
		enabled: true,
		set1: true,
		set2: true,
		gems: names.map((name, i) => ({ name, support: i > 0, enabled: true })),
	}) as unknown as SkillGroupFact;
const FLAGS = userFlagsFor("identity", false);

describe("[R-17s] which guide group the support rows try", () => {
	const small = group(["Spark", "A"]);
	const full = group(["Spark", "A", "B"]);

	test("[R-17s] the headline's own group when it holds the same skill, else the paired one", () => {
		const pick = (guide: SkillGroupFact[], headline: number) =>
			supportRowGroup(guide, [small], FLAGS, 1, headline);
		expect(pick([small, full], 2)).toBe(2);
		expect(pick([small, full], 1)).toBe(1);
		expect(pick([small, group(["Arc"])], 2)).toBe(1);
		expect(pick([small, group(["Spark", "B"], "Item:1")], 2)).toBe(1);
		expect(pick([group(["Arc"])], 1)).toBeUndefined();
	});
});
