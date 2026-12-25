import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import {
	type DpsLines,
	skippedDpsStats,
	usableDpsStat,
} from "../../src/compare/dps-stat.ts";
import { INFINITE_DPS, keyRows, mergeRows } from "../../src/compare/rows.ts";
import type { BuilderRow } from "../../src/compare/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { dpsStatNote, dpsStatWarning } from "../../src/report/dps-stat.ts";
import { plainSummaryOf, renderPlainSummary } from "../../src/report/render.ts";

// R-17t (spec/R-17.md): the parts that need no engine.

const lines = (over: Partial<DpsLines> = {}): DpsLines => ({
	shown: ["FullDPS", "CombinedDPS", "TotalDPS"],
	average: false,
	countsFull: true,
	infinite: [],
	sidebar: { FullDPS: 9, CombinedDPS: 7, TotalDPS: 5, AverageDamage: 3 },
	...over,
});
const NONE_COUNTED = { countsFull: false, infinite: [] } as const;
/** The stat used by `user` against `guide`. */
const statOf = (
	user: DpsLines,
	guide: Parameters<typeof skippedDpsStats>[1] = NONE_COUNTED,
) => usableDpsStat(user, skippedDpsStats(user, guide));
/** A main skill that does no damage. */
const HARMLESS = {
	shown: ["FullDPS"],
	sidebar: { FullDPS: 9, CombinedDPS: 0, TotalDPS: 0, AverageDamage: 0 },
};

describe("[R-17t] which sidebar lines are skipped", () => {
	test("[R-17t] none when both builds can use the first one", () => {
		expect(skippedDpsStats(lines(), lines())).toEqual([]);
		expect(
			skippedDpsStats(lines({ shown: ["TotalDPS"] }), NONE_COUNTED),
		).toEqual([]);
		expect(skippedDpsStats(lines({ shown: [] }), NONE_COUNTED)).toEqual([]);
	});

	test("[R-17t] Full DPS the guide does not have, when the user's sidebar has another line", () => {
		const skip = [{ stat: "FullDPS", reason: "guide-has-none" }];
		expect(skippedDpsStats(lines(), NONE_COUNTED)).toEqual(skip);
		expect(skippedDpsStats(lines(HARMLESS), NONE_COUNTED)).toEqual([]);
		// The average hit is a line too (R-17n).
		const average = lines({ shown: ["FullDPS"], average: true });
		expect(skippedDpsStats(average, NONE_COUNTED)).toEqual(skip);
		expect(statOf(average)).toBe("AverageDamage");
		// A .build guide has no DPS to compare.
		expect(skippedDpsStats(lines(), undefined)).toEqual([]);
	});

	test("[R-17t] Full DPS that counts other skills in each build", () => {
		const counting = (...countedSkills: string[]) => lines({ countedSkills });
		const skip = [{ stat: "FullDPS", reason: "other-skills" }];
		for (const guide of [["Orb"], ["Orb", "Spark"]])
			expect(skippedDpsStats(counting("Spark"), counting(...guide))).toEqual(
				skip,
			);
		expect(skippedDpsStats(counting("Spark"), counting("Spark"))).toEqual([]);
		expect(
			skippedDpsStats({ ...counting("Spark"), ...HARMLESS }, counting("Orb")),
		).toEqual([]);
	});

	test("[R-17t] Combined DPS takes the place of Full DPS where the sidebar hides it", () => {
		// PoB hides it beside an equal line, such as "Total DPS inc. Ignite" or "Total DPS inc. DoT".
		expect(statOf(lines({ shown: ["FullDPS", "TotalDPS"] }))).toBe(
			"CombinedDPS",
		);
		expect(statOf(lines({ shown: ["FullDPS"] }))).toBe("CombinedDPS");
		expect(
			statOf(lines({ shown: ["FullDPS", "TotalDPS"], infinite: ["FullDPS"] })),
		).toBe("CombinedDPS");
		expect(statOf(lines(HARMLESS))).toBe("FullDPS");
		// Without Full DPS in the sidebar its own lines decide, as before.
		expect(statOf(lines({ shown: ["TotalDPS"] }))).toBe("TotalDPS");
	});

	test("[R-17t] every infinite line, on either side, down to the first usable one", () => {
		expect(
			skippedDpsStats(lines({ infinite: ["FullDPS"] }), {
				countsFull: true,
				infinite: ["FullDPS", "CombinedDPS"],
			}),
		).toEqual([
			{ stat: "FullDPS", reason: "infinite", guide: true, user: true },
			{ stat: "CombinedDPS", reason: "infinite", guide: true },
		]);
		// A line after the one used does not matter.
		expect(
			skippedDpsStats(lines({ infinite: ["TotalDPS"] }), undefined),
		).toEqual([]);
		// Full DPS stays when every other line is infinite.
		expect(
			skippedDpsStats(
				lines({ infinite: ["CombinedDPS", "TotalDPS"] }),
				NONE_COUNTED,
			),
		).toEqual([]);
	});
});

describe("[R-17t] a change that makes the DPS infinite", () => {
	// The bridge's JSON has no infinity: null.
	const infinite = {
		category: "Support Gem",
		name: "Living Lightning II",
		impact: null,
		impactPercent: null,
	} as unknown as BuilderRow;
	const candidate = {
		key: "support:1:Living Lightning II",
		category: "Support Gem",
		name: "Living Lightning II",
		evaluated: true,
	};

	test("[R-17t] a Compare row keeps its EHP and says so", () => {
		const dps = keyRows([infinite], [candidate], "dps");
		const ehp = keyRows(
			[{ ...infinite, impact: 5, impactPercent: 1 }],
			[candidate],
			"ehp",
		);
		expect(mergeRows("FullDPS", [candidate], { dps, ehp })).toMatchObject([
			{ dps: 0, dpsPercent: 0, ehp: 5, ehpPercent: 1, flags: [INFINITE_DPS] },
		]);
	});

	test("[R-17t] a loop unit is not measured", () => {
		const belt = (roll: number) => ({
			name: "Headhunter",
			rarity: "UNIQUE",
			text: `Rarity: UNIQUE\nHeadhunter\nHeavy Belt\n+${roll} to maximum Life`,
		});
		const input = {
			units: [
				{
					kind: "item" as const,
					slot: "Belt",
					user: belt(40),
					guide: belt(60),
					sameName: true,
				},
			],
			rows: [],
			weaponSetMapping: "identity" as const,
			userFlags: userFlagsFor("identity", false),
			guideGroups: [],
		};
		const [request] = classifyUnits(input).loopRequests;
		const { units } = classifyUnits({
			...input,
			loopResults: [
				{ id: request?.id as string, dpsPct: Number.NaN, ehpPct: 3 },
			],
		});
		expect(units).toMatchObject([
			{ measuredBy: "none", reason: "other", note: INFINITE_DPS },
		]);
	});
});

describe("[R-17t] what the report says", () => {
	test("[R-17t] an infinite line is a warning that names the build and the stat used", () => {
		expect(
			dpsStatWarning({
				dpsStat: "CombinedDPS",
				skippedDpsStats: [{ stat: "FullDPS", reason: "infinite", user: true }],
			}),
		).toBe(
			"Path of Building shows an infinite Full DPS for your build, so DPS here is the main skill's Combined DPS on both sides.",
		);
		expect(
			dpsStatWarning({
				dpsStat: "none",
				skippedDpsStats: [
					{ stat: "FullDPS", reason: "infinite", user: true, guide: true },
				],
			}),
		).toBe(
			"Path of Building shows an infinite Full DPS for your build and the guide, so DPS is not measured.",
		);
		expect(dpsStatWarning({ dpsStat: "TotalDPS" })).toBeUndefined();
	});

	test("[R-17t] a guide without Full DPS is a note, not a warning", () => {
		const report = {
			dpsStat: "TotalDPS" as const,
			skippedDpsStats: [
				{ stat: "FullDPS" as const, reason: "guide-has-none" as const },
			],
		};
		expect(dpsStatWarning(report)).toBeUndefined();
		expect(dpsStatNote(report)).toContain("the guide counts none");
		expect(dpsStatNote({ dpsStat: "FullDPS" })).toBeUndefined();
	});

	test("[R-17t] Full DPS with nothing else to compare: what the guide's counts, and why there is no other number", () => {
		const note = (what: string) =>
			`DPS: this is your Full DPS. The guide's counts ${what}, and your main skill has no DPS number of its own to compare instead.`;
		expect(dpsStatNote({ dpsStat: "FullDPS", guideHasNoFullDps: true })).toBe(
			note("no skill"),
		);
		expect(dpsStatNote({ dpsStat: "FullDPS", fullDpsSkillsDiffer: true })).toBe(
			note("other skills"),
		);
	});

	test("[R-17t] Full DPS only on the user's side: no ratio", () => {
		const totals = { CombinedDPS: 100, TotalEHP: 50 };
		const pair = { guide: totals, user: totals };
		const report = {
			dpsStat: "FullDPS" as const,
			dpsComparable: true,
			guideHasNoFullDps: true as const,
			basis: { preset: "pinnacle-boss" },
			profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
		} as unknown as Parameters<typeof plainSummaryOf>[0];
		const plain = plainSummaryOf(report);
		expect(plain).toMatchObject({ dpsRatio: null, dpsWithheld: "full-dps" });
		expect(renderPlainSummary(plain as NonNullable<typeof plain>)).toBe(
			"In short: DPS is not compared because the guide counts no skill in Full DPS; your build has 1.0× the guide's EHP (effective HP), realistic profile, preset Pinnacle boss.",
		);
		const { guideHasNoFullDps: _none, ...rest } = report;
		const other = plainSummaryOf({ ...rest, fullDpsSkillsDiffer: true });
		expect(renderPlainSummary(other as NonNullable<typeof other>)).toBe(
			"In short: DPS is not compared because the guide's Full DPS counts different skills from yours; your build has 1.0× the guide's EHP (effective HP), realistic profile, preset Pinnacle boss.",
		);
	});
});
