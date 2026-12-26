import { describe, expect, test } from "vitest";
import type { CompareReport, MainSkill } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { standing } from "../../src/report/first-screen-words.ts";
import { escapeHtml, renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { type VersionCheck, versionCheck } from "../../src/version.ts";

// R-11-first-screen-words (spec/R-11.md): short headline and short warnings in the HTML; every full text stays.

const build = (tree: string, target: string) =>
	({
		specs: [{ id: "1", treeVersion: tree }],
		skillSets: [{ id: "1" }],
		itemSets: [{ id: "1" }],
		configSets: [{ id: "1" }],
		active: { specId: "1", skillSetId: "1", itemSetId: "1", configSetId: "1" },
		targetVersion: target,
	}) as unknown as Parameters<typeof versionCheck>[0];
const check = (g: [string, string], u: [string, string]) =>
	versionCheck(build(...g), build(...u));
const sameVersion = check(["1_0", "0_1"], ["1_0", "0_1"]);
const withWarnings = (...warnings: string[]): VersionCheck => ({
	...sameVersion,
	warnings,
});

const skill = (gem: string, extra: Partial<MainSkill> = {}): MainSkill =>
	({
		group: 1,
		gem,
		CombinedDPS: 100,
		FullDPS: 0,
		TotalDPS: 100,
		...extra,
	}) as MainSkill;

/** Realistic ratios: user ÷ guide. */
const ratios = (dps: number, ehp: number) => {
	const p = {
		guide: { CombinedDPS: 1000, TotalEHP: 1000 },
		user: { CombinedDPS: 1000 * dps, TotalEHP: 1000 * ehp },
	};
	return { guideConfig: p, realistic: p, pobDefault: p };
};

function draw(
	edit: (c: CompareReport) => void = () => {},
	version: VersionCheck = sameVersion,
) {
	const c = {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat: "TotalDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill("Spark"), user: skill("Spark") },
		dpsComparable: true,
		config: [],
		units: [],
		rows: [
			{
				key: "slot:Helmet",
				name: "Guide helmet, Helmet",
				category: "Item",
				dpsPercent: 12,
				ehpPercent: 0,
			},
		],
		unmappedRows: [],
		profiles: ratios(0.08, 0.18),
	} as unknown as CompareReport;
	edit(c);
	const full = buildFullReport(c, version);
	const html = renderHtml(full, NO_ART);
	const body = html.slice(html.indexOf("<main>"), html.indexOf("<script"));
	return {
		md: renderMarkdown(full),
		body,
		above: body.slice(0, body.indexOf("<h2>Top differences")),
		measured:
			/<section class="measured"[\s\S]*?<\/section>/.exec(body)?.[0] ?? "",
	};
}

const spirit = (total: number, reserved: number) => ({
	total,
	reserved,
	unreserved: total - reserved,
	groups: [],
});
const passives = (n: number) =>
	Array.from({ length: n }, (_, i) => ({ id: i, name: `Node ${i}` }));

type Case = [
	kind: string,
	label: string,
	short: string,
	full: string,
	edit?: (c: CompareReport) => void,
	version?: VersionCheck,
];

const basicAttack = (c: CompareReport) => {
	c.mainSkill = {
		guide: skill("Mace Strike"),
		user: skill("Mace Strike", { defaultAttack: true }),
	};
};
const otherSkill = (c: CompareReport) => {
	c.mainSkill = { guide: skill("Sunder"), user: skill("Sunder") };
	c.mainSkillNotice = {
		saved: "Sunder",
		guide: "Earthshatter",
	} as NonNullable<CompareReport["mainSkillNotice"]>;
};
const picked = (c: CompareReport) => {
	c.mainSkillChoice = {
		group: 2,
		name: "Spark",
		saved: { group: 1, name: "Arc" },
	} as NonNullable<CompareReport["mainSkillChoice"]>;
};

const CASES: Case[] = [
	[
		"levelling stage of the guide",
		"Guide stage",
		'Compared with the guide\'s "Act 2" sets, and you are level 97: the advice may not fit you.',
		'This guide is compared on its "Act 2" sets, but your character is level 97, so the advice below may not fit you. ',
		(c) => {
			const list = [
				{ id: "1", title: "Act 2" },
				{ id: "2", title: "Endgame" },
			];
			Object.assign(c.basis, {
				guideSets: {
					used: { tree: "1", skills: "1", items: "1", config: "1" },
					available: { tree: list, skills: list, items: list, config: list },
				},
			});
			c.tree = {
				guide: { level: 30, passivePoints: 20 },
				user: { level: 97, passivePoints: 120 },
			} as unknown as NonNullable<CompareReport["tree"]>;
		},
	],
	[
		"levelling stage of the guide, level taken from the passives",
		"Guide stage",
		'Compared with the guide\'s "Act 2" sets, and your numbers are for level 97: the advice may not fit you.',
		'This guide is compared on its "Act 2" sets, but your numbers are for level 97, so the advice below may not fit you. ',
		(c) => {
			const list = [
				{ id: "1", title: "Act 2" },
				{ id: "2", title: "Endgame" },
			];
			Object.assign(c.basis, {
				guideSets: {
					used: { tree: "1", skills: "1", items: "1", config: "1" },
					available: { tree: list, skills: list, items: list, config: list },
				},
			});
			c.tree = {
				guide: { level: 30, passivePoints: 20 },
				user: { level: 97, savedLevel: 99, passivePoints: 120 },
			} as unknown as NonNullable<CompareReport["tree"]>;
		},
	],
	[
		"numbers for another level than your code's",
		"Your level",
		"Your numbers are for level 57, not 90: Path of Building sets your level from your passives.",
		"Your code says level 90, but Path of Building sets your level from your passives, so your numbers are for level 57. If that is not your level, set it by hand in Path of Building and copy the code again.",
		(c) => {
			c.tree = {
				guide: { level: 95, passivePoints: 118 },
				user: { level: 57, savedLevel: 90, passivePoints: 60 },
			} as unknown as NonNullable<CompareReport["tree"]>;
		},
	],
	[
		"guide over its Spirit",
		"Spirit",
		"The guide reserves 201 Spirit but has 160: in game, its damage and survival may be lower than shown.",
		"Guide reserves 201 Spirit but has 160 (41 over). ",
		(c) => {
			c.spirit = { guide: spirit(160, 201), user: spirit(100, 90) };
		},
	],
	[
		"you over your Spirit, average hit",
		"Spirit",
		"You reserve 130 Spirit but have 100: in game, your average hit and survival may be lower than shown.",
		"User reserves 130 Spirit but has 100 (30 over). ",
		(c) => {
			c.dpsStat = "AverageDamage";
			c.spirit = { guide: spirit(160, 100), user: spirit(100, 130) };
		},
	],
	[
		"passive tree version",
		"Version",
		"The guide uses passive tree 1.0 and you use 1.1: the passive changes may not fit your tree.",
		"Passive tree version differs: guide 1_0, yours 1_1",
		undefined,
		check(["1_0", "0_1"], ["1_1", "0_1"]),
	],
	[
		"game version",
		"Version",
		"The guide is for game version 0.1 and your build for 0.2: the numbers may not compare well.",
		"Target game version differs: guide 0_1, yours 0_2",
		undefined,
		check(["1_0", "0_1"], ["1_0", "0_2"]),
	],
	[
		"the same build twice",
		"Same build",
		"Both codes are the same build, so there is nothing to change. Did you paste one twice?",
		"The two builds are the same, so there is nothing to change. ",
		(c) => {
			c.rows = [];
			c.profiles = ratios(1, 1) as typeof c.profiles;
		},
	],
	[
		"partial guide",
		"Partial guide",
		"The guide file has no gem levels, jewels or item rolls: its totals and some changes are not measured.",
		"Partial guide: built from a game .build file ",
		(c) => {
			c.basis.guideSource = "build-file";
		},
	],
	[
		"what a .build guide had to assume, all in one line",
		"Guide file",
		"2 things in the guide file had to be assumed or left out: numbers that use them are estimates.",
		"Guide .build file: Character level 100 (the file has no level).",
		undefined,
		withWarnings(
			"Guide .build file: Character level 100 (the file has no level).",
			"Guide .build file: Ring 1 skipped: no base.",
		),
	],
	[
		"a gem Path of Building doesn't know",
		"Version",
		"Path of Building doesn't know guide gem New Gem: numbers with it are missing or wrong.",
		"does not recognise: guide gem New Gem. Numbers involving them are missing or wrong; ",
		(c) => {
			c.unrecognised = {
				guide: { gems: ["New Gem"], items: [] },
				user: { gems: [], items: [] },
			};
		},
	],
	[
		"many names Path of Building doesn't know",
		"Version",
		"Path of Building doesn't know some gems or items: numbers with them are missing or wrong.",
		"does not recognise: your items ",
		(c) => {
			c.unrecognised = {
				guide: { gems: [], items: [] },
				user: { gems: [], items: Array(9).fill("Some Long Item") },
			};
		},
	],
	[
		"passives left out of the guide",
		"Version",
		"Path of Building left out 2 of the guide's passives: the guide's numbers don't count them.",
		"Guide build: Path of Building did not allocate 2 of this build's passives: Node 0, Node 1. ",
		(c) => {
			c.unallocatedPassives = { guide: passives(2), user: [] } as never;
		},
	],
	[
		"a passive left out of yours",
		"Version",
		"Path of Building left out 1 of your passives: your numbers don't count it.",
		"Your build: Path of Building did not allocate 1 of this build's passives: Node 0. ",
		(c) => {
			c.unallocatedPassives = { guide: [], user: passives(1) } as never;
		},
	],
	[
		"changes with no number",
		"Not measured",
		"2 changes have no number: Path of Building failed on them. The other numbers are not affected.",
		"2 changes could not be measured: Path of Building failed on them. ",
		(c) => {
			c.failedChanges = [
				{ id: "a", error: "x" },
				{ id: "b", error: "x" },
			] as never;
		},
	],
	[
		"different hits of the main skill",
		"Version",
		"You and the guide use different hits of Falling Thunder: don't compare the damage numbers.",
		'The guide and your build use different hits of Falling Thunder (stat set: guide "Slam", yours "Bolt"), ',
		(c) => {
			c.statSetReview = {
				gem: "Falling Thunder",
				topWarning: true,
				dpsStat: "TotalDPS",
				key: "statSet:Falling Thunder",
				status: "review",
				dps: 5000,
				dpsPercent: 400,
				guide: { saved: 2, effective: 2, label: "Slam" },
				user: { saved: null, effective: 1, label: "Bolt" },
			} as never;
		},
	],
	[
		"an item that stops your damage of a type",
		"Main skill",
		"Your Screamcatcher blocks Elemental damage: mods that add it show 0 % until you change it.",
		'Your main skill deals no Elemental damage because of your Weapon 1, Screamcatcher ("Deal no Elemental Damage"): ',
		(c) => {
			c.mainSkill.user.dealsNo = ["Elemental"] as never;
			c.units = [
				{
					id: "item:Weapon 1",
					kind: "item",
					slot: "Weapon 1",
					rowKeys: [],
					measuredBy: "none",
					reason: "x",
					guide: null,
					user: {
						name: "Screamcatcher",
						text: "Rarity: UNIQUE\nScreamcatcher\nDeal no Elemental Damage",
					},
				},
			] as never;
		},
	],
	[
		"your skill deals no damage of a type",
		"Main skill",
		"Your main skill can't deal Fire or Cold damage: mods that add it show 0 %.",
		"Your main skill deals no Fire or Cold damage (by the skill itself ",
		(c) => {
			c.mainSkill.user.dealsNo = ["Fire", "Cold"] as never;
		},
	],
	[
		"the guide's skill deals no damage of a type",
		"Main skill",
		"The guide's main skill can't deal Chaos damage: mods that add it show 0 % for the guide.",
		"Guide's main skill deals no Chaos damage (by the skill itself ",
		(c) => {
			c.mainSkill.guide.dealsNo = ["Chaos"] as never;
		},
	],
	[
		"main skills that differ",
		"Main skill",
		"Your main skill is Spark, the guide's is Arc: damage can't be compared, and this may not be the same build.",
		"Main skills differ (guide: Arc, yours: Spark): this may not be the same build.",
		(c) => {
			c.dpsComparable = false;
			c.mainSkill.guide = skill("Arc");
		},
	],
	[
		"a build with no main skill",
		"Main skill",
		"A main skill is missing: damage can't be compared, and this may not be the same build.",
		"Main skills differ (guide: (none), yours: Spark): this may not be the same build.",
		(c) => {
			c.dpsComparable = false;
			c.mainSkill.guide = skill("");
		},
	],
	[
		"the guide read on your skill",
		"Main skill",
		"The guide's numbers are for Spark, the skill you use; its code is saved with Arc.",
		"Guide main skill: Spark (the skill your build uses; the guide's PoB is saved with Arc).",
		(c) => {
			c.mainSkill.guide.switchedFrom = { gem: "Arc" } as never;
		},
	],
	[
		"quest rewards the guide's code loses",
		"Version",
		"The guide's quest rewards were lost when its code was loaded: it is measured with less Spirit than it really has.",
		"Guide build: an older Path of Building saved this code, and the current one drops its quest rewards: +100 Spirit.",
		(c) => {
			c.lostQuestRewards = { guide: { fixed: ["+100 Spirit"], chosen: [] } };
		},
	],
	[
		"quest rewards your code loses",
		"Version",
		"Your quest rewards were lost when your code was loaded: your build is measured with less Spirit than it really has.",
		"Your build: an older Path of Building saved this code, and the current one drops its quest rewards: +30 Spirit.",
		(c) => {
			c.lostQuestRewards = { user: { fixed: ["+30 Spirit"], chosen: [] } };
		},
	],
	[
		"a code saved on the weapon's basic attack",
		"Main skill",
		"Your code is saved on Mace Strike, your weapon's basic attack: if you play another skill, the damage numbers are not about it.",
		"Your code was saved with Mace Strike, your weapon's basic attack, as the main skill",
		basicAttack,
	],
	[
		"a code saved on another skill than the guide's",
		"Main skill",
		"The damage numbers are for Sunder, the main skill of your code. If you play Earthshatter, compare again with it selected.",
		"This report is about Sunder, the main skill your code was saved with. The guide's main skill is Earthshatter",
		otherSkill,
	],
	[
		"the same, when the guide does more with a skill it was not saved on",
		"Main skill",
		"The damage numbers are for Sunder, the main skill of your code. If you play Earthshatter, compare again with it selected.",
		"Path of Building shows more DPS for the guide with Earthshatter, which you have too (the guide's code was saved with Arc).",
		(c) => {
			otherSkill(c);
			Object.assign(c.mainSkillNotice ?? {}, { guideSaved: "Arc" });
		},
	],
	[
		"a skill the player picked",
		"Main skill",
		"The damage numbers are for Spark, the skill you picked; your code is saved with Arc.",
		"Your main skill: Spark (your choice; the code was saved with Arc).",
		picked,
	],
	[
		"a skill the player picked, with Full DPS",
		"Main skill",
		"You picked Spark (your code is saved with Arc), but the damage numbers are still your Full DPS total.",
		"Your main skill: Spark (your choice; the code was saved with Arc). DPS is still your Full DPS total.",
		(c) => {
			picked(c);
			c.dpsStat = "FullDPS";
		},
	],
	[
		"infinite DPS and nothing else to measure",
		"Main skill",
		"Path of Building shows infinite damage, so damage is not measured.",
		"Path of Building shows an infinite Hit DPS for your build, so DPS is not measured.",
		(c) => {
			c.dpsStat = "none";
			c.skippedDpsStats = [
				{ stat: "TotalDPS", reason: "infinite", user: true },
			];
		},
	],
	[
		"infinite DPS and another stat to measure",
		"Main skill",
		"Path of Building shows infinite damage: the damage numbers are the main skill's Hit DPS instead.",
		"Path of Building shows an infinite Combined DPS for the guide, so DPS here is the main skill's Hit DPS on both sides.",
		(c) => {
			c.skippedDpsStats = [
				{ stat: "CombinedDPS", reason: "infinite", guide: true },
			];
		},
	],
	[
		"a guide with no skill in Full DPS, and no other DPS",
		"Main skill",
		"The guide ticks no skill for Full DPS, so damage can't be compared.",
		"DPS: this is your Full DPS. The guide's counts no skill, and your main skill has no DPS number of its own to compare instead.",
		(c) => {
			c.dpsStat = "FullDPS";
			c.guideHasNoFullDps = true;
		},
	],
	[
		"a guide with other skills in Full DPS, and no other DPS",
		"Main skill",
		"Your Full DPS and the guide's count different skills, so damage can't be compared.",
		"DPS: this is your Full DPS. The guide's counts other skills, and your main skill has no DPS number of its own to compare instead.",
		(c) => {
			c.dpsStat = "FullDPS";
			c.fullDpsSkillsDiffer = true;
		},
	],
	[
		"a guide with no skill in Full DPS",
		"Main skill",
		"The guide counts no skill in Full DPS: the damage numbers are the main skill's alone.",
		"DPS: your PoB counts skills in Full DPS but the guide counts none",
		(c) => {
			c.skippedDpsStats = [{ stat: "FullDPS", reason: "guide-has-none" }];
		},
	],
	[
		"a guide with other skills in Full DPS",
		"Main skill",
		"The guide counts other skills in Full DPS: the damage numbers are the main skill's alone.",
		"DPS: your PoB and the guide's count different skills in Full DPS",
		(c) => {
			c.skippedDpsStats = [{ stat: "FullDPS", reason: "other-skills" }];
		},
	],
];

const row = (above: string, short: string) => {
	const s = `<span class="att-text">${escapeHtml(short)} <span class="att-open">Details</span></span></summary>`;
	expect(above.split(s).length - 1, short).toBe(1);
	const at = above.indexOf(s);
	return above.slice(
		above.lastIndexOf("<details", at),
		above.indexOf("</details>", at),
	);
};

describe("R-11-first-screen-words: warnings", () => {
	test.each(CASES)(
		"[R-11] %s: a short line, the full text one click away and in the Markdown",
		(_kind, label, short, full, edit, version) => {
			const { md, above } = draw(edit, version);
			const box = row(above, short);
			expect(box).toMatch(/^<details class="att-more"><summary class="att">/);
			expect(box).toContain(`<span class="att-kind">${label}</span>`);
			// the whole Markdown line, not only its start
			const line = md
				.split("\n")
				.find((l) => l.includes(full))
				?.replace(/^> ⚠ /, "");
			expect(line, full).toBeDefined();
			expect(box).toContain(
				`<p class="att-full">${escapeHtml(line ?? "")}</p>`,
			);
			expect(md).not.toContain(short);
		},
	);

	test("[R-11] every note about the .build file is under that one line", () => {
		const notes = ["A.", "B.", "C."].map((x) => `Guide .build file: ${x}`);
		const { above } = draw(undefined, withWarnings(...notes));
		const box = row(
			above,
			"3 things in the guide file had to be assumed or left out: numbers that use them are estimates.",
		);
		for (const n of notes)
			expect(box).toContain(`<p class="att-full">${n}</p>`);
		expect(above.split("<details")).toHaveLength(2);
	});

	test("[R-35b] no Spirit line on a side that only lacks the Spirit it lost on load", () => {
		const lost = { fixed: ["+100 Spirit"], chosen: [] };
		// Rewards are only lost without a preset, and then there are no profiles and no headline.
		const said = (over: Partial<CompareReport>) => {
			const { md, above } = draw((c) => {
				c.basis.preset = "none";
				delete c.profiles;
				Object.assign(c, over);
			});
			const lines = [
				"Guide reserves",
				"User reserves",
				"Guide build: an older",
				"Your build: an older",
			].filter((l) => md.includes(l));
			const short = [
				"The guide reserves",
				"You reserve",
				"The guide&#39;s quest rewards were lost",
				"Your quest rewards were lost",
			].filter((l) => above.includes(l));
			expect(short).toHaveLength(lines.length);
			return lines;
		};
		const both = { guide: spirit(80, 180), user: spirit(70, 170) };
		expect(said({ spirit: both })).toEqual(["Guide reserves", "User reserves"]);
		expect(said({ spirit: both, lostQuestRewards: { guide: lost } })).toEqual([
			"User reserves",
			"Guide build: an older",
		]);
		expect(said({ spirit: both, lostQuestRewards: { user: lost } })).toEqual([
			"Guide reserves",
			"Your build: an older",
		]);
		expect(
			said({ spirit: both, lostQuestRewards: { guide: lost, user: lost } }),
		).toEqual(["Guide build: an older", "Your build: an older"]);
		// still over with the rewards back
		expect(
			said({
				spirit: { guide: spirit(30, 245), user: spirit(100, 90) },
				lostQuestRewards: { guide: lost },
			}),
		).toEqual(["Guide reserves", "Guide build: an older"]);
	});

	test("[R-17v] a code saved on the basic attack says nothing with Full DPS", () => {
		const { md, above } = draw((c) => {
			basicAttack(c);
			c.dpsStat = "FullDPS";
		});
		expect(md).not.toContain("basic attack");
		expect(above).not.toContain("basic attack");
	});

	test("[R-11] a warning with no short text is shown whole, not folded", () => {
		const text = "Something new & unknown: 3 numbers are wrong.";
		const { above } = draw(undefined, withWarnings(text));
		expect(above).toContain(
			`<p class="att"><span class="att-kind">Version</span> <span class="att-text">${escapeHtml(text)}</span></p>`,
		);
		expect(above).not.toContain("<details");
	});
});

const HEADLINES: [string, string, (c: CompareReport) => void][] = [
	[
		"both measured",
		"You deal 8 % of the guide's damage and have 18 % of its survival.",
		() => {},
	],
	[
		"above the guide, and too small to print",
		"You deal under 1 % of the guide's damage and have 1.5× its survival.",
		(c) => {
			c.profiles = ratios(0.001, 1.5) as typeof c.profiles;
		},
	],
	[
		"about the same",
		"You deal about the same damage as the guide and have about the same survival.",
		(c) => {
			c.profiles = ratios(1.02, 0.96) as typeof c.profiles;
		},
	],
	[
		"average hit instead of DPS",
		"Your average hit is 32 % of the guide's average hit and you have 1.5× its survival.",
		(c) => {
			c.dpsStat = "AverageDamage";
			c.profiles = ratios(0.32, 1.5) as typeof c.profiles;
		},
	],
	[
		"average hit and survival about the same",
		"Your average hit and your survival are about the same as the guide's.",
		(c) => {
			c.dpsStat = "AverageDamage";
			c.profiles = ratios(1.02, 0.96) as typeof c.profiles;
		},
	],
	[
		"average hit about the same, survival not",
		"Your average hit is about the same as the guide's average hit and you have 1.5× its survival.",
		(c) => {
			c.dpsStat = "AverageDamage";
			c.profiles = ratios(1.02, 1.5) as typeof c.profiles;
		},
	],
	[
		"no DPS stat",
		"You have 18 % of the guide's survival. Damage is not measured.",
		(c) => {
			c.dpsStat = "none";
		},
	],
	[
		"no DPS on one side: never a ratio",
		"You have 18 % of the guide's survival. Damage can't be compared.",
		(c) => {
			c.mainSkill.user.dpsNotMeasured = true;
		},
	],
	[
		"different main skills",
		"You have 18 % of the guide's survival. Damage can't be compared.",
		(c) => {
			c.dpsComparable = false;
			c.mainSkill.guide = skill("Arc");
		},
	],
	[
		"infinite DPS",
		"You have 18 % of the guide's survival. Damage is not measured.",
		(c) => {
			c.dpsStat = "none";
			c.skippedDpsStats = [
				{ stat: "TotalDPS", reason: "infinite", user: true },
			];
		},
	],
	[
		"no skill of the guide in Full DPS",
		"You have 18 % of the guide's survival. Damage can't be compared.",
		(c) => {
			c.dpsStat = "FullDPS";
			c.guideHasNoFullDps = true;
		},
	],
	[
		"a code saved on the basic attack: the ratio, and what it is of",
		"You deal 8 % of the guide's damage and have 18 % of its survival. The damage is for Mace Strike, your weapon's basic attack.",
		basicAttack,
	],
	[
		"the same code with Full DPS: the numbers are the total, not that attack's",
		"You deal 8 % of the guide's damage and have 18 % of its survival.",
		(c) => {
			basicAttack(c);
			c.dpsStat = "FullDPS";
		},
	],
	[
		"a code saved on another skill than the guide's: the same, with both skills",
		"You deal 8 % of the guide's damage and have 18 % of its survival. The damage is for Sunder, not Earthshatter.",
		otherSkill,
	],
	[
		"the same code when the damage has no comparison: no skill to name",
		"You have 18 % of the guide's survival. Damage can't be compared.",
		(c) => {
			otherSkill(c);
			c.dpsComparable = false;
		},
	],
	[
		"the same code without a survival number",
		"You deal 8 % of the guide's damage. Survival can't be compared. The damage is for Sunder, not Earthshatter.",
		(c) => {
			otherSkill(c);
			c.profiles = ratios(0.08, Number.NaN) as typeof c.profiles;
		},
	],
	[
		"a skill the player picked",
		"You deal 8 % of the guide's damage and have 18 % of its survival.",
		picked,
	],
	[
		"no survival",
		"You deal 8 % of the guide's damage. Survival can't be compared.",
		(c) => {
			c.profiles = ratios(0.08, Number.NaN) as typeof c.profiles;
		},
	],
	[
		"nothing to compare",
		"Damage can't be compared. Survival can't be compared.",
		(c) => {
			c.dpsComparable = false;
			c.profiles = ratios(0.08, Number.NaN) as typeof c.profiles;
		},
	],
	[
		"another stage of the guide",
		'You deal 8 % of the damage of the guide\'s "Act 2" stage and have 18 % of its survival.',
		(c) => CASES[0]?.[4]?.(c),
	],
	[
		"the guide over its Spirit",
		"You deal 8 % of the guide's damage and have 18 % of its survival. The guide's numbers may be too high.",
		(c) => {
			c.spirit = { guide: spirit(160, 201), user: spirit(100, 90) };
		},
	],
	[
		"you over your Spirit",
		"You deal 8 % of the guide's damage and have 18 % of its survival. Your numbers may be too high.",
		(c) => {
			c.spirit = { guide: spirit(160, 100), user: spirit(100, 130) };
		},
	],
	[
		"both over their Spirit",
		"You deal 8 % of the guide's damage and have 18 % of its survival. Both builds' numbers may be too high.",
		(c) => {
			c.spirit = { guide: spirit(160, 201), user: spirit(100, 130) };
		},
	],
];

describe("R-11-first-screen-words: headline", () => {
	test.each(HEADLINES)(
		"[R-11] %s: one short sentence on top, the exact one in How this was measured",
		(_n, headline, edit) => {
			const { md, body, above, measured } = draw(edit);
			const p = /<p class="standing">(.*?)<\/p>/.exec(above)?.[1] ?? "";
			expect(p.replace(/<\/?b>/g, "")).toBe(escapeHtml(headline));
			const inShort = md.split("\n").find((l) => l.startsWith("In short: "));
			const exact = `<p class="in-short">${escapeHtml(inShort ?? "missing")}</p>`;
			expect(measured).toContain(exact);
			expect(body.split("In short: ")).toHaveLength(2);
			expect(md).not.toContain(headline);
		},
	);

	test("[R-11] the guide's stage, by its name or, without a single short one, as the one compared", () => {
		const say = (
			dps: number | null,
			ehp: number,
			avg: boolean,
			stage: string,
		) =>
			standing(
				{
					dpsRatio: dps,
					ehpRatio: ehp,
					profile: "realistic",
					preset: "mapping",
					skill: "Spark",
				},
				{
					dpsStat: avg ? "AverageDamage" : "TotalDPS",
					mainSkill: { guide: { gem: "Spark" }, user: { gem: "Spark" } },
				},
				stage,
			);
		for (const none of ["", "A stage name that is far too long for one line"]) {
			expect(say(0.4, 0.6, true, none)).toBe(
				"Your average hit is 40 % of the average hit in the guide stage compared here and you have 60 % of its survival.",
			);
			expect(say(1, 1, true, none)).toBe(
				"Your average hit and your survival are about the same as those of the guide stage compared here.",
			);
			expect(say(0.4, 0.6, false, none)).toBe(
				"You deal 40 % of the damage in the guide stage compared here and have 60 % of its survival.",
			);
			expect(say(1, 1.5, false, none)).toBe(
				"You deal about the same damage as the guide stage compared here and have 1.5× its survival.",
			);
			expect(say(null, 0.6, false, none)).toBe(
				"You have 60 % of the survival in the guide stage compared here. Damage can't be compared.",
			);
		}
		expect(say(1, 1, true, "Act 2")).toBe(
			'Your average hit and your survival are about the same as those of the guide\'s "Act 2" stage.',
		);
		expect(say(0.4, 0.6, true, "Act 2")).toBe(
			'Your average hit is 40 % of the average hit of the guide\'s "Act 2" stage and you have 60 % of its survival.',
		);
	});

	test("[R-11] a partial guide has no headline, as it has no In short", () => {
		const { md, body } = draw((c) => {
			c.basis.guideSource = "build-file";
		});
		expect(md).not.toContain("In short: ");
		expect(body).not.toContain('class="standing"');
	});
});
