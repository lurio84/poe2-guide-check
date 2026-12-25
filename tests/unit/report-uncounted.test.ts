import { describe, expect, test } from "vitest";
import type {
	AilmentDps,
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import { headlinesOf } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { decides } from "../../src/report/uncounted.ts";

// R-11m (spec/R-11.md): what the report says about lines Path of Building does not count.
const version = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};
const row = (key: string, dpsPercent: number, ehpPercent = 0): Row => ({
	key,
	category: "Item",
	name: `Name ${key}`,
	dps: dpsPercent,
	dpsPercent,
	ehp: ehpPercent,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});
const item = (name: string, uncounted: string[] = []) => ({
	name,
	rarity: "RARE",
	text: `Rarity: RARE\n${name}\nBase\nImplicits: 0`,
	...(uncounted.length > 0 ? { uncounted } : {}),
});
const worn = (
	slot: string,
	guide: string[],
	user: string[] = [],
): ClassifiedUnit => ({
	kind: "item",
	slot,
	guide: item(`Guide ${slot}`, guide),
	user: item(`Own ${slot}`, user),
	sameName: false,
	measuredBy: "compare",
	rowKeys: [`slot:${slot}`],
});
const gem = (name: string, uncounted?: string[]) => ({
	skillId: name,
	name,
	support: true,
	enabled: true,
	level: 1,
	corruptLevel: 0,
	quality: 0,
	...(uncounted ? { uncounted } : {}),
});
const support = (
	op: "add" | "remove",
	name: string,
	uncounted?: string[],
): ClassifiedUnit => ({
	kind: "support",
	op,
	groupKey: "Main",
	groupName: "Main",
	groupOccurrence: 1,
	gemKey: name,
	name,
	occurrence: 1,
	guide: op === "add" ? gem(name, uncounted) : null,
	user: op === "remove" ? gem(name, uncounted) : null,
	measuredBy: "loop",
	dpsPct: -40,
	ehpPct: 0,
	setKey: "gem-swap:a",
	note: "swap Brutality II for Practical Magic II",
	rowKeys: [],
});

const MAIN_DPS = 1000;

function reportOf(
	units: ClassifiedUnit[],
	rows: Row[] = [],
	extra: Partial<CompareReport> = {},
) {
	const main = {
		group: 1,
		gem: "Ice Shot",
		CombinedDPS: MAIN_DPS,
		FullDPS: 0,
		TotalDPS: MAIN_DPS,
	};
	const compare: CompareReport = {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
			rowsConfig: "realistic",
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: main, user: main },
		dpsComparable: true,
		config: [],
		units,
		rows,
		unmappedRows: [],
		...extra,
	};
	return buildFullReport(compare, version);
}
const MAGIC =
	"Gain 40% more Spell damage for 8 seconds on Heavy Stunning an enemy with Supported Skills";
const BOAR = "Possessed by Spirit Of The Boar";

describe("lines Path of Building does not count (R-11m)", () => {
	test('[R-11m] a gem line that could turn the loss: no verdict, and no "yours is better"', () => {
		const full = reportOf([
			support("add", "Practical Magic II", [MAGIC]),
			support("remove", "Brutality II"),
		]);
		expect(full.keepYours).toEqual([]);
		const [card] = full.noVerdict ?? [];
		expect(card?.verdict).toBe("not-counted");
		const text =
			'No verdict: Path of Building does not count "Gain 40% more Spell damage for 8 seconds on Heavy Stunning an enemy with Supported Skills" (Practical Magic II), so the guide\'s may be better than DPS -40.0 % suggests.';
		const md = renderMarkdown(full);
		expect(md).toContain("### No verdict (something is not counted)");
		expect(md).toContain(`   - ${text}\n`);
		expect(md).not.toContain("Verdict: yours is better");
		const html = renderHtml(full);
		expect(html).toContain('data-list="no-verdict"');
		expect(html).toContain('<span class="verdict-k">No verdict:</span>');
		const heads = headlinesOf(full);
		expect(heads.noVerdict).toEqual([card?.key]);
		expect(heads.cardNotes?.[card?.key as string]).toEqual([text]);
	});

	test("[R-11m] [R-17x] a line about poison, bleed or ignite decides where the player's DPS counts that one", () => {
		const verdictWith = (line: string, user: AilmentDps | undefined) =>
			reportOf([worn("Gloves", [line])], [row("slot:Gloves", -12)], {
				...(user ? { dpsAilments: { line: "WithIgniteDPS", user } } : {}),
			}).rankedDifferences[0]?.verdict;
		const more = "25% more Magnitude of Ignite inflicted with Supported Skills";
		expect(verdictWith(more, { ignite: MAIN_DPS / 2 })).toBe("not-counted");
		// Not in the DPS, another ailment's, or under the 1 % from which the report names it.
		expect(verdictWith(more, undefined)).toBe("keep-yours");
		expect(verdictWith(more, { poison: MAIN_DPS / 2 })).toBe("keep-yours");
		expect(verdictWith(more, { ignite: MAIN_DPS / 200 })).toBe("keep-yours");
		const bleed = { bleed: MAIN_DPS / 2 };
		expect(verdictWith("39% chance to Aggravate Bleeding on Hit", bleed)).toBe(
			"not-counted",
		);
		expect(verdictWith("50% reduced Magnitude of Bleeding on you", bleed)).toBe(
			"keep-yours",
		);
		expect(
			verdictWith("50% chance to Knock Back Bleeding Enemies with Hits", bleed),
		).toBe("keep-yours");
	});

	test("[R-11m] a line about something else is named and the verdict stays", () => {
		const full = reportOf(
			[worn("Gloves", [BOAR])],
			[row("slot:Gloves", -12, -3)],
		);
		expect(full.noVerdict).toBeUndefined();
		expect(full.keepYours?.[0]?.cardNotes).toEqual([
			`Not counted by Path of Building: "${BOAR}" (guide's).`,
		]);
		expect(renderMarkdown(full)).toContain(
			`   - Verdict: yours is better, keep it\n   - Not counted by Path of Building: "${BOAR}" (guide's).\n`,
		);
	});

	test("[R-11m] what the player would lose, on a card that says to adopt; the lines about damage or defence first", () => {
		const lines = [BOAR, "Critical Hits Impale", "Packleader"];
		const full = reportOf(
			[worn("Gloves", ["Freezes targets with Opening Blows"], lines)],
			[row("slot:Gloves", 12)],
		);
		expect(full.topDifferences[0]?.verdict).toBe("adopt");
		expect(full.topDifferences[0]?.cardNotes).toEqual([
			'Not counted by Path of Building: "Critical Hits Impale" (yours) and 2 more.',
		]);
	});

	test("[R-11m] nothing about a line both sides have, whatever its number, or one that costs its wearer", () => {
		const full = reportOf(
			[
				worn(
					"Gloves",
					[
						"Critical Hits Impale 2 times",
						"Lose 5% of maximum Life per second while you have a Soul",
						"Take Physical Damage equal to 10% of your maximum Life",
						"Grants Skill: Level 11 Spark",
					],
					["Critical Hits Impale 3 times"],
				),
			],
			[row("slot:Gloves", -12)],
		);
		expect(full.keepYours?.[0]?.cardNotes).toBeUndefined();
	});

	test("[R-11m] the bigger change is the one the line has to be about", () => {
		const line = "Energy Shield Recharge starts on use";
		const ofLoss = (dps: number, ehp: number) =>
			reportOf([worn("Gloves", [line])], [row("slot:Gloves", dps, ehp)]);
		expect(ofLoss(-2, -9).noVerdict?.[0]?.noVerdict).toBe(
			`No verdict: Path of Building does not count "${line}", so the guide's may be better than EHP -9.0 % suggests.`,
		);
		expect(ofLoss(-9, -2).keepYours).toHaveLength(1);
	});

	test.each([
		["DPS", -49.9, 0, true],
		["DPS", -49.96, 0, false],
		["DPS", -50, 0, false],
		["DPS", -100, -99, false],
		["EHP", 0, -49.9, true],
		["EHP", -10, -50, false],
	])(
		"[R-11m] a loss a line would have to more than double the stat to turn keeps its verdict: %s %s/%s",
		(_metric, dps, ehp, none) => {
			const line = "Critical Hits Impale while you have Energy Shield";
			const full = reportOf(
				[worn("Gloves", [BOAR, line])],
				[row("slot:Gloves", dps, ehp)],
			);
			expect(full.noVerdict?.length ?? 0).toBe(none ? 1 : 0);
			expect(full.keepYours).toHaveLength(none ? 0 : 1);
			if (none) return;
			expect(full.keepYours?.[0]?.verdict).toBe("keep-yours");
			expect(full.keepYours?.[0]?.cardNotes).toEqual([
				`Not counted by Path of Building: "${line}" (guide's) and 1 more.`,
			]);
		},
	);

	test("[R-11m] a card with no verdict takes no place in the list, and only one that would have had a place is listed", () => {
		const slots = ["Gloves", "Boots", "Helmet", "Belt", "Amulet"];
		const full = reportOf(
			slots.map((s) =>
				worn(
					s,
					s === "Boots" || s === "Amulet" ? ["Critical Hits Impale"] : [],
				),
			),
			slots.map((s, i) => row(`slot:${s}`, -20 + i)),
		);
		expect(full.keepYours?.map((e) => e.key)).toEqual([
			"slot:Gloves",
			"slot:Helmet",
			"slot:Belt",
		]);
		expect(full.noVerdict?.map((e) => e.key)).toEqual(["slot:Boots"]);
	});

	test.each([
		[MAGIC, true, false],
		["Supported Skills deal 30% more Physical Damage", true, false],
		[
			"Treat Cold Damage as though it was Physical for determining Impale Magnitude",
			true,
			false,
		],
		["Withered you inflict also increases Fire Hit Damage Taken", true, false],
		["Supported Skills create 3 additional fissures", true, false],
		[
			"Final Strike of Supported Skills can be performed twice in succession",
			true,
			false,
		],
		["Supported Skills Repeat 1 time per Seal broken", true, false],
		["Fissures Branch an additional time", true, false],
		[
			"Bow Attacks have +50% Surpassing chance to fire an additional Projectile",
			true,
			false,
		],
		[
			"Projectiles have 46% chance for an additional Projectile when Forking",
			false,
			false,
		],
		["Supported Skills have twice as many Cooldown Uses", false, false],
		["When you gain Combo, gain an additional Combo", false, false],
		["10% chance to create an additional Remnant", false, false],
		["Energy Shield Recharge starts on use", false, true],
		[
			"Bonded: Damage of Enemies Hitting you is Unlucky if your Runic Ward has been damaged Recently",
			false,
			true,
		],
		["+1% Chance to Block per Undead Minion", false, true],
		[
			"Enemy Hits have 20% chance to treat all your Resistances as being 90% while a Supported Skill is active",
			false,
			true,
		],
		["10% increased Quantity of Gold Dropped by Slain Enemies", false, false],
		["Leech 5% of Physical Attack Damage as Life", false, false],
		[
			"Inflict Anaemia on Hit, increasing additional Life Loss from Corrupted Blood by 3%",
			false,
			false,
		],
		[
			"Supported Skill inflicts 5 Critical Weakness on Hit against Enemies on Full Life",
			true,
			false,
		],
		["Break Armour equal to 10% of Physical Damage dealt", false, false],
		[
			"Poison applied by supported Skills also Breaks Armour equal to 30% of Poison damage",
			false,
			false,
		],
		["Breaks 200 Armour on Hit", false, false],
		["Critical Hits Break 50% increased Armour", false, false],
		[
			"Fully Breaking Armour with Supported Skills causes affected targets to permanently take 5% increased Physical Damage, up to 20%",
			true,
			false,
		],
		["10% of Physical Damage prevented Recouped as Life", false, false],
		["Supported Skills deal 20% less Damage", false, false],
		["20% increased Pin Duration", false, false],
		// Only a drawback or a limit.
		[
			"You are Dazed for 5 seconds on Critically Striking with Supported Skill",
			false,
			false,
		],
		["Supported Skills can only Damage Low Life Enemies", false, false],
		[
			"Supported Skills only roll the minimum or maximum Damage value for Lightning Damage",
			false,
			false,
		],
		["Can only use a Normal Body Armour", false, false],
		[
			"4 seconds after being Damaged by an Enemy Hit, take Damage equal to 100% of that Hit's Damage",
			false,
			false,
		],
		[
			"Deals 25% of current Mana as Chaos Damage to you when Effect ends",
			false,
			false,
		],
		[
			"Lightning damage from Hits does not Contribute to Shock Chance",
			false,
			false,
		],
		[
			"20% increased Movement Speed Penalty from using Skills while moving",
			false,
			false,
		],
		["Movement Speed bonus from Sprinting is halved", false, false],
		[
			"5% increased Skill Speed while in Storm Skills you use yourself",
			true,
			false,
		],
		[BOAR, false, false],
		// about the enemy, so no EHP: the four lines of the 172 stored reports whose class changed
		[
			"Creates Ignited Ground for 4 seconds when used, Igniting enemies as though dealing Fire damage equal to 500% of your maximum Life",
			true,
			false,
		],
		[
			"Enemies in your Storms have -23% to all Elemental Resistances",
			false,
			false,
		],
		["Enemies you Fully Armour Break are Maimed", false, false],
		[
			"Minions Ignite Enemies within a radius of 2.5 metres as though dealt Base Fire Damage equal to 20% of Minion's Maximum Life",
			true,
			false,
		],
		// about hits on you: still EHP
		["20% chance for Damage of Enemies Hitting you to be Unlucky", false, true],
	])("[R-11m] %s: decides DPS %s, EHP %s", (line, dps, ehp) => {
		expect([decides(line, "dps"), decides(line, "ehp")]).toEqual([dps, ehp]);
	});
});
