import { describe, expect, test } from "vitest";
import {
	type DpsLines,
	dpsAilmentsField,
	dpsStatForSets,
	pickDpsWeaponSet,
	skippedDpsStats,
	usableDpsStat,
} from "../../src/compare/dps-stat.ts";
import type { AilmentDps, CompareReport } from "../../src/compare/types.ts";
import { dpsAilmentsNote } from "../../src/report/dps-stat.ts";

// R-17x (spec/R-17.md): poison, bleed and ignite count in the DPS. The parts that need no engine.

const lines = (over: Partial<DpsLines> = {}): DpsLines => ({
	shown: ["TotalDPS"],
	average: false,
	countsFull: false,
	infinite: [],
	sidebar: { FullDPS: 0, CombinedDPS: 7, TotalDPS: 5, AverageDamage: 3 },
	ailments: {},
	combinedLine: "CombinedDPS",
	...over,
});
const statOf = (user: DpsLines, guide: DpsLines = lines()) =>
	usableDpsStat(user, skippedDpsStats(user, guide), guide);
const only = (dot: number) => ({
	shown: [],
	sidebar: { FullDPS: 0, CombinedDPS: dot, TotalDPS: 0, AverageDamage: 0 },
});

describe("[R-17x] which stat counts poison, bleed and ignite", () => {
	test("[R-17x] Combined DPS where the sidebar shows one of them, with or without hits", () => {
		expect(statOf(lines())).toBe("TotalDPS");
		for (const ailments of [{ poison: 2 }, { bleed: 2 }, { ignite: 2 }])
			expect(statOf(lines({ ailments }))).toBe("CombinedDPS");
		expect(statOf(lines({ ...only(9), ailments: { poison: 9 } }))).toBe(
			"CombinedDPS",
		);
		expect(statOf(lines(only(0)))).toBe("none");
	});

	test("[R-17x] also when only the guide has it", () => {
		expect(statOf(lines(), lines({ ailments: { poison: 2 } }))).toBe(
			"CombinedDPS",
		);
	});

	test("[R-17x] the guide's gives no DPS to a player whose sidebar shows none", () => {
		const guide = lines({ ailments: { poison: 2 } });
		// Profane Ritual: Combined DPS is damage over time of another kind.
		expect(statOf(lines(only(318)), guide)).toBe("none");
	});

	test("[R-17x] not in average mode, on either side: Combined DPS is a hit's damage there", () => {
		const ailments = { ignite: 2 };
		expect(statOf(lines({ shown: [], average: true, ailments }))).toBe(
			"AverageDamage",
		);
		expect(statOf(lines({ ailments }), lines({ average: true }))).toBe(
			"TotalDPS",
		);
	});

	test("[R-17x] an infinite Combined DPS is skipped and named", () => {
		const user = lines({ ailments: { poison: 0 }, infinite: ["CombinedDPS"] });
		user.sidebar.CombinedDPS = 0;
		expect(skippedDpsStats(user, lines())).toEqual([
			{ stat: "CombinedDPS", reason: "infinite", user: true },
		]);
		expect(statOf(user)).toBe("TotalDPS");
	});

	test("[R-17x] the weapon sets are compared by it too", () => {
		const set = (n: 1 | 2, ailments: AilmentDps) => ({
			...lines({ ailments }),
			set: n,
		});
		const user = { saved: 1 as const, sets: [set(1, {}), set(2, {})] };
		const guide = {
			saved: 1 as const,
			sets: [set(1, {}), set(2, { bleed: 1 })],
		};
		expect(dpsStatForSets(user, user)).toBe("TotalDPS");
		expect(dpsStatForSets(user, guide)).toBe("CombinedDPS");
	});

	test("[R-17x] [R-17u] an ailment of the player's other weapon set counts too, whichever set the code is saved on", () => {
		const set = (n: 1 | 2, hits: number, poison: number) => ({
			...lines({
				ailments: poison > 0 ? { poison } : {},
				sidebar: {
					FullDPS: 0,
					CombinedDPS: hits + poison,
					TotalDPS: hits,
					AverageDamage: 1,
				},
			}),
			set: n,
		});
		const sets = [set(1, 9186, 0), set(2, 8870, 4405)];
		const guide = { saved: 1 as const, sets: [set(1, 9370, 0)] };
		for (const saved of [1, 2] as const) {
			const user = { saved, sets };
			const stat = dpsStatForSets(user, guide);
			expect(stat).toBe("CombinedDPS");
			expect(pickDpsWeaponSet(user, stat)).toBe(2);
			// The mirror: the guide's other set, with a player who has none.
			const other = { saved, sets };
			expect(dpsStatForSets(guide, other)).toBe("CombinedDPS");
			expect(pickDpsWeaponSet(other, "CombinedDPS")).toBe(2);
		}
	});
});

const report = (user: AilmentDps, guide?: AilmentDps, over = {}) =>
	({
		dpsComparable: true,
		mainSkill: { guide: { CombinedDPS: 1000 }, user: { CombinedDPS: 1000 } },
		dpsAilments: {
			line: "WithPoisonDPS",
			...(guide ? { guide } : {}),
			user,
		},
		...over,
	}) as unknown as CompareReport;

describe("[R-17x] the report names what its DPS includes", () => {
	test("[R-17x] the ailments, by the name of PoB's line", () => {
		expect(dpsAilmentsNote(report({ poison: 500 }, { poison: 90 }))).toBe(
			'DPS here includes poison (Path of Building\'s "Total DPS inc. Poison").',
		);
		expect(dpsAilmentsNote(report({ poison: 500 }))).not.toContain("Only");
		expect(
			dpsAilmentsNote({ ...report({}), dpsAilments: undefined }),
		).toBeUndefined();
	});

	test("[R-17x] whose it is when one build has none, unless the main skills differ", () => {
		const one = report({}, { poison: 90 });
		expect(dpsAilmentsNote(one)).toContain("Only the guide has poison.");
		expect(dpsAilmentsNote({ ...one, dpsComparable: false })).not.toContain(
			"Only",
		);
		const both = dpsAilmentsNote(report({ ignite: 90 }, { poison: 90 }));
		expect(both).toContain("includes poison and ignite");
		expect(both).toContain(
			"Only the guide has poison. Only your build has ignite.",
		);
	});

	test("[R-17x] an ailment at PoB's limit: changes to it read 0", () => {
		const at = dpsAilmentsNote(report({ poison: 35_791_394 }, { poison: 90 }));
		expect(at).toContain(
			"Path of Building counts at most 35,791,394 DPS of poison, and yours is at that limit: a change to it can read +0.0 %.",
		);
		const cap = 35_791_394;
		const two = dpsAilmentsNote(
			report({ poison: cap, ignite: cap }, { poison: 90 }),
		);
		expect(two).toContain(
			"Path of Building counts at most 35,791,394 DPS each of poison and ignite, and yours are at that limit: a change to them can read +0.0 %.",
		);
		expect(
			dpsAilmentsNote(report({ poison: 90 }, { poison: 35_791_394 })),
		).not.toContain("at most");
	});

	test("[R-17x] not one under 1 % of both builds' DPS", () => {
		expect(dpsAilmentsNote(report({ ignite: 9 }, { ignite: 9 }))).toBe(
			undefined,
		);
		expect(
			dpsAilmentsNote(report({ ignite: 9 }, { poison: 90 })),
		).not.toContain("ignite");
	});

	test("[R-17x] the field: only with Combined DPS, and the line both builds share", () => {
		const poison = lines({
			ailments: { poison: 2 },
			combinedLine: "WithPoisonDPS",
		});
		const ignite = lines({
			ailments: { ignite: 1 },
			combinedLine: "WithIgniteDPS",
		});
		expect(dpsAilmentsField("TotalDPS", poison, ignite)).toEqual({});
		expect(dpsAilmentsField("CombinedDPS", lines(), lines())).toEqual({});
		expect(dpsAilmentsField("CombinedDPS", lines(), poison)).toEqual({
			dpsAilments: { line: "WithPoisonDPS", guide: { poison: 2 }, user: {} },
		});
		expect(
			dpsAilmentsField("CombinedDPS", poison, ignite).dpsAilments?.line,
		).toBe("CombinedDPS");
		expect(dpsAilmentsField("CombinedDPS", poison, undefined)).toEqual({
			dpsAilments: { line: "WithPoisonDPS", user: { poison: 2 } },
		});
	});
});
