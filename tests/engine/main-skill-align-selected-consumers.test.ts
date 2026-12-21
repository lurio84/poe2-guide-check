import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import {
	compareReport,
	withGuideMainAligned,
} from "../../src/compare/report.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";
import { decodeShareCode } from "../../src/decode.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17m (spec/R-17.md, R-17l section): every consumer of the aligned guide skill resolves the selected
// skill (Bone Cage, the second skill of a Cast on Critical group), and the switch restores exactly.
// Builds are in-test XML edits of the F4 guide (as in main-skill-align-selected.test.ts; premises probed
// there 2026-12-21: group 4 = [Cast on Critical; Bone Cage], saved main group 5 Thrashing Vines).

const F4_GUIDE = decodeShareCode(
	readFileSync("tests/fixtures/F4/guide.txt", "utf8"),
);

/** Sets the 4th `<Skill>` tag's selected skill from 2 to 1, asserting the replace matched. */
function selectFirstInGroup4(xml: string): string {
	let n = 0;
	let hit = 0;
	const out = xml.replace(/<Skill [^>]*>/g, (tag) => {
		n++;
		if (
			n !== 4 ||
			!tag.includes('mainActiveSkill="2" mainActiveSkillCalcs="2"')
		)
			return tag;
		hit++;
		return tag.replace(
			'mainActiveSkill="2" mainActiveSkillCalcs="2"',
			'mainActiveSkill="1" mainActiveSkillCalcs="1"',
		);
	});
	expect(hit).toBe(1);
	return out;
}

/** F4 guide with Cast on Critical selected in group 4 (saved main still Thrashing Vines, group 5). */
const guideCastOnCrit = () => selectFirstInGroup4(F4_GUIDE);

/** F4 guide saved on group 4 = [Cast on Critical; Bone Cage], selected skill 2. */
function userBoneCage(): string {
	expect(F4_GUIDE).toContain('mainSocketGroup="5"');
	return F4_GUIDE.replace('mainSocketGroup="5"', 'mainSocketGroup="4"');
}

/** The same build with group 4's selected skill set to 1 (Cast on Critical). */
const savedOnCastOnCrit = () => selectFirstInGroup4(userBoneCage());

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
	test("[R-17m] meta guide: the realistic-config evaluator resolves Bone Cage in group 4", async () => {
		const h = host();
		const { buildId } = await h.call<{ buildId: number }>("load", {
			xml: guideCastOnCrit(),
			name: "guide",
		});
		const { signals } = await h.call<{ signals: ConfigSignals }>(
			"configSignals",
			{ buildId, values: PRESETS["pinnacle-boss"] },
		);
		expect(signals.mainSkill.name).toBe("Thrashing Vines");
		expect(
			signals.skills.some((s) => s.group === 4 && s.name === "Bone Cage"),
		).toBe(true);

		const c = await compareReport(h, guideCastOnCrit(), userBoneCage(), {
			preset: "pinnacle-boss",
		});
		expect(c.mainSkill.guide.group).toBe(4);
		expect(c.mainSkill.guide.gem).toBe("Bone Cage");
		// R-09j `alignedMain` is { group 4, Bone Cage }, which skills[] holds (checked above), so the
		// evaluator resolves it: no "aligned main skill ... not found" review row.
		const rows = c.realisticConfig?.guide.rows ?? [];
		expect(rows.some((r) => r.source.includes("not found"))).toBe(false);
	}, 600_000);

	test("[R-17m] a guide saved on Cast on Critical gets every aligned figure of the build saved on Bone Cage", async () => {
		const h = host();
		const r = await compareReport(h, savedOnCastOnCrit(), userBoneCage(), {
			preset: "pinnacle-boss",
		});
		const ref = await compareReport(h, userBoneCage(), userBoneCage(), {
			preset: "pinnacle-boss",
		});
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
			xml: userBoneCage(),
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
		expect(before.main.gem).toBe("Bone Cage");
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

	test("[R-17m] config signals number each skill within its group: Bone Cage is skill 2 of group 4", async () => {
		const h = host();
		const { buildId } = await h.call<{ buildId: number }>("load", {
			xml: F4_GUIDE,
			name: "guide",
		});
		const { signals } = await h.call<{ signals: ConfigSignals }>(
			"configSignals",
			{ buildId, values: PRESETS["pinnacle-boss"] },
		);
		const g4 = signals.skills
			.filter((s) => s.group === 4)
			.map((s) => [s.name, s.skill]);
		expect(g4).toEqual([
			["Cast on Critical", 1],
			["Bone Cage", 2],
		]);
	}, 600_000);

	test("[R-17m] off weapon set: a guide group bound to the other set aligns (F4 guide, set-2 group 2)", async () => {
		// Probe 2026-12-21: F4 guide is saved in set 1 on group 5; group 2 (Sigil of Power) is set 2 only.
		const guide = F4_GUIDE;
		expect(guide).toContain('mainSocketGroup="5"');
		const user = guide.replace('mainSocketGroup="5"', 'mainSocketGroup="2"');
		const c = await compareReport(host(), guide, user, {
			preset: "pinnacle-boss",
		});
		expect(c.mainSkill.user.gem).toBe("Sigil of Power");
		expect(c.mainSkill.guide.gem).toBe("Sigil of Power");
		expect(c.mainSkill.guide.group).toBe(2);
		expect(c.mainSkill.guide.switchedFrom).toEqual({
			group: 5,
			gem: "Thrashing Vines",
		});
	}, 600_000);

	test("[R-17m] an unlisted guide group (empty skill list) is switched and its skill selected by name after the switch", async () => {
		const h = host();
		const { buildId } = await h.call<{ buildId: number }>("load", {
			xml: guideCastOnCrit(),
			name: "guide",
		});
		const facts = await h.call<BuildFacts>("facts", { buildId });
		// As PoB leaves a group outside the calculated weapon set: no skill list (group 4, index 3).
		const groups = facts.skills.groups.map((g, i) =>
			i === 3 ? { ...g, skillNames: [], selectedSkill: 0 } : g,
		);
		const saved = await h.call<Main>("mainSkill", { buildId });
		let seen: { main: Main; skill?: number } | undefined;
		await withGuideMainAligned(
			h,
			buildId,
			{ ...facts, skills: { groups } },
			"Bone Cage",
			async (main, skill) => {
				seen = { main, skill };
			},
		);
		expect(seen?.main.gem).toBe("Bone Cage");
		expect(seen?.main.group).toBe(4);
		expect(seen?.skill).toBe(2);
		expect(seen?.main.CombinedDPS).toBeGreaterThan(0);
		expect(await h.call<Main>("mainSkill", { buildId })).toEqual(saved);
		const after = await h.call<BuildFacts>("facts", { buildId });
		expect(after.skills.groups.map((g) => g.selectedSkill)).toEqual(
			facts.skills.groups.map((g) => g.selectedSkill),
		);
	}, 600_000);
});
