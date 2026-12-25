import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { savedOn } from "./_group-edits.ts";
import { edit, xmlOf } from "./_item-edits.ts";

// R-17w (spec/R-17.md). F4's user: Entangle is group 3, Thrashing Vines (saved) group 5; in the guide 7 and 5.

const GUIDE = xmlOf("F4/guide.txt");
const USER = xmlOf("F4/user.txt");

type Extra = {
	playerSkills?: { group: number; skill: number; name: string; main?: true }[];
	mainSkillChoice?: unknown;
	mainSkillNotice?: unknown;
};
/** The report without what says that a skill was picked. */
function besidesChoice(r: CompareReport & Extra) {
	const { mainSkillChoice: _c, mainSkillNotice: _n, ...rest } = r;
	return rest;
}

describe("[R-17w] the player says which skill is the main one", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const report = (guide: string, user: string, mainSkill?: string) =>
		compareReport(host, guide, user, {
			preset: "pinnacle-boss",
			...(mainSkill !== undefined ? { mainSkill } : {}),
		}) as Promise<CompareReport & Extra>;

	test.fails("[R-17w] the report is that of the code saved on the picked skill", async () => {
		const picked = await report(GUIDE, USER, "entangle");
		expect(picked.mainSkill.user.gem).toBe("Entangle");
		expect(picked.mainSkillChoice).toEqual({
			group: 3,
			name: "Entangle",
			saved: { group: 5, name: "Thrashing Vines" },
		});
		expect(picked).not.toHaveProperty("mainSkillNotice");
		expect(besidesChoice(picked)).toEqual(
			besidesChoice(await report(GUIDE, savedOn(USER, 3))),
		);
	}, 600_000);

	test.fails("[R-17w] so it is for the second skill of a group", async () => {
		// F6's user: group 3 grants Hollow Form and Whirling Assault.
		const [guide, user] = [xmlOf("F6/guide.txt"), xmlOf("F6/user.txt")];
		const tag = /<Skill [^>]*source="Tree:1739"[^>]*>/.exec(user)?.[0] ?? "";
		const byHand = edit(
			savedOn(user, 3),
			tag,
			edit(tag, 'mainActiveSkill="1"', 'mainActiveSkill="2"'),
		);
		const picked = await report(guide, user, "Whirling");
		expect(picked.mainSkill.user.gem).toBe("Whirling Assault");
		expect(besidesChoice(picked)).toEqual(
			besidesChoice(await report(guide, byHand)),
		);
	}, 600_000);

	test.fails("[R-17w] an unknown name lists the skills", async () => {
		await expect(report(GUIDE, USER, "Fireball")).rejects.toThrow(
			/Fireball.*Thrashing Vines.*Entangle/,
		);
	}, 300_000);

	test.fails("[R-17w] a notice when the guide's main skill is another one", async () => {
		const r = await report(GUIDE, savedOn(USER, 3));
		expect(r.mainSkill.user.gem).toBe("Entangle");
		expect(r.mainSkillNotice).toEqual({
			saved: "Entangle",
			guide: "Thrashing Vines",
		});
		// Both codes saved on Entangle: the guide still does more with Thrashing Vines.
		const both = await report(savedOn(GUIDE, 7), savedOn(USER, 3));
		expect(both.mainSkillNotice).toEqual({
			saved: "Entangle",
			guide: "Thrashing Vines",
			guideSaved: "Entangle",
		});
	}, 600_000);

	test.fails("[R-17w] lists the skills, and says nothing when the saved one is the guide's", async () => {
		const r = await report(GUIDE, USER);
		expect(r).not.toHaveProperty("mainSkillNotice");
		expect(r).not.toHaveProperty("mainSkillChoice");
		expect(r.playerSkills?.slice(0, 2)).toEqual([
			{ group: 5, skill: 1, name: "Thrashing Vines", main: true },
			{ group: 3, skill: 1, name: "Entangle" },
		]);
	}, 300_000);
});
