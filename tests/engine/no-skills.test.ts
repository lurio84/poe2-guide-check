import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { hasMainSkill, hasSkill } from "../../src/compare/no-skills.ts";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport, MainSkill } from "../../src/compare/types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { render } from "./_cards.ts";
import { savedOn } from "./_group-edits.ts";
import { edit, itemBench, slots, xmlOf } from "./_item-edits.ts";

// R-17v rule 3 (spec/R-17.md): a player's code without a skill. Bare hands: PoB takes "Punch", which is in no group, so
// the first group a change adds is the main one. With a weapon its basic attack has a group and stays the main skill.

const SENTENCE =
	"DPS is not measured because your code has no skills in it: add them in Path of Building, copy the code again and run a new comparison.";
const withoutSkills = (xml: string) =>
	savedOn(edit(xml, /<Skill [\s\S]*<\/Skill>/, ""), 1);
/** F5's player keeps the swords and loses Blood of the Arena, a skill a passive grants. */
const ARMED = edit(withoutSkills(xmlOf("F5/user.txt")), /\b30726,/, "");
/** F7's player without weapons, and without the gloves that grant a skill. */
const BARE = slots(withoutSkills(xmlOf("F7/user.txt")), {
	"Weapon 1": 0,
	"Weapon 2": 0,
	Gloves: 0,
});

describe("[R-17v] a code without skills", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const { report, load, oracle } = itemBench(() => host);

	const expectNoDps = (
		r: CompareReport,
		mark: "playerHasNoSkill" | "playerHasNoMainSkill" = "playerHasNoSkill",
		sentence = SENTENCE,
	) => {
		expect(r).toMatchObject({
			[mark]: true,
			dpsStat: "none",
			dpsComparable: false,
			mainSkill: { user: { dpsNotMeasured: true } },
		});
		expect(r.rows.filter((x) => x.dpsPercent !== 0)).toEqual([]);
		// The changes that do something to EHP still have their number.
		expect(r.rows.filter((x) => x.ehpPercent !== 0).length).toBeGreaterThan(5);
		const { md, page, full } = render(r);
		for (const text of [md, page]) {
			expect(text).toContain(sentence);
			expect(text).not.toMatch(/DPS [+-]\d|weapon's basic attack/);
			expect(text).not.toMatch(/Punch|main skill changed|for your main skill/);
		}
		// Path of Building's stand-in is no skill of the player's, in the JSON and for MCP either.
		expect(JSON.stringify(r)).not.toContain("Punch");
		expect(summarize(r, "r.json")).not.toContain("Punch");
		expect(md).toContain("- **User main skill:** (none)");
		for (const e of [...full.topDifferences, ...(full.keepYours ?? [])])
			expect(Math.abs(e.ehpPercent), e.name).toBeGreaterThan(0);
	};

	test("[R-17v] bare hands: no DPS, and EHP is Path of Building's", async () => {
		const guide = xmlOf("F7/guide.txt");
		const r = await report(guide, BARE);
		expect(r.mainSkill.user.gem).toBe("");
		expectNoDps(r);
		const own = await oracle(r, BARE, "ehp");
		expect(r.profiles?.realistic.user.TotalEHP).toBeCloseTo(own, 3);
	}, 180_000);

	test("[R-17v] a weapon: no DPS either, and the guide keeps its own main skill", async () => {
		const r = await report(xmlOf("F5/guide.txt"), ARMED);
		expect(r.mainSkill.user.gem).toBe("");
		expect(r.mainSkill.user).not.toHaveProperty("defaultAttack");
		expect(r.mainSkill.guide.gem).toBe("Eviscerate");
		expect(r.mainSkill.guide).not.toHaveProperty("switchedFrom");
		expectNoDps(r);
	}, 180_000);

	test("[R-17v] the skills are in another skill set: the sentence says so", async () => {
		const skills = /<Skill [\s\S]*<\/Skill>/.exec(xmlOf("F5/user.txt"))?.[0];
		const xml = edit(
			ARMED,
			"</Skills>",
			`<SkillSet id="77" title="Maps">${skills}</SkillSet></Skills>`,
		);
		const r = await report(xmlOf("F5/guide.txt"), xml);
		expect(r).toHaveProperty("playerHasOtherSkillSet", true);
		expectNoDps(
			r,
			"playerHasNoSkill",
			"DPS is not measured because the skill set your code was saved with has no skills in it: select the right one in Path of Building, copy the code again and compare.",
		);
		const { md, page } = render(r);
		for (const text of [md, page])
			expect(text).not.toContain("your code has no skills");
	}, 180_000);

	// Rule 4: skills, but the group selected as the main one is empty, so PoB takes Punch and added groups read +0.0 %.
	const EMPTY_FIRST = (group: string) =>
		savedOn(
			edit(xmlOf("F4/user.txt"), /(?<=<SkillSet id="1"[^>]*>)/, group),
			1,
		);
	test("[R-17v] no main skill selected: no DPS until one is picked", async () => {
		const guide = xmlOf("F4/guide.txt");
		const xml = EMPTY_FIRST(EMPTY);
		const r = await report(guide, xml);
		expect(r.mainSkill.user.gem).toBe("");
		expect(r.mainSkill.guide).not.toHaveProperty("switchedFrom");
		expect(r).not.toHaveProperty("playerHasNoSkill");
		expect(r).not.toHaveProperty("mainSkillNotice");
		expectNoDps(
			r,
			"playerHasNoMainSkill",
			"DPS is not measured because your code was saved with no main skill selected: select it in Path of Building (top left), copy the code again and compare.",
		);
	}, 240_000);

	// Apart from the test above: three reports in one test ran over GitHub's 240 s.
	test("[R-17v] no main skill selected: a picked one has its own DPS", async () => {
		const guide = xmlOf("F4/guide.txt");
		const xml = EMPTY_FIRST(EMPTY);
		const picked = await compareReport(host, guide, xml, {
			preset: "pinnacle-boss",
			mainSkill: "Thrashing Vines",
		});
		const saved = await compareReport(host, guide, xmlOf("F4/user.txt"), {
			preset: "pinnacle-boss",
			mainSkill: "Thrashing Vines",
		});
		expect(picked).not.toHaveProperty("playerHasNoMainSkill");
		expect(render(picked).md).toContain(
			"Your main skill: Thrashing Vines (your choice; the code was saved with no main skill selected).",
		);
		expect(picked.dpsStat).toBe(saved.dpsStat);
		expect(picked.profiles?.realistic.user.CombinedDPS).toBeCloseTo(
			saved.profiles?.realistic.user.CombinedDPS as number,
			3,
		);
	}, 240_000);

	const UNKNOWN = `<Skill enabled="true" mainActiveSkill="1"><Gem enabled="true" nameSpec="No Such Gem" level="1" quality="0"/></Skill>`;
	const OFF = `<Skill enabled="false" mainActiveSkill="1"><Gem enabled="true" nameSpec="Spark" skillId="SparkPlayer" level="1" quality="0"/></Skill>`;
	const EMPTY = `<Skill enabled="true" mainActiveSkill="nil"/>`;
	const add = (xml: string, group: string) =>
		edit(xml, "</SkillSet>", `${group}</SkillSet>`);
	test.each<[string, string, boolean]>([
		["bare hands", BARE, false],
		["a weapon", ARMED, false],
		["an empty group", add(BARE, EMPTY), false],
		["a gem Path of Building does not know", add(BARE, UNKNOWN), true],
		["a skill switched off", add(ARMED, OFF), true],
		[
			"skills granted by an item and by passives",
			withoutSkills(xmlOf("F6/user.txt")),
			true,
		],
		["a build with its skills", xmlOf("F4/user.txt"), true],
	])(
		"[R-17v] as Path of Building loads it: %s",
		async (_what, xml, has) => {
			const facts = await host.call<BuildFacts>("facts", {
				buildId: await load(xml),
			});
			expect(hasSkill(facts.skills.groups)).toBe(has);
		},
		60_000,
	);

	const GEM_OFF = `<Skill enabled="true" mainActiveSkill="1"><Gem enabled="false" nameSpec="Spark" skillId="SparkPlayer" level="1" quality="0"/></Skill>`;
	const SUPPORT = `<Skill enabled="true" mainActiveSkill="1"><Gem enabled="true" nameSpec="Bleed III" skillId="SupportBleedPlayerThree" level="1" quality="0"/></Skill>`;
	test.each<[string, string, string, boolean]>([
		["an empty group", EMPTY, "Punch", false],
		["its only gem switched off", GEM_OFF, "Punch", false],
		["supports alone", SUPPORT, "Punch", false],
		["a gem Path of Building does not know", UNKNOWN, "Punch", true],
		["a group switched off, which is still used", OFF, "Spark", true],
	])(
		"[R-17v] the selected group, as Path of Building loads it: %s",
		async (_what, group, gem, has) => {
			const buildId = await load(EMPTY_FIRST(group));
			const facts = await host.call<BuildFacts>("facts", { buildId });
			const main = await host.call<MainSkill>("mainSkill", { buildId });
			expect(main).toMatchObject({ group: 1, gem });
			expect(hasMainSkill(facts.skills.groups, main)).toBe(has);
		},
		60_000,
	);
});
