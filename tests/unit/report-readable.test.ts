import { describe, expect, test } from "vitest";

// R-31 rule 1 (spec/R-31.md): not-comparable and zero cases of the plain summary.
// Target tests written before the implementation: `test.fails` until the implementer removes `.fails`.

type Plain = {
	dpsRatio: number | null;
	ehpRatio: number | null;
	profile: string;
	preset: string;
	skill?: string;
	guideSkill?: string;
	userSkill?: string;
	spiritOver?: { guide: boolean; user: boolean };
};
// biome-ignore lint/suspicious/noExplicitAny: module shape checked by the tests
const render = (): Promise<any> => import("../../src/report/render.ts");

function compare(
	over: {
		dpsComparable?: boolean;
		guide?: { CombinedDPS: number; TotalEHP: number };
		user?: { CombinedDPS: number; TotalEHP: number };
		noProfiles?: boolean;
		gems?: { guide: string; user: string };
		spirit?: { guide: number; user: number };
	} = {},
) {
	const pair = {
		guide: over.guide ?? { CombinedDPS: 100, TotalEHP: 1000 },
		user: over.user ?? { CombinedDPS: 250, TotalEHP: 1500 },
	};
	return {
		dpsComparable: over.dpsComparable ?? true,
		...(over.spirit
			? {
					spirit: {
						guide: { unreserved: over.spirit.guide },
						user: { unreserved: over.spirit.user },
					},
				}
			: {}),
		...(over.gems
			? {
					mainSkill: {
						guide: { gem: over.gems.guide },
						user: { gem: over.gems.user },
					},
				}
			: {}),
		basis: { preset: "pinnacle-boss" },
		...(over.noProfiles
			? {}
			: { profiles: { guideConfig: pair, realistic: pair, pobDefault: pair } }),
	};
}

async function summary(c: ReturnType<typeof compare>) {
	const m = await render();
	const s = m.plainSummaryOf(c) as Plain | undefined;
	return { s, text: s ? (m.renderPlainSummary(s) as string) : "" };
}

describe("R-31 plain summary helpers", () => {
	test("[R-31] both comparable: JSON ratios at 4 decimals, text at one decimal", async () => {
		const { s, text } = await summary(
			compare({ user: { CombinedDPS: 250, TotalEHP: 1269.09 } }),
		);
		expect(s).toEqual({
			dpsRatio: 2.5,
			ehpRatio: 1.2691,
			profile: "realistic",
			preset: "pinnacle-boss",
		});
		expect(text).toBe(
			"In short: your build has 2.5× the guide's DPS and 1.3× its EHP (effective HP), realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] dpsComparable false: dpsRatio null, text says DPS is not comparable", async () => {
		const { s, text } = await summary(compare({ dpsComparable: false }));
		expect(s?.dpsRatio).toBeNull();
		expect(s?.ehpRatio).toBe(1.5);
		expect(text).toBe(
			"In short: DPS is not comparable; your build has 1.5× the guide's EHP (effective HP), realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] guide EHP 0: ehpRatio null, text says EHP is not comparable", async () => {
		const { s, text } = await summary(
			compare({ guide: { CombinedDPS: 100, TotalEHP: 0 } }),
		);
		expect(s?.ehpRatio).toBeNull();
		expect(s?.dpsRatio).toBe(2.5);
		expect(text).toBe(
			"In short: your build has 2.5× the guide's DPS; EHP is not comparable, realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] guide DPS 0 and not comparable: both null", async () => {
		const { s, text } = await summary(
			compare({ dpsComparable: false, guide: { CombinedDPS: 0, TotalEHP: 0 } }),
		);
		expect(s?.dpsRatio).toBeNull();
		expect(s?.ehpRatio).toBeNull();
		expect(text).toBe(
			"In short: DPS and EHP are not comparable, realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] guide DPS 0 while comparable: dpsRatio null, no division by zero", async () => {
		const { s } = await summary(
			compare({ guide: { CombinedDPS: 0, TotalEHP: 1000 } }),
		);
		expect(s?.dpsRatio).toBeNull();
		expect(Number.isFinite(s?.ehpRatio ?? Number.NaN)).toBe(true);
	});

	test("[R-31] same main skill gem: named once, JSON skill", async () => {
		const { s, text } = await summary(
			compare({ gems: { guide: "Frostbolt", user: "Frostbolt" } }),
		);
		expect(s?.skill).toBe("Frostbolt");
		expect(text).toBe(
			"In short: your build has 2.5× the guide's Frostbolt DPS and 1.5× its EHP (effective HP), realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] different main skill gems: both named, JSON guideSkill and userSkill", async () => {
		const { s, text } = await summary(
			compare({ gems: { guide: "Cold Snap", user: "Frostbolt" } }),
		);
		expect(s?.skill).toBeUndefined();
		expect(s?.guideSkill).toBe("Cold Snap");
		expect(s?.userSkill).toBe("Frostbolt");
		expect(text).toBe(
			"In short: your Frostbolt DPS is 2.5× the guide's Cold Snap DPS, and your EHP (effective HP) is 1.5× the guide's, realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] DPS not comparable: no skill named", async () => {
		const { s } = await summary(
			compare({
				dpsComparable: false,
				gems: { guide: "Frostbolt", user: "Frostbolt" },
			}),
		);
		expect(s?.skill).toBeUndefined();
	});

	test("[R-31] Spirit over budget: suffix and spiritOver, user and guide variants", async () => {
		const base =
			"In short: your build has 2.5× the guide's DPS and 1.5× its EHP (effective HP), realistic profile, preset pinnacle-boss.";
		const u = await summary(compare({ spirit: { guide: 10, user: -80 } }));
		expect(u.s?.spiritOver).toEqual({ guide: false, user: true });
		expect(u.text).toBe(
			`${base} Your Spirit is over budget, so only your DPS and EHP may be higher than in game (the guide's are not affected).`,
		);
		const g = await summary(compare({ spirit: { guide: -5, user: 0 } }));
		expect(g.s?.spiritOver).toEqual({ guide: true, user: false });
		expect(g.text).toBe(
			`${base} The guide's Spirit is over budget, so only the guide's DPS and EHP may be higher than in game (yours are not affected).`,
		);
		const ok = await summary(compare({ spirit: { guide: 0, user: 3 } }));
		expect(ok.s?.spiritOver).toEqual({ guide: false, user: false });
		expect(ok.text).toBe(base);
	});

	test("[R-31] ratio below 1: integer percent of the guide's, JSON keeps the ratio", async () => {
		const { s, text } = await summary(
			compare({
				user: { CombinedDPS: 7, TotalEHP: 700 },
				gems: { guide: "Falling Thunder", user: "Falling Thunder" },
			}),
		);
		expect(s?.dpsRatio).toBe(0.07);
		expect(s?.ehpRatio).toBe(0.7);
		expect(text).toBe(
			"In short: your build has 7 % of the guide's Falling Thunder DPS and 70 % of its EHP (effective HP), realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] ratio below 0.005 reads under 1 %, boundary 0.005 reads 1 %", async () => {
		const low = await summary(
			compare({ user: { CombinedDPS: 0.49, TotalEHP: 1500 } }),
		);
		expect(low.s?.dpsRatio).toBe(0.0049);
		expect(low.text).toContain(
			"your build has under 1 % of the guide's DPS and",
		);
		const edge = await summary(
			compare({ user: { CombinedDPS: 0.5, TotalEHP: 1500 } }),
		);
		expect(edge.s?.dpsRatio).toBe(0.005);
		expect(edge.text).toContain("your build has 1 % of the guide's DPS and");
	});

	test("[R-31] mixed: DPS at or above 1 in x, EHP below 1 in percent", async () => {
		const { text } = await summary(
			compare({
				user: { CombinedDPS: 400, TotalEHP: 700 },
				gems: { guide: "Frostbolt", user: "Frostbolt" },
			}),
		);
		expect(text).toBe(
			"In short: your build has 4.0× the guide's Frostbolt DPS and 70 % of its EHP (effective HP), realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] different gems and EHP only follow the same percent rule", async () => {
		const d = await summary(
			compare({
				user: { CombinedDPS: 30, TotalEHP: 700 },
				gems: { guide: "Cold Snap", user: "Frostbolt" },
			}),
		);
		expect(d.text).toBe(
			"In short: your Frostbolt DPS is 30 % of the guide's Cold Snap DPS, and your EHP (effective HP) is 70 % of the guide's, realistic profile, preset pinnacle-boss.",
		);
		const e = await summary(
			compare({
				dpsComparable: false,
				user: { CombinedDPS: 30, TotalEHP: 700 },
			}),
		);
		expect(e.text).toBe(
			"In short: DPS is not comparable; your build has 70 % of the guide's EHP (effective HP), realistic profile, preset pinnacle-boss.",
		);
	});

	test("[R-31] Spirit over budget on both sides: one sentence", async () => {
		const { text } = await summary(
			compare({ spirit: { guide: -5, user: -80 } }),
		);
		expect(text).toBe(
			"In short: your build has 2.5× the guide's DPS and 1.5× its EHP (effective HP), realistic profile, preset pinnacle-boss. Spirit is over budget in both your build and the guide's, so the DPS and EHP shown for both may be higher than in game.",
		);
	});

	test("[R-31] no profiles: no summary", async () => {
		const m = await render();
		expect(m.plainSummaryOf(compare({ noProfiles: true }))).toBeUndefined();
	});
});
