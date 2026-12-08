import { describe, expect, test } from "vitest";

// R-11-quest (spec/R-11.md). Target test written by Claude: `test.fails` until the integrator removes it.
// biome-ignore lint/suspicious/noExplicitAny: module shape checked by the tests
const render = (): Promise<any> => import("../../src/report/render.ts");

const e = (
	key: string,
	dpsPercent: number,
	ehpPercent: number,
	quest?: "guide-sets" | "guide-unset",
) => ({
	source: "compare" as const,
	key,
	name: key,
	category: "config",
	dpsPercent,
	ehpPercent,
	flags: [] as string[],
	...(quest ? { quest } : {}),
});

describe("R-11-quest verdicts", () => {
	test("[R-11] quest the guide never set: quest-unset, in no list", async () => {
		const { verdictOf, selectHeadlines } = await render();
		const q = e(
			"config:questInterlude 2QimahSeven Pillars",
			-5.5,
			0,
			"guide-unset",
		);
		expect(verdictOf(q)).toBe("quest-unset");
		const { top, keepYours, configChecks } = selectHeadlines([q]);
		expect([...top, ...keepYours, ...configChecks]).toEqual([]);
	});

	test("[R-11] quest the guide sets: dominant metric, never check-config", async () => {
		const { verdictOf } = await render();
		expect(verdictOf(e("config:questA", 4, 0, "guide-sets"))).toBe("adopt");
		expect(verdictOf(e("config:questB", -4, 1, "guide-sets"))).toBe(
			"keep-yours",
		);
		expect(verdictOf(e("config:questC", 3, -3, "guide-sets"))).toBe("unclear");
	});

	test("[R-11] non-quest config rows are unchanged", async () => {
		const { verdictOf } = await render();
		expect(verdictOf(e("config:conditionEnemyBlinded", 0, -12.1))).toBe(
			"check-config",
		);
	});
});
