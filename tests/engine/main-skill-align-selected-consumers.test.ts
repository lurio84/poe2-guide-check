import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17m (spec/R-17.md, R-17l section): every consumer of the aligned guide skill resolves the selected
// skill (Ball Lightning, the second skill of a Cast on Critical group), and the switch restores exactly.
// Builds are in-test XML edits of F3 (as in main-skill-align-selected.test.ts).

const raw = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F3/${side}.txt`, "utf8"));

/** F3 user saved on group 4 = [Cast on Critical; Ball Lightning], selected skill 2. */
function userBallLightning(): string {
	return raw("user").replace('mainSocketGroup="12"', 'mainSocketGroup="4"');
}

/** The same build with group 4's selected skill set to 1 (Cast on Critical). */
function savedOnCastOnCrit(): string {
	let n = 0;
	return userBallLightning().replace(/<Skill [^>]*>/g, (tag) => {
		n++;
		if (n !== 4) return tag;
		return tag.replace(
			'mainActiveSkill="2" mainActiveSkillCalcs="2"',
			'mainActiveSkill="1" mainActiveSkillCalcs="1"',
		);
	});
}

type Main = {
	gem: string;
	group: number;
	CombinedDPS: number;
	FullDPS: number;
};
type Group = { selectedSkill?: number; set1: boolean; set2: boolean };

let engine: EngineHost | undefined;
const host = () => {
	engine ??= new EngineHost();
	return engine;
};
afterAll(async () => {
	await engine?.shutdown();
});

describe("R-17m: consumers of the aligned selected skill", () => {
	test("[R-17m] meta guide: the realistic-config evaluator resolves Ball Lightning in group 7", async () => {
		const h = host();
		const { buildId } = await h.call<{ buildId: number }>("load", {
			xml: raw("guide"),
			name: "guide",
		});
		const { signals } = await h.call<{ signals: ConfigSignals }>(
			"configSignals",
			{ buildId, values: PRESETS["pinnacle-boss"] },
		);
		expect(signals.mainSkill.name).toBe("Mana Remnants");
		expect(
			signals.skills.some((s) => s.group === 7 && s.name === "Ball Lightning"),
		).toBe(true);

		const c = await compareReport(h, raw("guide"), userBallLightning(), {
			preset: "pinnacle-boss",
		});
		expect(c.mainSkill.guide.group).toBe(7);
		expect(c.mainSkill.guide.gem).toBe("Ball Lightning");
		// R-09j `alignedMain` is { group 7, Ball Lightning }, which skills[] holds (checked above), so the
		// evaluator resolves it: no "aligned main skill ... not found" review row.
		const rows = c.realisticConfig?.guide.rows ?? [];
		expect(rows.some((r) => r.source.includes("not found"))).toBe(false);
	}, 600_000);

	test("[R-17m] a guide saved on Cast on Critical gets every aligned figure of the build saved on Ball Lightning", async () => {
		const h = host();
		const r = await compareReport(h, savedOnCastOnCrit(), userBallLightning(), {
			preset: "pinnacle-boss",
		});
		const ref = await compareReport(
			h,
			userBallLightning(),
			userBallLightning(),
			{
				preset: "pinnacle-boss",
			},
		);
		expect(r.mainSkill.guide.switchedFrom).toEqual({
			group: 4,
			gem: "Cast on Critical",
		});
		const { switchedFrom: _, ...aligned } = r.mainSkill.guide;
		// Main skill read (R-09k stage, R-09l stat set read it), EHP weapon set (R-17k), realistic
		// config (R-09f/j) and profiles all follow the selected skill.
		expect(aligned).toEqual(ref.mainSkill.guide);
		expect(r.basis.ehpWeaponSet).toEqual(ref.basis.ehpWeaponSet);
		expect(r.realisticConfig?.guide.values).toEqual(
			ref.realisticConfig?.guide.values,
		);
		expect(r.profiles).toEqual(ref.profiles);
		expect(r.dpsComparable).toBe(true);
	}, 600_000);

	test("[R-17m] restore after a switch that changed the selected skill gives back the saved skill and DPS exactly", async () => {
		const h = host();
		const { buildId } = await h.call<{ buildId: number }>("load", {
			xml: userBallLightning(),
			name: "user",
		});
		const state = async () => ({
			main: await h.call<Main>("mainSkill", { buildId }),
			groups: (
				await h.call<{ skills: { groups: Group[] } }>("facts", { buildId })
			).skills.groups.map((g) => ({
				selectedSkill: g.selectedSkill,
				set1: g.set1,
				set2: g.set2,
			})),
		});
		const before = await state();
		expect(before.main.gem).toBe("Ball Lightning");
		expect(before.main.CombinedDPS).toBeGreaterThan(0);

		const { token } = await h.call<{ token: number }>("mutate", {
			buildId,
			kind: "mainSocketGroup",
			group: 4,
			skill: 1,
		});
		const during = await h.call<Main>("mainSkill", { buildId });
		expect(during.group).toBe(4);
		expect(during.gem).toBe("Cast on Critical");
		await h.call("restore", { buildId, token });
		expect(await state()).toEqual(before);
	}, 600_000);
});
