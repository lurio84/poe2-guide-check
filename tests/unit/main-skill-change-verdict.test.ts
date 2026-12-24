import { describe, expect, test } from "vitest";
import { mainSkillChangeFlag } from "../../src/compare/main-skill-change.ts";
import { selectHeadlines, verdictOf } from "../../src/report/render.ts";

const row = (dpsPercent: number, ehpPercent: number, flags: string[]) => ({
	key: "slot:Weapon 1",
	dpsPercent,
	ehpPercent,
	flags,
});
const FLAG = mainSkillChangeFlag({ before: "Solar Orb", after: "Comet" });

describe("a row whose main skill leaves (R-08-granted item 4)", () => {
	test("[R-08-granted] a gain is unclear, never adopt, and takes no top card", () => {
		const gain = row(92.2, 0, [FLAG]);
		expect(verdictOf(gain)).toBe("unclear");
		expect(verdictOf(row(0, 23.2, [FLAG]))).toBe("unclear");
		expect(selectHeadlines([gain]).top).toEqual([]);
		expect(verdictOf(row(92.2, 0, []))).toBe("adopt");
	});

	test("[R-08-granted] a loss is still keep yours", () => {
		expect(verdictOf(row(-100, 23.2, [FLAG]))).toBe("keep-yours");
	});
});
