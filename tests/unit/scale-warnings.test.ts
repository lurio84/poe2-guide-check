import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { ratioPhrase } from "../../src/report/render.ts";
import {
	LEVEL_GAP_RE,
	levelGapWarning,
	tinyDpsWarning,
} from "../../src/report/scale-warnings.ts";

// R-19-level (spec/R-19.md) and R-17-tiny (spec/R-17.md).

const levels = (guide: number, user: number, points = guide - 1) =>
	({
		basis: {},
		tree: {
			guide: { level: guide, passivePoints: points },
			user: { level: user, passivePoints: user - 1 },
		},
		mainSkill: { guide: { gem: "Radiance" }, user: { gem: "Radiance" } },
	}) as unknown as CompareReport;
const ratios = (dpsRatio: number | null, ehpRatio: number | null = 0.5) => ({
	dpsRatio,
	ehpRatio,
});

describe("[R-19] the guide's level is far from the player's", () => {
	test("[R-19] a guide 15 or more levels below is for an earlier stage", () => {
		expect(levelGapWarning(levels(49, 78), ratios(2))).toBe(
			"This guide is a level 49 build and you are level 78: it is for an earlier stage, so check for the author's later version.",
		);
		expect(levelGapWarning(levels(78, 93), ratios(2))).toBeDefined();
		expect(levelGapWarning(levels(79, 93), ratios(2))).toBeUndefined();
	});

	test("[R-19] not a finished tree saved at a low level, nor a .build file", () => {
		expect(levelGapWarning(levels(1, 93, 120), ratios(2))).toBeUndefined();
		const file = levels(49, 78);
		file.basis.guideSource = "build-file";
		expect(levelGapWarning(file, ratios(2))).toBeUndefined();
	});

	test("[R-19] a guide 25 or more levels above explains a gap, if there is one", () => {
		expect(levelGapWarning(levels(94, 42), ratios(0.1))).toBe(
			"You are level 42 and the guide is level 94: much of the gap may come from the level difference.",
		);
		expect(levelGapWarning(levels(94, 42), ratios(null, 0.1))).toBeDefined();
		expect(levelGapWarning(levels(94, 42), ratios(1.2))).toBeUndefined();
		expect(levelGapWarning(levels(94, 70), ratios(0.1))).toBeUndefined();
	});

	test("[R-19] a level Path of Building took from the passives is not called the player's", () => {
		// The warning beside it says "Your code says level 90 ... so your numbers are for level 57" (R-06-auto-level).
		const auto = (guide: number, user: number, savedLevel: number) => {
			const c = levels(guide, user);
			Object.assign(c.tree?.user ?? {}, { savedLevel });
			return c;
		};
		const above = levelGapWarning(auto(94, 57, 90), ratios(0.1));
		expect(above).toBe(
			"Your numbers are for level 57 and the guide is level 94: much of the gap may come from the level difference.",
		);
		const below = levelGapWarning(auto(40, 57, 90), ratios(2));
		expect(below).toBe(
			"This guide is a level 40 build and your numbers are for level 57: it is for an earlier stage, so check for the author's later version.",
		);
		for (const text of [above, below]) expect(text).toMatch(LEVEL_GAP_RE);
	});
});

describe("[R-17] a main skill at next to none of the guide's DPS", () => {
	test("[R-17] asks whether it is the skill the player plays", () => {
		expect(tinyDpsWarning(levels(94, 90), ratios(0.012))).toBe(
			"Your Radiance deals 1 % of the guide's damage. Is it the skill you play? If not, select it in Path of Building and copy the code again.",
		);
		// Rounded as the headline above it rounds.
		for (const [ratio, share] of [
			[0.016, "deals 2 % of the guide's damage."],
			[0.007, "deals 1 % of the guide's damage."],
			[0.004, "deals under 1 % of the guide's damage."],
		] as const) {
			expect(tinyDpsWarning(levels(94, 90), ratios(ratio))).toContain(share);
			expect(share).toContain(ratioPhrase(ratio, "the guide's damage"));
		}
		expect(tinyDpsWarning(levels(94, 90), ratios(0.02))).toBeUndefined();
		expect(tinyDpsWarning(levels(94, 90), ratios(null))).toBeUndefined();
	});

	test("[R-17] not when the level explains it, the player picked the skill or another warning asks", () => {
		const low = ratios(0.004);
		expect(tinyDpsWarning(levels(94, 42), low)).toBeUndefined();
		for (const over of [
			// Full DPS is not that skill's own.
			{ dpsStat: "FullDPS" },
			{ mainSkillChoice: {} },
			{ mainSkillNotice: {} },
			{
				mainSkill: {
					guide: {},
					user: { gem: "Bow Shot", defaultAttack: true },
				},
			},
		])
			expect(
				tinyDpsWarning(
					{ ...levels(94, 90), ...over } as unknown as CompareReport,
					low,
				),
			).toBeUndefined();
	});
});
