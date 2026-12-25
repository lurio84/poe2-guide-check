import { describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { savedOn } from "./_group-edits.ts";
import { edit, xmlOf } from "./_item-edits.ts";

// R-17w rule 2: PoB writes a spectre's or a companion's name on the gem's shared data (CalcDefence.lua:205-216), so the
// last one written names them all, also in the next build. Synthetic: groups added after the twelve of F6's user.

const GUIDE = xmlOf("F6/guide.txt");
const USER = xmlOf("F6/user.txt");
const HARVESTER = "Metadata/Monsters/PlagueBringer/PlagueBringer";
const WASP = "Metadata/Monsters/PlagueBringer/TwilightOrderPlagueBringer";
const ANTLION = "Metadata/Monsters/ArmadilloDemon/ArmadilloDemon";
const SILVERFIST = "Metadata/Monsters/Quadrilla/QuadrillaBossMinion1";

const group = (gem: "Spectre" | "Beast", level: number, minion?: string) =>
	`<Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="${gem === "Beast" ? "Companion" : "Spectre"}: x" gemId="Metadata/Items/Gems/SkillGemSummon${gem}" variantId="Summon${gem}" skillId="Summon${gem}Player" ${minion ? `skillMinion="${minion}" ` : ""}level="${level}" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1"/></Skill>`;
/** F6's user with these groups last, and the creatures in the build's library. */
const withGroups = (library: string, ...groups: string[]) =>
	edit(
		edit(USER, "</Build>", `${library}</Build>`),
		"</SkillSet>",
		`${groups.join("")}</SkillSet>`,
	);
const SPECTRES = withGroups(
	`<Spectre id="${HARVESTER}"/><Spectre id="${WASP}"/>`,
	group("Spectre", 18, HARVESTER),
	group("Spectre", 8, WASP),
);
const COMPANIONS = withGroups(
	`<BeastCompanion id="${ANTLION}"/><BeastCompanion id="${SILVERFIST}"/>`,
	group("Beast", 18, ANTLION),
	group("Beast", 8, SILVERFIST),
);

const withHost = async (fn: (host: EngineHost) => Promise<void>) => {
	const host = new EngineHost();
	try {
		await fn(host);
	} finally {
		await host.shutdown();
	}
};
const report = (host: EngineHost, user: string, mainSkill?: string) =>
	compareReport(host, GUIDE, user, {
		preset: "pinnacle-boss",
		...(mainSkill ? { mainSkill } : {}),
	});

describe("[R-17w] skills named after their creature", () => {
	test.each([
		[
			"spectres",
			SPECTRES,
			["Spectre: Plague Harvester", "Spectre: Gargantuan Wasp"],
		],
		[
			"companions",
			COMPANIONS,
			["Companion: Antlion Charger", "Companion: Mighty Silverfist"],
		],
	] as const)(
		"[R-17w] two %s: each has its own name and number",
		async (_what, xml, names) => {
			await withHost(async (host) => {
				type Listed = { group: number; name: string; dps?: number };
				const listOf = async (main: number) => {
					const { buildId } = await host.call<{ buildId: number }>("load", {
						xml: savedOn(xml, main),
					});
					const own = await host.call<{
						gem: string;
						CombinedDPS: number;
						minion: { name: string; CombinedDPS: number };
					}>("mainSkill", { buildId });
					const { sets } = await host.call<{ sets: { skills: Listed[] }[] }>(
						"weaponSetDps",
						{ buildId },
					);
					const listed = sets[0]?.skills.filter((s) => s.group > 12);
					return { own, listed };
				};
				const saved = await listOf(2);
				expect(saved.listed?.map((s) => [s.group, s.name])).toEqual([
					[13, names[0]],
					[14, names[1]],
				]);
				for (const i of [0, 1]) {
					const { own } = await listOf(13 + i);
					expect(own.gem).toBe(names[i]);
					expect(names[i]).toContain(own.minion.name);
					expect(own.minion.CombinedDPS).toBeGreaterThan(0);
					expect(saved.listed?.[i]?.dps).toBeCloseTo(
						own.CombinedDPS + own.minion.CombinedDPS,
						6,
					);
				}
				expect(saved.listed?.[0]?.dps).not.toBe(saved.listed?.[1]?.dps);
			});
		},
		300_000,
	);

	test("[R-17w] a picked spectre is the one of the code saved on it", async () => {
		await withHost(async (host) => {
			for (const [main, name] of [
				[13, "Spectre: Plague Harvester"],
				[14, "Spectre: Gargantuan Wasp"],
			] as const) {
				const {
					mainSkillChoice,
					mainSkillNotice: _p,
					...picked
				} = await report(host, SPECTRES, name);
				const { mainSkillNotice: _h, ...byHand } = await report(
					host,
					savedOn(SPECTRES, main),
				);
				expect(mainSkillChoice).toMatchObject({ group: main, name });
				expect(picked.mainSkill.user).toMatchObject({
					group: main,
					gem: name,
					minion: { name: name.slice("Spectre: ".length) },
				});
				expect(picked).toEqual(byHand);
			}
		});
	}, 600_000);

	test("[R-17w] a report does not depend on the one before", async () => {
		const none = withGroups("<!-- no creature -->", group("Spectre", 18));
		await withHost(async (host) => {
			const first = await report(host, none);
			expect(first.playerSkills?.map((s) => s.name)).toContain("Spectre");
			await report(host, SPECTRES);
			expect(await report(host, none)).toEqual(first);
			await expect(
				report(host, none, "Spectre: Plague Harvester"),
			).rejects.toThrow('no skill named "Spectre: Plague Harvester"');
		});
	}, 600_000);
});
