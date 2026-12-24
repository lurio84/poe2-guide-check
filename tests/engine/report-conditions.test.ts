import { afterAll, describe, expect, test } from "vitest";
import { render } from "./_cards.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11-condition (spec/R-11.md) on the four real pairs: every condition the Realistic profile took from one
// build names its source (probed 2026-12-24; each source was checked by adding or removing it in the build).

afterAll(async () => {
	await shutdownReportHost();
});

const SAVED =
	"a PoB config setting, not a build difference: check your PoB config";

describe("R-11-condition on F4-F7", () => {
	test.each([
		[
			"F4",
			{
				"config:buffOnslaught":
					"not a setting to tick. The guide gets this from The Fall of the Axe (Charm 3); no source found in your build",
			},
		],
		[
			"F5",
			{
				"config:conditionEnemyArmourBroken":
					"keep it. Your build gets this from Ferocious Roar; for the guide the tool could not confirm it (Armour Break from a source it does not know)",
			},
		],
		[
			"F6",
			{
				"config:useFrenzyCharges":
					"keep it. Your build gets this from Sniper's Mark; no source found in the guide",
				"config:conditionFullLife":
					"not a setting to tick. The guide gets this from Chaos Inoculation; no source found in your build",
			},
		],
		[
			"F7",
			{
				"config:conditionEnemyShocked":
					"not a setting to tick. The guide gets this from Orb of Storms (shock uptime 100 %); your build does not keep it up (shock uptime 0 %)",
				"config:conditionHaveEnergyShield":
					"keep it. Your build meets it (Energy Shield); the guide does not",
			},
		],
	] as const)(
		"[R-11] %s: the config cards say where the condition comes from",
		async (id, expected) => {
			const { full } = render(await fixtureReport(id, "pinnacle-boss"));
			const got = Object.fromEntries(
				(full.configChecks ?? []).map((e) => [e.key, e.condition?.verdict]),
			);
			expect(got).toEqual(expected);
		},
		600_000,
	);

	test("[R-11] F5, F6: removing the gem that gives the condition says what its number leaves out", async () => {
		for (const [id, name, text] of [
			["F5", "Ferocious Roar", "Armour Break, which it gives you"],
			["F6", "Hand of Chayula", "Frenzy Charges, which it gives you"],
		] as const) {
			const { full, md } = render(await fixtureReport(id, "pinnacle-boss"));
			const row = full.rankedDifferences.find(
				(e) => e.key === `loop:skill-group (remove): ${name}`,
			);
			expect(row?.uncounted, id).toBe(text);
			expect(md, id).toContain(`without ${text}`);
		}
	}, 600_000);

	test("[R-11] F7 without a preset: the saved configs are compared, so the entry stays a setting to check", async () => {
		const { full, md } = render(await fixtureReport("F7", undefined));
		expect(full.configChecks?.length).toBeGreaterThan(0);
		for (const e of full.configChecks ?? [])
			expect(e.condition).toBeUndefined();
		expect(md).toContain(`   - Verdict: ${SAVED}`);
	}, 600_000);
});
