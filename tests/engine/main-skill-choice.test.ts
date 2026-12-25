import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { savedOn } from "./_group-edits.ts";
import { edit, xmlOf } from "./_item-edits.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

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
		await shutdownReportHost();
	});
	const report = (guide: string, user: string, mainSkill?: string) =>
		compareReport(host, guide, user, {
			preset: "pinnacle-boss",
			...(mainSkill !== undefined ? { mainSkill } : {}),
		}) as Promise<CompareReport & Extra>;
	/** The player's code saved on Entangle: two tests read it. */
	let savedOnEntangle: Promise<CompareReport & Extra> | undefined;
	const entangleReport = () => {
		savedOnEntangle ??= report(GUIDE, savedOn(USER, 3));
		return savedOnEntangle;
	};

	test("[R-17w] the report is that of the code saved on the picked skill", async () => {
		const picked = await report(GUIDE, USER, "entangle");
		expect(picked.mainSkill.user.gem).toBe("Entangle");
		expect(picked.mainSkillChoice).toEqual({
			group: 3,
			name: "Entangle",
			saved: { group: 5, name: "Thrashing Vines" },
		});
		expect(picked).not.toHaveProperty("mainSkillNotice");
		expect(besidesChoice(picked)).toEqual(
			besidesChoice(await entangleReport()),
		);
	}, 600_000);

	test("[R-17w] so it is for the second skill of a group", async () => {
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

	test("[R-17w] an unknown name lists the skills", async () => {
		await expect(report(GUIDE, USER, "Fireball")).rejects.toThrow(
			/Fireball.*Thrashing Vines.*Entangle/,
		);
	}, 300_000);

	test("[R-17w] a notice when the guide's main skill is another one", async () => {
		const r = await entangleReport();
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

	test("[R-17w] lists the skills, and says nothing when the saved one is the guide's", async () => {
		const r: CompareReport & Extra = await fixtureReport("F4", "pinnacle-boss");
		expect(r).not.toHaveProperty("mainSkillNotice");
		expect(r).not.toHaveProperty("mainSkillChoice");
		// Eternal Screams, granted by an item, has a hit rate since PoB2 v0.28.1 (#3010): 14,054 DPS, before it 0.
		expect(r.playerSkills?.slice(0, 3)).toEqual([
			{ group: 7, skill: 1, name: "Eternal Screams" },
			{ group: 5, skill: 1, name: "Thrashing Vines", main: true },
			{ group: 3, skill: 1, name: "Entangle" },
		]);
	}, 300_000);

	test("[R-17w] a trap's two skills of one name never share a number", async () => {
		// PoB caches by skill name: the throw (entry 3, no damage of its own) and the explosion (entry 1).
		const trap = `<Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="Freezing Trap" gemId="Metadata/Items/Gems/SkillGemFreezingTrap" variantId="FreezingTrap" skillId="FreezingTrapThrowPlayer" level="10" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1"/></Skill>`;
		const user = xmlOf("F6/user.txt");
		const last = edit(user, "</SkillSet>", `${trap}</SkillSet>`);
		const read = async (xml: string) => {
			const { buildId } = await host.call<{ buildId: number }>("load", { xml });
			const main = await host.call<{ gem: string; CombinedDPS: number }>(
				"mainSkill",
				{ buildId },
			);
			const { sets } = await host.call<{
				sets: { skills: { name: string; skill: number; dps?: number }[] }[];
			}>("weaponSetDps", { buildId });
			const listed = sets[0]?.skills.filter((s) => s.name === "Freezing Trap");
			return { main, listed };
		};
		const group = 13; // after F6's twelve
		const explosion = await read(savedOn(last, group));
		expect(explosion.main.gem).toBe("Freezing Trap");
		expect(explosion.main.CombinedDPS).toBeGreaterThan(0);
		expect(explosion.listed).toEqual([
			expect.objectContaining({ skill: 1, dps: explosion.main.CombinedDPS }),
		]);
		const thrown = await read(
			savedOn(
				edit(last, trap, trap.replace('ActiveSkill="1"', 'ActiveSkill="3"')),
				group,
			),
		);
		expect(thrown.main).toMatchObject({ gem: "Freezing Trap", CombinedDPS: 0 });
		expect(thrown.listed).toHaveLength(1);
		expect(thrown.listed?.[0]).not.toHaveProperty("dps");
	}, 300_000);
});
