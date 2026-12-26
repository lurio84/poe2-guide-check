import { describe, expect, test } from "vitest";
import {
	hasMainSkill,
	hasSkill,
	otherSetHasSkills,
} from "../../src/compare/no-skills.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { defaultAttackWarning } from "../../src/report/default-attack.ts";
import { mainSkillChoiceLine } from "../../src/report/main-skill-choice.ts";
import { reportJson } from "../../src/report/render.ts";
import { render } from "../engine/_cards.ts";

// R-17v rule 3 (spec/R-17.md) without the engine: what counts as a skill, and what the report says without one.
// tests/engine/no-skills.test.ts has the reports.

const gem = (name: string, over: Partial<GemFact> = {}): GemFact =>
	({
		skillId: name,
		name,
		support: false,
		enabled: true,
		level: 1,
		corruptLevel: 0,
		quality: 0,
		...over,
	}) as GemFact;
const group = (
	gems: GemFact[],
	source: string | null = null,
	enabled = true,
): SkillGroupFact => ({
	label: null,
	source,
	set1: true,
	set2: true,
	enabled,
	gems,
});
const support = gem("Bleed III", { support: true });

describe("[R-17v] what counts as a skill of the player's", () => {
	test.each<[string, SkillGroupFact[]]>([
		["no group (bare hands)", []],
		["an empty group", [group([])]],
		["supports alone", [group([support])]],
		[
			"the weapon's basic attacks",
			[
				group([gem("Sword Slash")], "Default Attack"),
				group([gem("Parry")], "Default Attack"),
			],
		],
		["Thorns", [group([gem("")], "Thorns")]],
		["on-kill explosions", [group([gem(""), gem("")], "Explode")]],
	])("[R-17v] none: %s", (_what, groups) => {
		expect(hasSkill(groups)).toBe(false);
	});

	test.each<[string, SkillGroupFact]>([
		["a gem", group([gem("Spark")])],
		["a gem in a group switched off", group([gem("Spark")], null, false)],
		["a gem switched off", group([gem("Spark", { enabled: false })])],
		[
			"a gem Path of Building does not know",
			group([gem("Sparkle", { skillId: null })]),
		],
		["one an item grants", group([gem("Moonbeam")], "Item:10:Torment Mast")],
		["one a passive grants", group([gem("Hollow Form")], "Tree:1739")],
		[
			"a basic attack with a support",
			group([gem("Bow Shot"), support], "Default Attack"),
		],
	])("[R-17v] it is one: %s", (_what, one) => {
		expect(hasSkill([group([gem("Sword Slash")], "Default Attack"), one])).toBe(
			true,
		);
	});
});

const NO_SKILLS =
	"DPS is not measured because your code has no skills in it: add them in Path of Building, copy the code again and run a new comparison.";

const skill = (name: string, over = {}) => ({
	group: 1,
	gem: name,
	CombinedDPS: 5,
	FullDPS: 0,
	TotalDPS: 5,
	AverageDamage: 5,
	...over,
});
const compare = (over: Partial<CompareReport> = {}) => {
	const pair = { CombinedDPS: 5, TotalEHP: 100 };
	const profile = { guide: pair, user: pair };
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat: "none",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: skill("Spark"),
			user: skill("Punch", { dpsNotMeasured: true }),
		},
		playerHasNoSkill: true,
		dpsComparable: false,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		profiles: { guideConfig: profile, realistic: profile, pobDefault: profile },
		...over,
	} as unknown as CompareReport;
};

describe("[R-17v] the report of a code without skills", () => {
	test("[R-17v] one sentence says why there is no DPS and what to do, in every output", () => {
		const c = compare();
		const { md, page, full } = render(c);
		expect(md.split("\n").filter((l) => l.startsWith("> ⚠"))).toEqual([
			`> ⚠ ${NO_SKILLS}`,
		]);
		expect(page).toContain(NO_SKILLS);
		expect(page).toContain("Main skill</span>");
		expect((reportJson(c, full) as { warnings?: string[] }).warnings).toEqual([
			NO_SKILLS,
		]);
		expect(JSON.parse(summarize(c, "r.json"))).toMatchObject({
			defaultAttackWarning: NO_SKILLS,
			dpsComparable: false,
		});
	});

	test("[R-17v] it takes the place of the basic attack's warning, also for a picked one", () => {
		const user = skill("Sword Slash", {
			defaultAttack: true,
			dpsNotMeasured: true,
		});
		for (const choice of [
			{},
			{
				mainSkillChoice: {
					group: 1,
					name: "Sword Slash",
					saved: { group: 1, name: "Sword Slash" },
				},
			},
		]) {
			const { md } = render(
				compare({
					mainSkill: { guide: skill("Spark"), user } as never,
					...choice,
				}),
			);
			expect(md).toContain(NO_SKILLS);
			expect(md).not.toContain("your weapon's basic attack");
		}
	});

	test("[R-17v] no DPS figure, and Path of Building is not given as the reason", () => {
		const { md, page } = render(compare());
		expect(md).toContain(
			"- **DPS:** not measured (your code has no skills in it)",
		);
		expect(md).toContain(
			"DPS not measured (your code has no skills in it). EHP is Path of Building's TotalEHP.",
		);
		expect(md).toContain(
			"| Realistic | not measured | 100 | not measured | 100 |",
		);
		for (const text of [md, page])
			expect(text).not.toMatch(/shows no DPS line|Main skills differ/);
	});

	test("[R-17v] the same code twice is still called the same", () => {
		const same = {
			guide: skill("Punch"),
			user: skill("Punch", { dpsNotMeasured: true }),
		};
		const { md } = render(compare({ mainSkill: same as never }));
		expect(md).toContain("The two builds are the same");
		expect(md).toContain(NO_SKILLS);
	});
});

describe("[R-17v] a code with skills, saved with no main skill selected", () => {
	const spark = gem("Spark");
	const listed = (g: SkillGroupFact, ...skillNames: string[]) => ({
		...g,
		skillNames,
	});
	test.each<[string, SkillGroupFact | undefined, boolean]>([
		["an empty group", listed(group([])), false],
		["supports alone", listed(group([support])), false],
		[
			"a gem switched off",
			listed(group([gem("Spark", { enabled: false })])),
			false,
		],
		["a gem", listed(group([spark]), "Spark"), true],
		[
			"a gem in a group switched off",
			listed(group([spark], null, false)),
			true,
		],
		[
			"a gem Path of Building does not know",
			listed(group([gem("Sparkle", { skillId: null })])),
			true,
		],
		["a support that grants a skill", listed(group([support]), "Bleed"), true],
		["no such group", undefined, true],
	])("[R-17v] selected: %s", (_what, first, has) => {
		const groups = first ? [first, group([spark])] : [];
		expect(hasMainSkill(groups, { group: 1 })).toBe(has);
	});

	const START =
		"DPS is not measured because your code was saved with no main skill selected: ";
	const POB = `${START}select it in Path of Building (top left), copy the code again and compare.`;
	const playerSkills = [{ group: 2, skill: 1, name: "Spark" }];
	const unselected = (over: Partial<CompareReport> = {}) => {
		const { playerHasNoSkill: _, ...rest } = compare();
		return {
			...rest,
			playerHasNoMainSkill: true,
			playerSkills,
			...over,
		} as CompareReport;
	};

	test("[R-17v] the sentence says how to select it where the player is", () => {
		const c = unselected();
		expect(defaultAttackWarning(c)).toBe(POB);
		expect(defaultAttackWarning(c, "app")).toBe(
			`${START}pick it under "Main skill" on the Guide Check page.`,
		);
		expect(defaultAttackWarning(c, "cli")).toBe(
			`${START}run the same command with --main-skill and the skill's name.`,
		);
		expect(defaultAttackWarning(c, "mcp")).toBe(
			`${START}call compare_builds again with main_skill and the skill's name.`,
		);
		for (const pick of ["app", "cli", "mcp"] as const)
			expect(defaultAttackWarning(unselected({ playerSkills: [] }), pick)).toBe(
				POB,
			);
	});

	test("[R-17v] one warning, no DPS figure, no Punch, and Path of Building is not given as the reason", () => {
		const c = unselected();
		const { md, page, full } = render(c);
		expect(md.split("\n").filter((l) => l.startsWith("> ⚠"))).toEqual([
			`> ⚠ ${POB}`,
		]);
		expect(page).toContain("Main skill</span>");
		expect((reportJson(c, full) as { warnings?: string[] }).warnings).toEqual([
			POB,
		]);
		expect(JSON.parse(summarize(c, "r.json"))).toMatchObject({
			defaultAttackWarning: defaultAttackWarning(c, "mcp"),
			dpsComparable: false,
		});
		expect(md).toContain(
			"- **DPS:** not measured (your code was saved with no main skill selected)",
		);
		expect(md).toContain("- **User main skill:** (none)");
		for (const text of [md, page])
			expect(text).not.toMatch(/shows no DPS line|Main skills differ|Punch/);
	});
});

describe("[R-17v] no skills in the skill set the code was saved with", () => {
	const SPARK = `<Skill enabled="true"><Gem nameSpec="Spark" gemId="Metadata/Items/Gems/SkillGemSpark" skillId="SparkPlayer"/></Skill>`;
	const code = (active: string, ...sets: string[]) =>
		`<PathOfBuilding2><Build/><Notes><SkillSet id="8">${SPARK}</SkillSet></Notes><Skills activeSkillSet="${active}">${sets.map((s, i) => `<SkillSet id="${i + 1}">${s}</SkillSet>`).join("")}</Skills></PathOfBuilding2>`;
	test.each<[string, string, boolean]>([
		["another set has skills", code("1", "", SPARK), true],
		["the first of two sets has them", code("2", SPARK, ""), true],
		["the only set", code("1", ""), false],
		["two empty sets", code("1", "", `<Skill enabled="true"/>`), false],
		[
			"an empty set in one tag",
			code("1", "", SPARK).replace(
				`<SkillSet id="1"></SkillSet>`,
				`<SkillSet id="1"/>`,
			),
			true,
		],
		[
			"a set with supports alone",
			code(
				"1",
				"",
				`<Skill><Gem nameSpec="Bleed III" gemId="Metadata/Items/Gems/SupportGemBleed" skillId="SupportBleedPlayerThree"/></Skill>`,
			),
			false,
		],
		[
			"a set with the groups Path of Building makes",
			code(
				"1",
				"",
				SPARK.replace("<Skill ", `<Skill source="Default Attack" `),
			),
			false,
		],
		["skills in the active set alone", code("1", SPARK, ""), false],
	])("[R-17v] %s", (_what, xml, has) => {
		expect(otherSetHasSkills(xml)).toBe(has);
	});

	test("[R-17v] the sentence names the skill set, and no text says the code has no skills", () => {
		const c = compare({ playerHasOtherSkillSet: true });
		const { md, page } = render(c);
		expect(md).toContain(
			"> ⚠ DPS is not measured because the skill set your code was saved with has no skills in it: select the right one in Path of Building, copy the code again and compare.",
		);
		expect(md).toContain(
			"- **DPS:** not measured (the skill set your code was saved with has no skills in it)",
		);
		expect(page).toContain("Main skill</span>");
		for (const text of [md, page])
			expect(text).not.toMatch(/your code has no skills|add them/);
	});
});

describe("[R-17v] a report without DPS does not speak of a main skill", () => {
	const row = (key: string, ehpPercent: number, flags?: string[]) => ({
		key,
		category: "Item",
		name: `${key}, Belt`,
		dps: 0,
		ehp: ehpPercent,
		dpsPercent: 0,
		ehpPercent,
		zero: ehpPercent === 0,
		...(flags ? { flags } : {}),
	});
	const c = compare({
		rows: [row("slot:Belt", 0), row("slot:Helmet", 5, ["ambiguous"])] as never,
	});

	test("[R-17v] EHP is not the main skill's, and nothing is tied with a DPS that is not there", () => {
		const { md } = render(c);
		expect(md).toContain("measured at +0.0 % EHP.");
		expect(md).toContain(
			"Not shown above: 1 ranked row is flagged (illegal or ambiguous), so it is listed only in Ranked differences.",
		);
		expect(md).not.toMatch(/for your main skill|tied DPS/);
	});

	test("[R-17v] with nothing to rank, neither", () => {
		const { md } = render(
			compare({ units: [{ kind: "config", key: "x" }] as never }),
		);
		expect(md).not.toContain("main skill's EHP");
	});

	test("[R-17v] a picked skill: the header says that none was selected", () => {
		expect(
			mainSkillChoiceLine({
				dpsStat: "CombinedDPS",
				mainSkillChoice: {
					group: 2,
					name: "Spark",
					saved: { group: 1, name: "" },
				},
			}),
		).toBe(
			"Your main skill: Spark (your choice; the code was saved with no main skill selected).",
		);
	});
});
