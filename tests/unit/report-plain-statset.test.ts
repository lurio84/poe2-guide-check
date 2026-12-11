import { describe, expect, test } from "vitest";

// R-31 rule 8 (spec/R-31.md): no DPS ratio in the plain summary when the main skills use different
// stat sets (statSetReview.topWarning). Target tests written before the implementation: `test.fails`
// until the implementer removes `.fails` and adds the [R-31] prefix back (R-31 already passes, and
// features-status-consistency refuses a .fails test under a passing ID).

// biome-ignore lint/suspicious/noExplicitAny: module shape checked by the tests
const render = (): Promise<any> => import("../../src/report/render.ts");

function compare(
	over: { topWarning?: boolean; noReview?: boolean; guideEhp?: number } = {},
) {
	const pair = {
		guide: { CombinedDPS: 1000, TotalEHP: over.guideEhp ?? 1000 },
		user: { CombinedDPS: 170, TotalEHP: 690 },
	};
	return {
		dpsComparable: true,
		mainSkill: {
			guide: { gem: "Falling Thunder" },
			user: { gem: "Falling Thunder" },
		},
		...(over.noReview
			? {}
			: {
					statSetReview: {
						key: "statSet:Falling Thunder",
						status: "review",
						gem: "Falling Thunder",
						guide: { saved: 2, effective: 2, label: "Projectile" },
						user: { saved: null, effective: 1, label: "Melee" },
						dpsStat: "TotalDPS",
						dps: 13230,
						dpsPercent: 1323,
						topWarning: over.topWarning ?? true,
					},
				}),
		basis: { preset: "mapping" },
		profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
	};
}

async function summary(c: ReturnType<typeof compare>) {
	const m = await render();
	const s = m.plainSummaryOf(c);
	return {
		s,
		text: s ? (m.renderPlainSummary(s, c.statSetReview) as string) : "",
	};
}

describe("R-31 rule 8: different stat sets withhold the DPS ratio", () => {
	test("[R-31] topWarning: dpsRatio null, dpsWithheld stat-set, no skill fields, EHP kept", async () => {
		const { s, text } = await summary(compare());
		expect(s).toEqual({
			dpsRatio: null,
			dpsWithheld: "stat-set",
			ehpRatio: 0.69,
			profile: "realistic",
			preset: "mapping",
		});
		expect(text).toBe(
			`In short: DPS is not compared because the guide and your build use different stat sets of Falling Thunder (guide "Projectile", yours "Melee"); your build has 69 % of the guide's EHP (effective HP), realistic profile, preset mapping.`,
		);
	});

	test("[R-31] topWarning and guide EHP 0: both withheld, one sentence", async () => {
		const { s, text } = await summary(compare({ guideEhp: 0 }));
		expect(s?.dpsRatio).toBeNull();
		expect(s?.ehpRatio).toBeNull();
		expect(s?.dpsWithheld).toBe("stat-set");
		expect(text).toBe(
			`In short: DPS is not compared because the guide and your build use different stat sets of Falling Thunder (guide "Projectile", yours "Melee"); EHP is not comparable, realistic profile, preset mapping.`,
		);
	});

	test("[R-31] review row without topWarning keeps the ratio and no dpsWithheld", async () => {
		const { s } = await summary(compare({ topWarning: false }));
		expect(s?.dpsRatio).toBe(0.17);
		expect(s?.dpsWithheld).toBeUndefined();
		expect(s?.skill).toBe("Falling Thunder");
	});

	test("[R-31] no stat-set review: ratio as before", async () => {
		const { s, text } = await summary(compare({ noReview: true }));
		expect(s?.dpsRatio).toBe(0.17);
		expect(s?.dpsWithheld).toBeUndefined();
		expect(text).toBe(
			"In short: your build has 17 % of the guide's Falling Thunder DPS and 69 % of its EHP (effective HP), realistic profile, preset mapping.",
		);
	});
});
