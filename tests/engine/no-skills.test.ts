import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { hasSkill } from "../../src/compare/no-skills.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { BuildFacts } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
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

	const expectNoDps = (r: CompareReport) => {
		expect(r).toMatchObject({
			playerHasNoSkill: true,
			dpsStat: "none",
			dpsComparable: false,
			mainSkill: { user: { dpsNotMeasured: true } },
		});
		expect(r.rows.filter((x) => x.dpsPercent !== 0)).toEqual([]);
		// The changes that do something to EHP still have their number.
		expect(r.rows.filter((x) => x.ehpPercent !== 0).length).toBeGreaterThan(5);
		const { md, page, full } = render(r);
		for (const text of [md, page]) {
			expect(text).toContain(SENTENCE);
			expect(text).not.toMatch(/DPS [+-]\d|weapon's basic attack/);
		}
		for (const e of [...full.topDifferences, ...(full.keepYours ?? [])])
			expect(Math.abs(e.ehpPercent), e.name).toBeGreaterThan(0);
	};

	test("[R-17v] bare hands: no DPS, and EHP is Path of Building's", async () => {
		const guide = xmlOf("F7/guide.txt");
		const r = await report(guide, BARE);
		expect(r.mainSkill.user.gem).toBe("Punch");
		expectNoDps(r);
		const own = await oracle(r, BARE, "ehp");
		expect(r.profiles?.realistic.user.TotalEHP).toBeCloseTo(own, 3);
	}, 180_000);

	test("[R-17v] a weapon: no DPS either, and the guide keeps its own main skill", async () => {
		const r = await report(xmlOf("F5/guide.txt"), ARMED);
		expect(r.mainSkill.user).toMatchObject({
			gem: "Sword Slash",
			defaultAttack: true,
		});
		expect(r.mainSkill.guide.gem).toBe("Eviscerate");
		expect(r.mainSkill.guide).not.toHaveProperty("switchedFrom");
		expectNoDps(r);
	}, 180_000);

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
});
