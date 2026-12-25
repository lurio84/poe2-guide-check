import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09t (spec/R-09.md): F5's guide breaks Armour with Eroding Sands on Sandblast. Oracle: the guide's XML
// loaded fresh under the profile's own values, with and without the condition.
describe("Eroding Sands on a real guide (R-09t)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});

	test("[R-09t] F5 pinnacle: the guide's profile has Armour Broken on, and its DPS is that of a fresh load", async () => {
		const report = await fixtureReport("F5", "pinnacle-boss");
		const guide = report.realisticConfig?.guide;
		if (!guide || !report.profiles) throw new Error("no realistic profile");
		expect(
			guide.rows.find((r) => r.key === "conditionEnemyArmourBroken"),
		).toMatchObject({
			status: "enabled",
			source: "Armour Break from Eroding Sands",
		});
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: decodeShareCode(readFileSync("tests/fixtures/F5/guide.txt", "utf8")),
			name: "oracle",
		});
		const dps = async (broken: boolean) => {
			await host.call("mutate", {
				buildId,
				kind: "configBatch",
				reset: true,
				values: { ...guide.values, conditionEnemyArmourBroken: broken },
				questNodes: true,
				customMods: [],
				flasksAndCharms: "all",
			});
			const { output } = await host.call<{ output: { CombinedDPS: number } }>(
				"calc",
				{ buildId, keys: ["CombinedDPS"] },
			);
			return output.CombinedDPS;
		};
		const without = await dps(false);
		const withBroken = await dps(true);
		expect(report.dpsStat).toBe("CombinedDPS");
		expect(withBroken).toBeGreaterThan(without * 1.2);
		expect(report.profiles.realistic.guide.CombinedDPS).toBeCloseTo(
			withBroken,
			3,
		);
		// Both builds have it now, so it is no difference between them.
		expect(
			report.rows.find((r) => r.key === "config:conditionEnemyArmourBroken")
				?.zero ?? true,
		).toBe(true);
	}, 300_000);

	// The same build with and without the gem that raises PoB2's flag (Mark for Death II, which breaks no Armour).
	test("[R-09t] two builds with Eroding Sands on Sandblast read the same, whichever is the guide", async () => {
		const flagged = decodeShareCode(
			readFileSync("tests/fixtures/F5/guide.txt", "utf8"),
		);
		const plain = flagged.replace(
			/<Gem [^>]*skillId="SupportMarkForDeathPlayerTwo"[^>]*\/>/,
			"",
		);
		expect(plain).not.toBe(flagged);
		for (const [guide, user] of [
			[flagged, plain],
			[plain, flagged],
		] as const) {
			const report = await compareReport(host, guide, user, {
				preset: "pinnacle-boss",
			});
			const { realisticConfig, profiles } = report;
			if (!realisticConfig || !profiles) throw new Error("no profile");
			for (const side of ["guide", "user"] as const)
				expect(
					realisticConfig[side].values.conditionEnemyArmourBroken,
					side,
				).toBe(true);
			expect(
				report.rows.find((r) => r.key === "config:conditionEnemyArmourBroken")
					?.zero ?? true,
			).toBe(true);
			// Mark for Death II changes no damage by itself.
			expect(profiles.realistic.user.CombinedDPS).toBeCloseTo(
				profiles.realistic.guide.CombinedDPS as number,
				3,
			);
		}
	}, 600_000);
});
