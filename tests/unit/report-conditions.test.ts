import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import {
	headlinesOf,
	reportFactsOf,
	summarize,
} from "../../src/mcp/summary.ts";
import {
	parseConditionSource,
	uncountedConditions,
	uncountedText,
} from "../../src/report/conditions.ts";
import { type Card, remarks, render } from "../engine/_cards.ts";

// R-11-condition (spec/R-11.md): a condition the Realistic profile took from a build says from what.

type Rule = [key: string, status: "enabled" | "review", source: string];

const rows = (rules: Rule[]) =>
	rules.map(([key, status, source]) => ({ key, status, source, class: 1 }));

const configRow = (key: string, dpsPercent: number, ehpPercent = 0) => ({
	key: `config:${key}`,
	category: "Config",
	name: `Option ${key}?  (${dpsPercent + ehpPercent < 0 ? "Yes -> (not set)" : "(not set) -> Yes"})`,
	dps: 1,
	dpsPercent,
	ehp: 0,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const report = (
	guide: Rule[],
	user: Rule[],
	over: Record<string, unknown> = {},
) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
			user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
		},
		dpsComparable: true,
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		realisticConfig: {
			guide: { rows: rows(guide) },
			user: { rows: rows(user) },
		},
		...over,
	}) as unknown as CompareReport;

const charm = {
	kind: "item",
	slot: "Charm 3",
	guide: { name: "The Fall of the Axe", rarity: "UNIQUE", text: "x" },
	user: { name: "Amethyst Charm", rarity: "MAGIC", text: "y" },
	measuredBy: "compare",
	rowKeys: ["slot:Charm 3"],
} as unknown as ClassifiedUnit;
const roar = {
	kind: "skill-group",
	op: "remove",
	key: "FerociousRoarPlayer",
	name: "Ferocious Roar",
	occurrence: 1,
	guide: null,
	user: { enabled: true, gems: [{ name: "Ferocious Roar", enabled: true }] },
	measuredBy: "loop",
	dpsPct: -7.4,
	ehpPct: -3.4,
} as unknown as ClassifiedUnit;

const verdict = (c: Card) =>
	c.md.find((l) => l.startsWith("Verdict: "))?.slice(9);

describe("R-11j: a source the other build has too is no advice", () => {
	const both = (guide: Rule[], user: Rule[], inBoth: string[], row: unknown) =>
		render(
			report(guide, user, {
				rows: [row],
				realisticConfig: {
					guide: { rows: rows(guide) },
					user: { rows: rows(user) },
					inBoth,
				},
			}),
		).card("config:conditionEnemyShocked");
	const shock = (pct: number, names: string): Rule => [
		"conditionEnemyShocked",
		pct >= 50 ? "enabled" : "review",
		`Shock uptime ${pct} % from ${names}`,
	];
	const GET = "To get it:";
	const COST = "Not the whole cost:";
	const has = (c: Card, text: string) =>
		c.md.some((l) => l.includes(text)) || c.html.includes(text);

	test("[R-11j] no 'To get it' for a gem the player already has; the verdict still says why", () => {
		const row = configRow("conditionEnemyShocked", 20);
		const [g, u] = [[shock(100, "Orb of Storms")], [shock(0, "Orb of Storms")]];
		const card = both(g, u, ["Orb of Storms"], row);
		expect(has(card, GET)).toBe(false);
		expect(verdict(card)).toBe(
			"not a setting to tick. The guide gets this from Orb of Storms (shock uptime 100 %); your build does not keep it up (shock uptime 0 %)",
		);
		expect(has(both(g, u, [], row), GET)).toBe(true);
	});

	test("[R-11j] a name that ends in brackets, and an item with its skill in brackets", () => {
		const row = configRow("conditionEnemyShocked", 20);
		for (const [source, held] of [
			["Living Bolt (Spell)", "Living Bolt (Spell)"],
			["Blackheart (Rend)", "Blackheart"],
			["Blackheart (Living Bolt (Spell))", "Blackheart"],
		] as const) {
			const [g, u] = [[shock(100, source)], [shock(20, source)]];
			expect(has(both(g, u, [held], row), GET), source).toBe(false);
			expect(has(both(g, u, [], row), GET), source).toBe(true);
		}
	});

	test("[R-11j] no 'Not the whole cost' for a gem the guide has too; the rest are named", () => {
		const row = configRow("conditionEnemyShocked", -20);
		const user: Rule[] = [
			[
				"conditionEnemyShocked",
				"enabled",
				"Shock from Orb of Storms, Storm Wave",
			],
		];
		expect(
			has(both([], user, ["Orb of Storms", "Storm Wave"], row), COST),
		).toBe(false);
		expect(
			has(
				both([], user, ["Orb of Storms"], row),
				`${COST} this is the condition alone; without Storm Wave you also lose what it does itself`,
			),
		).toBe(true);
	});
});

describe("R-11-condition: a source both builds have, which gives the condition to one", () => {
	const KEY = "conditionEnemyChilled";
	const say = (source: string, inBoth: string[], side: "guide" | "user") => {
		const own: Rule[] = [[KEY, "enabled", source]];
		return verdict(
			render(
				report([], [], {
					rows: [configRow(KEY, side === "guide" ? 20 : -20)],
					realisticConfig: {
						guide: { rows: rows(side === "guide" ? own : []) },
						user: { rows: rows(side === "user" ? own : []) },
						inBoth,
					},
				}),
			).card(`config:${KEY}`),
		);
	};

	test("[R-11] the other build has it too: said so, not 'no source found'", () => {
		expect(say("Chill uptime 100 % from Ice Shot", ["Ice Shot"], "user")).toBe(
			"keep it. Your build gets this from Ice Shot (chill uptime 100 %); the guide has Ice Shot too, but does not get this from it",
		);
		expect(say("Critical strikes from Spark", ["Spark"], "guide")).toBe(
			"not a setting to tick. The guide gets this from Spark; your build has Spark too, but does not get this from it",
		);
	});

	test("[R-11] only the sources it has too are named, an item without the skill in brackets", () => {
		expect(
			say(
				"Critical strikes from Devour, Gale Force, Spark",
				["Devour", "Spark"],
				"guide",
			),
		).toMatch(
			/; your build has Devour and Spark too, but does not get this from them$/,
		);
		expect(
			say("Intimidate from Blackheart (Rend)", ["Blackheart"], "user"),
		).toMatch(/; the guide has Blackheart too, but does not get this from it$/);
		expect(say("Chill uptime 100 % from Ice Shot", [], "user")).toMatch(
			/; no source found in the guide$/,
		);
	});
});

describe("R-11-condition: where a condition comes from", () => {
	test("[R-11] the guide's item gives it: name and slot, not a box to tick; the item's 0 % says what it leaves out", () => {
		const out = render(
			report(
				[["buffOnslaught", "enabled", "Onslaught from The Fall of the Axe"]],
				[],
				{
					units: [charm],
					rows: [
						configRow("buffOnslaught", 14.6),
						{
							...configRow("x", 0),
							key: "slot:Charm 3",
							category: "Item",
							name: "The Fall of the Axe, Silver Charm, Charm 3",
							zero: true,
						},
					],
				},
			),
		);
		const card = out.card("config:buffOnslaught");
		const text =
			"not a setting to tick. The guide gets this from The Fall of the Axe (Charm 3); no source found in your build";
		expect(verdict(card)).toBe(text);
		expect(card.html).toContain(text);
		expect(card.md.join("\n")).toContain(
			'To get it: equip The Fall of the Axe. Its own +0.0 % leaves this effect out; it is in the "Not shown" list under Ranked differences',
		);
		expect(out.md).toContain(
			"The Fall of the Axe, Silver Charm, Charm 3 (without Onslaught, which the guide's version gives)",
		);
		expect(out.page).toContain(
			"Conditions the numbers depend on: each card says where yours or the guide's comes from.",
		);
	});

	test("[R-11] [R-12] your gem gives it: keep it, not the whole cost, and the gem's own row says so too", () => {
		const compare = report(
			[
				[
					"conditionEnemyArmourBroken",
					"review",
					"Armour Break from an unlisted source (CanArmourBreak)",
				],
			],
			[
				[
					"conditionEnemyArmourBroken",
					"enabled",
					"Armour Break from Ferocious Roar",
				],
			],
			{ units: [roar], rows: [configRow("conditionEnemyArmourBroken", -29.9)] },
		);
		const out = render(compare);
		const card = out.card("config:conditionEnemyArmourBroken");
		const text =
			"keep it. Your build gets this from Ferocious Roar; for the guide the tool could not confirm it (Armour Break from a source it does not know)";
		expect(verdict(card)).toBe(text);
		expect(card.md.join("\n")).toContain(
			"Not the whole cost: this is the condition alone; without Ferocious Roar you also lose what it does itself",
		);
		const gem = out.card("loop:skill-group (remove): Ferocious Roar");
		expect(remarks(gem)).toContain(
			'Not counted: Armour Break, which you get from yours; see "Conditions and PoB settings"',
		);
		expect(out.md).toContain(
			"loop (DPS -7.4 %, EHP -3.4 %), without Armour Break, which you get from yours |",
		);
		const mcp = JSON.parse(
			summarize(compare, "r.json", {
				headlines: headlinesOf(out.full),
				...reportFactsOf(out.full),
			}),
		);
		expect(mcp.rows[0].condition).toBe(text);
		expect(mcp.loopRows[0].notCounted).toBe(
			"Armour Break, which you get from yours",
		);
	});

	const ARMOUR: Rule = [
		"conditionEnemyArmourBroken",
		"enabled",
		"Armour Break from Ferocious Roar",
	];
	const SAND: Rule = [ARMOUR[0], "enabled", "Armour Break from Eroding Sands"];
	const STAYS =
		"the number assumes the enemy's Armour is still Broken without it";

	test("[R-11] [R-12] both builds meet it: the gem that gives it to you still says what its number assumes", () => {
		const compare = report([SAND], [ARMOUR], { units: [roar] });
		const out = render(compare);
		const gem = out.card("loop:skill-group (remove): Ferocious Roar");
		expect(remarks(gem)).toContain(
			`Not counted: Armour Break, which you get from yours; ${STAYS}`,
		);
		expect(out.md).not.toContain("Conditions and PoB settings");
		expect(out.md).toContain(
			`loop (DPS -7.4 %, EHP -3.4 %), without Armour Break, which you get from yours; ${STAYS} |`,
		);
		const mcp = JSON.parse(
			summarize(compare, "r.json", {
				headlines: headlinesOf(out.full),
				...reportFactsOf(out.full),
			}),
		);
		expect(mcp.loopRows[0].notCounted).toBe(
			`Armour Break, which you get from yours; ${STAYS}`,
		);

		const zero = { ...roar, dpsPct: 0, ehpPct: 0 };
		expect(render(report([SAND], [ARMOUR], { units: [zero] })).md).toContain(
			`Ferocious Roar (only yours) (without Armour Break, which you get from yours; ${STAYS})`,
		);
	});

	test("[R-11] both builds meet it: nothing to say when you keep another source, or the change brings the guide's", () => {
		const other: Rule = [
			ARMOUR[0],
			"enabled",
			"Armour Break from Ferocious Roar, Resonating Shield",
		];
		const swap = {
			...roar,
			op: "replace",
			guide: {
				enabled: true,
				gems: [{ name: "Eroding Sands", enabled: true }],
			},
		};
		const warcry = (name: string): Rule => [
			"conditionUsedWarcryRecently",
			"enabled",
			`Used a Warcry Recently (${name})`,
		];
		for (const compare of [
			report([SAND], [other], { units: [roar] }),
			report([SAND], [ARMOUR], { units: [swap] }),
			// Any other condition of both builds: the report does not know what it is worth.
			report([warcry("Infernal Cry")], [warcry("Ferocious Roar")], {
				units: [roar],
			}),
		])
			expect(render(compare).md).not.toContain("which you get from yours");
	});

	test("[R-11] both builds keep it up: nothing to say when the skill the row names goes, another may keep it up", () => {
		const chill = (name: string): Rule => [
			"conditionEnemyChilled",
			"enabled",
			`Chill uptime 100 % from ${name}`,
		];
		expect(
			render(
				report([chill("Ice Shot")], [chill("Ferocious Roar")], {
					units: [roar],
				}),
			).md,
		).not.toContain("which you get from yours");
	});

	test("[R-11] only you keep it up: the note holds only if no other skill of yours does", () => {
		const uptime = (what: string, pct: number): Rule => [
			`conditionEnemy${what}ed`,
			"enabled",
			`${what} uptime ${pct} % from Ferocious Roar`,
		];
		const notes = (user: Rule[]) => {
			const out = render(
				report([], user, {
					units: [roar],
					rows: user.map(([key]) => configRow(key, -20)),
				}),
			);
			return remarks(out.card("loop:skill-group (remove): Ferocious Roar"));
		};
		const where = '; see "Conditions and PoB settings"';
		expect(notes([uptime("Chill", 100)])).toContain(
			`Not counted: you may lose Chill, if none of your other skills gives it${where}`,
		);
		expect(notes([uptime("Chill", 100), uptime("Shock", 90)])).toContain(
			`Not counted: you may lose Chill and Shock, if none of your other skills gives them${where}`,
		);
		expect(notes([uptime("Chill", 100), ARMOUR])).toContain(
			`Not counted: you may lose Chill, if none of your other skills gives it; Armour Break, which you get from yours${where}`,
		);
	});

	test("[R-11] none, one, two or three conditions, of one side or of both", () => {
		const give = (from: string, ...whats: string[]): Rule[] =>
			whats.map((what) => [
				`condition${what}`,
				"enabled",
				`${what} from ${from}`,
			]);
		const keepUp = (...whats: string[]): Rule[] =>
			whats.map((what) => [
				`condition${what}`,
				"enabled",
				`${what} uptime 100 % from Ferocious Roar`,
			]);
		const say = (guide: Rule[], user: Rule[]) => {
			const u = uncountedConditions(
				[charm, roar],
				[...guide, ...user].map(([key]) => `config:${key}`),
				report(guide, user, { units: [charm, roar] }),
			);
			return u && [u.uncounted, uncountedText(u)];
		};
		const both = (text: string) => [text, text];
		const [axe, own] = ["The Fall of the Axe", "Ferocious Roar"];
		expect(say([], [])).toBeUndefined();
		expect(say(give(axe, "A"), [])).toEqual(
			both("A, which the guide's version gives"),
		);
		expect(say(give(axe, "A", "B"), [])).toEqual(
			both("A and B, which the guide's version gives"),
		);
		expect(say(give(axe, "A", "B", "C"), [])).toEqual(
			both("A, B and C, which the guide's version gives"),
		);
		expect(say([], give(own, "D"))).toEqual(
			both("D, which you get from yours"),
		);
		expect(say([], give(own, "D", "E", "F"))).toEqual(
			both("D, E and F, which you get from yours"),
		);
		expect(say(give(axe, "A"), give(own, "D", "E"))).toEqual(
			both(
				"A, which the guide's version gives; D and E, which you get from yours",
			),
		);
		// "without you may lose Chill" would be no sentence: there it is named alone.
		expect(say([], keepUp("G"))).toEqual([
			"you may lose G, if none of your other skills gives it",
			"G, if none of your other skills gives it",
		]);
		expect(
			say(give(axe, "A"), [...keepUp("G", "H"), ...give(own, "D")]),
		).toEqual([
			"A, which the guide's version gives; you may lose G and H, if none of your other skills gives them; D, which you get from yours",
			"A, which the guide's version gives; G and H, if none of your other skills gives them; D, which you get from yours",
		]);
	});

	test("[R-11] an uptime on both sides gives both numbers and does not promise that the gem is enough", () => {
		const card = render(
			report(
				[
					[
						"conditionEnemyShocked",
						"enabled",
						"Shock uptime 100 % from Orb of Storms",
					],
				],
				[["conditionEnemyShocked", "review", "Shock uptime 0 % from Spark"]],
				{ rows: [configRow("conditionEnemyShocked", 20)] },
			),
		).card("config:conditionEnemyShocked");
		expect(verdict(card)).toBe(
			"not a setting to tick. The guide gets this from Orb of Storms (shock uptime 100 %); your build does not keep it up (shock uptime 0 %)",
		);
		expect(card.md.join("\n")).toContain(
			"To get it: Orb of Storms may not be enough on your build; the uptime depends on the rest of it.",
		);
	});

	test("[R-09x] one build poisons only enemies that are not Poisoned: the entry says so, and gives no advice", () => {
		const key = "conditionEnemyPoisoned";
		const on: Rule = [key, "enabled", "Poison uptime 100 % from Decompose"];
		const off: Rule = [
			key,
			"review",
			"Poison uptime 100 % from Thrashing Vines, but left off: ticking it lowers this build's own poison uptime to 0 %",
		];
		const guideOff = render(
			report([off], [on], { rows: [configRow(key, -8)] }),
		).card(`config:${key}`);
		expect(verdict(guideOff)).toBe(
			"keep it. Your build gets this from Decompose (poison uptime 100 %); the guide's own poison works only on enemies that are not Poisoned",
		);
		const youOff = render(
			report([on], [off], { rows: [configRow(key, -8)] }),
		).card(`config:${key}`);
		expect(verdict(youOff)).toBe(
			"not a setting to tick. The guide gets this from Decompose (poison uptime 100 %); your build's own poison works only on enemies that are not Poisoned",
		);
		expect(youOff.md.join("\n")).not.toContain("To get it");
		// First Sting and a poison of its own: only a part needs an enemy that is not Poisoned.
		for (const left of ["uptime to 77 %", "chance to 76 %"]) {
			const some: Rule = [key, "review", off[2].replace("uptime to 0 %", left)];
			const { md } = render(
				report([some], [on], { rows: [configRow(key, -8)] }),
			).card(`config:${key}`);
			expect(md.join("\n")).toContain(
				"part of the guide's own poison works only on enemies that are not Poisoned",
			);
		}
	});

	test("[R-11] a review row that is a sentence loses its full stop inside the brackets", () => {
		const only =
			"Mark for Death II makes Armour Break stronger but does not break Armour itself, and no skill or item that does was found";
		const card = render(
			report([[ARMOUR[0], "review", `${only}.`]], [ARMOUR], {
				rows: [configRow(ARMOUR[0], -29.9)],
			}),
		).card(`config:${ARMOUR[0]}`);
		expect(verdict(card)).toBe(
			`keep it. Your build gets this from Ferocious Roar; for the guide the tool could not confirm it (${only})`,
		);
	});

	test("[R-11] Full Life is Chaos Inoculation's, whose row already counts it; a property names itself", () => {
		const out = render(
			report(
				[["conditionFullLife", "enabled", "Full Life (FullLife)"]],
				[["conditionHaveEnergyShield", "enabled", "Energy Shield"]],
				{
					rows: [
						configRow("conditionFullLife", 8.6),
						configRow("conditionHaveEnergyShield", 0, -5.8),
					],
				},
			),
		);
		const life = out.card("config:conditionFullLife");
		expect(verdict(life)).toContain(
			"The guide gets this from Chaos Inoculation;",
		);
		expect(life.md.join("\n")).toContain(
			"Same change: the row of Chaos Inoculation already counts this",
		);
		expect(verdict(out.card("config:conditionHaveEnergyShield"))).toBe(
			"keep it. Your build meets it (Energy Shield); the guide does not",
		);
	});

	test("[R-11] both builds meet it, or neither does: no source is claimed", () => {
		const rules: Rule[] = [
			["multiplierRage", "enabled", "Rage generation (CanGainRage)"],
		];
		const both = render(
			report(rules, rules, { rows: [configRow("multiplierRage", 3)] }),
		).card("config:multiplierRage");
		expect(verdict(both)).toBe(
			"not a setting to change. Both builds meet this condition, with a different value",
		);
		const saved = render(
			report([], [], {
				realisticConfig: undefined,
				rows: [configRow("multiplierRage", 3)],
			}),
		);
		expect(verdict(saved.card("config:multiplierRage"))).toBe(
			"a PoB config setting, not a build difference: check your PoB config",
		);
		expect(saved.page).toContain(
			"A setting to check in PoB, not a build difference.",
		);
	});

	test("[R-11] the rule texts are read whole: names in a list, in parentheses, after a support", () => {
		const of = (key: string, text: string) => parseConditionSource(key, text);
		expect(
			of("x", "Used a Warcry Recently (Ferocious Roar, Infernal Cry)"),
		).toMatchObject({
			what: "Used a Warcry Recently",
			names: ["Ferocious Roar", "Infernal Cry"],
		});
		expect(of("x", "Lifetap from Atalui's Bloodletting support").names).toEqual(
			["Atalui's Bloodletting"],
		);
		expect(of("x", "Rage generation (CanGainRage)")).toEqual({
			what: "Rage generation",
			names: [],
			plain: "Rage generation",
		});
		expect(
			of("x", "Armour Break from an unlisted source (CanArmourBreak)").names,
		).toEqual([]);
	});
});

describe("R-11-condition: where to find the own change of what gives it", () => {
	const onslaught: Rule = [
		"buffOnslaught",
		"enabled",
		"Onslaught from The Fall of the Axe",
	];
	const charmRow = (dpsPercent: number) => ({
		...configRow("x", dpsPercent),
		key: "slot:Charm 3",
		category: "Item",
		name: "The Fall of the Axe, Silver Charm, Charm 3",
		zero: dpsPercent === 0,
	});
	const toGet = (units: unknown[], rows: unknown[], rule = onslaught) =>
		remarks(
			render(
				report([rule], [], {
					units,
					rows: [configRow(rule[0], 14.6), ...rows],
				}),
			).card(`config:${rule[0]}`),
		).join("\n");

	test("[R-11-condition] a ranked row is named as such", () => {
		expect(toGet([charm], [charmRow(3)])).toContain(
			"To get it: equip The Fall of the Axe. Its own row in Ranked differences leaves this effect out",
		);
	});

	test("[R-11-condition] no ranked row: the Not shown list is named", () => {
		expect(toGet([charm], [charmRow(0)])).toContain(
			'To get it: equip The Fall of the Axe. Its own +0.0 % leaves this effect out; it is in the "Not shown" list under Ranked differences',
		);
	});

	test("[R-11-condition] not measured: no place is named", () => {
		const unplaced = {
			...charm,
			unplaced: "no-charm-slots",
			measuredBy: "none",
			rowKeys: undefined,
		};
		expect(toGet([unplaced], [])).toContain(
			"To get it: equip The Fall of the Axe. It was not measured: you have no charm slots",
		);
	});

	test("[R-11-condition] a guide charm with no place was not measured: it would replace one of yours", () => {
		const unplaced = {
			...charm,
			unplaced: "guide-charm-limit",
			measuredBy: "none",
			rowKeys: undefined,
		};
		expect(toGet([unplaced], [])).toContain(
			"To get it: equip The Fall of the Axe. It was not measured: you have no charm slot left for it, so it would have to replace one of yours",
		);
	});

	test("[R-11-condition] a support that Not shown lists under its group's first gem is found by it", () => {
		expect(
			toGet(
				[],
				[
					{
						...configRow("x", 0),
						key: "group:7",
						category: "Skill gem",
						name: "Sandblast + Eroding Sands",
						zero: true,
					},
				],
				[
					"conditionEnemyArmourBroken",
					"enabled",
					"Armour Break from Eroding Sands",
				],
			),
		).toContain(
			'To get it: use Eroding Sands. Its own +0.0 % leaves this effect out; it is in the "Not shown" list under Ranked differences (Eroding Sands is listed as Sandblast)',
		);
	});
});
