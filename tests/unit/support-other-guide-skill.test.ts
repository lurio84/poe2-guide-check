import { describe, expect, test } from "vitest";
import { withGuideSkill } from "../../src/compare/rows.ts";
import type { Row } from "../../src/compare/types.ts";
import { selectHeadlines, verdictOf } from "../../src/report/render.ts";

// R-17s (spec/R-17.md): the parts that need no engine.

const entry = (dpsPercent: number, over: object = {}) => ({
	key: "support:1:A",
	dpsPercent,
	ehpPercent: 0,
	flags: [],
	guideSkill: "Arc",
	...over,
});

describe("[R-17s] a gem the guide uses on another skill", () => {
	test("[R-17s] its row names that skill and keeps its numbers", () => {
		const row = { key: "support:1:A", dpsPercent: 5 } as Row;
		const other = { key: "slot:Belt", dpsPercent: 5 } as Row;
		expect(withGuideSkill([row, other], "Arc")).toEqual([
			{ ...row, guideSkill: "Arc", flags: ["the guide uses it on Arc"] },
			other,
		]);
	});

	test("[R-17s] a gain is worth trying, never the guide's version to adopt; it keeps its card", () => {
		expect(verdictOf(entry(5))).toBe("try");
		expect(verdictOf({ ...entry(5), guideSkill: undefined })).toBe("adopt");
		expect(verdictOf(entry(-5))).toBe("keep-yours");
		expect(verdictOf(entry(5, { flags: ["illegal"] }))).toBe("unclear");
		const gain = entry(5);
		expect(selectHeadlines([gain]).top).toEqual([gain]);
	});
});
