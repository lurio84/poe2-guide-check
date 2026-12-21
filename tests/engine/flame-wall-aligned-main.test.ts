import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09f (spec/R-09.md "R-09f"). Target test written by Claude: `test.fails` until the fix lands.
// Migrated off F1 to a synthetic edit of F7/guide (Spark, a Projectile main skill, with an injected
// Flame Wall group at group 10): saved on Flame Wall (group 10), aligned to Spark (group 8, R-17l).

describe("R-09f aligned main skill in the guide's realistic config", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-09f] a guide saved on Flame Wall gets the Flame Wall row from its aligned Projectile main skill", async () => {
		const base = decodeShareCode(
			readFileSync("tests/fixtures/F7/guide.txt", "utf8"),
		);
		const skillCount = (base.match(/<Skill\b/g) ?? []).length;
		const flameWallBlock =
			'\t\t\t<Skill enabled="true" includeInFullDPS="false" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" slot="">\n' +
			'\t\t\t\t<Gem enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SkillGemFlameWall" level="20" nameSpec="Flame Wall" quality="20" skillId="FlameWallPlayer"/>\n' +
			"\t\t\t</Skill>\n";
		const user = base.replace(
			"</SkillSet>",
			`${flameWallBlock}\t\t</SkillSet>`,
		);
		expect(user).not.toBe(base);
		const flameWallGroup = skillCount + 1;
		const savedOnFlameWall = user.replace(
			/mainSocketGroup="\d+"/,
			`mainSocketGroup="${flameWallGroup}"`,
		);
		expect(savedOnFlameWall).not.toBe(user);

		const r = await compareReport(host, savedOnFlameWall, user, {
			preset: "pinnacle-boss",
		});
		const ref = await compareReport(host, user, user, {
			preset: "pinnacle-boss",
		});

		// R-17l switched the guide's main skill away from the saved Flame Wall group.
		expect(r.mainSkill.guide.switchedFrom?.group).toBe(flameWallGroup);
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
