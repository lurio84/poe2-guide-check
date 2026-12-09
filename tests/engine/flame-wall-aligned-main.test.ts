import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09f (spec/R-09.md "R-09f"). Target test written by Claude: `test.fails` until the fix lands.
// Probe 2026-12-09 (agy): the F1 user used as a guide saved on Flame Wall (group 9) is aligned to
// Frostbolt (group 11, R-17l); before the fix the guide's flameWallAddedDamage row was absent and
// its realistic CombinedDPS was 2393.28 instead of 2570.96 (pinnacle-boss).

describe("R-09f aligned main skill in the guide's realistic config", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test.fails("[R-09f] a guide saved on Flame Wall gets the Flame Wall row from its aligned Projectile main skill", async () => {
		const user = decodeShareCode(
			readFileSync("tests/fixtures/F1/user.txt", "utf8"),
		);
		const savedOnFlameWall = user.replace(
			'mainSocketGroup="11"',
			'mainSocketGroup="9"',
		);
		expect(savedOnFlameWall).not.toBe(user);

		const r = await compareReport(host, savedOnFlameWall, user, {
			preset: "pinnacle-boss",
		});
		const ref = await compareReport(host, user, user, {
			preset: "pinnacle-boss",
		});

		// R-17l switched the guide's main skill away from the saved Flame Wall group.
		expect(r.mainSkill.guide.switchedFrom?.group).toBe(9);
		expect(r.mainSkill.guide.gem).toBe(r.mainSkill.user.gem);

		const row = r.realisticConfig?.guide.rows.find(
			(x) => x.key === "flameWallAddedDamage",
		);
		expect(row?.status).toBe("enabled");
		expect(row?.source).toContain(r.mainSkill.user.gem);
		expect(r.realisticConfig?.guide.values.flameWallAddedDamage).toBe(true);

		// Same build on both sides: no spurious Flame Wall config row, and the guide's
		// realistic DPS equals the one of the guide saved on its Projectile main skill.
		expect(
			r.rows.find((x) => x.key === "config:flameWallAddedDamage"),
		).toBeUndefined();
		const refDps = ref.profiles?.realistic.guide.CombinedDPS ?? Number.NaN;
		expect(r.profiles?.realistic.guide.CombinedDPS).toBeCloseTo(refDps, 2);
	}, 600_000);
});
