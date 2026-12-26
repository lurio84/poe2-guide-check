import { describe, expect, test } from "vitest";
import { classifyUnits } from "../../src/compare/classify.ts";
import {
	markPassiveSkills,
	passiveSkills,
	withLockedSkills,
} from "../../src/compare/passive-skills.ts";
import type {
	CompareReport,
	ConfigBasisEntry,
	Row,
	Usable,
} from "../../src/compare/types.ts";
import type { DiffUnit } from "../../src/diff/index.ts";
import type { GemFact, SkillGroupFact } from "../../src/diff/skills-types.ts";
import type { BuildFacts, NodeFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { render } from "../engine/_cards.ts";

// R-08-usable item 8 and R-11-granted: a skill that a passive of the guide grants.

const VIRTUE = 11641;
const CONCOCTION = 57141;

const gem = (
	skillId: string,
	name: string,
	support = false,
	more: Partial<GemFact> = {},
): GemFact => ({
	skillId,
	name,
	support,
	enabled: true,
	level: 20,
	corruptLevel: 0,
	quality: 0,
	...more,
});
/** The skill of a passive that is no gem (`grantedOnly`, lua/facts.lua). */
const skillOf = (skillId: string, name: string): GemFact =>
	gem(skillId, name, false, { grantedOnly: true });
const group = (source: string | null, ...gems: GemFact[]): SkillGroupFact => ({
	label: null,
	source,
	set1: true,
	set2: true,
	enabled: true,
	gems,
});
const passive = (
	id: number,
	name: string,
	ascendancy: string | null,
): NodeFact => ({
	id,
	name,
	type: "Notable",
	ascendancy,
	attribute: null,
	allocMode: 0,
	linked: [],
});
const build = (nodes: NodeFact[], ...groups: SkillGroupFact[]) =>
	({
		tree: { nodes, ascendClassName: "None" },
		skills: { groups },
		items: { jewels: [] },
	}) as unknown as BuildFacts;
/** `b` with an ascendancy, and with jewels that hold these mods. */
const as = (b: BuildFacts, ascendClassName: string, ...mods: string[]) =>
	({
		...b,
		tree: { ...b.tree, ascendClassName },
		items: { jewels: mods.map((text) => ({ nodeId: 1, item: { text } })) },
	}) as unknown as BuildFacts;

const spark = group(null, gem("SparkPlayer", "Spark"));
const barrier = group(
	`Tree:${VIRTUE}`,
	skillOf("VirtuousBarrierPlayer", "Virtuous Barrier"),
	gem("SupportClarityPlayerTwo", "Clarity II", true),
);
const virtue = passive(VIRTUE, "Essence of Virtue", "Gemling Legionnaire");
const grantedBy = {
	item: "Essence of Virtue",
	slot: "Gemling Legionnaire",
	passive: VIRTUE,
};
const locked = { until: ["Essence of Virtue"] };

describe("which guide groups a passive grants (R-08-usable item 8)", () => {
	const guide = build([virtue], spark, barrier);

	test("[R-08-usable] a player without the passive: named, and locked, with the same ascendancy or one not known", () => {
		const sameAscendancy = passive(1, "Adaptive", "Gemling Legionnaire");
		for (const nodes of [[], [sameAscendancy]])
			for (const own of ["Gemling Legionnaire", "None", ""])
				expect(passiveSkills(guide, as(build(nodes, spark), own), [])).toEqual(
					new Map([["group:2", { grantedBy, locked }]]),
				);
	});

	test("[R-08-usable] a player of another ascendancy can never have it; a Forbidden jewel gives its passives", () => {
		const lockOf = (own: string, ...mods: string[]) =>
			passiveSkills(guide, as(build([], spark), own, ...mods), []).get(
				"group:2",
			)?.locked;
		expect(lockOf("Amazon")).toEqual({
			...locked,
			only: "Gemling Legionnaire",
		});
		expect(lockOf("Amazon", "+30 to maximum Life")).toEqual({
			...locked,
			only: "Gemling Legionnaire",
		});
		expect(
			lockOf(
				"Tactician",
				"Allocates Essence of Virtue if you have the matching modifier on Forbidden Flame",
			),
		).toEqual(locked);
		const main = build([passive(VIRTUE, "Essence of Virtue", null)], barrier);
		expect(
			passiveSkills(main, as(build([], spark), "Amazon"), []).get("group:1")
				?.locked,
		).toEqual(locked);
	});

	test("[R-08-usable] a skill that an item grants too says so, whoever the player is", () => {
		const barbs = build(
			[passive(1, "Blood Barbs", "Blood Mage")],
			group("Tree:1", skillOf("ExsanguinatePlayer", "Exsanguinate")),
		);
		const lockOf = (own: string) =>
			passiveSkills(barbs, as(build([], spark), own), []).get("group:1")
				?.locked;
		const until = ["Blood Barbs"];
		expect(lockOf("Blood Mage")).toEqual({ until, orItem: true });
		expect(lockOf("Infernalist")).toEqual({
			until,
			only: "Blood Mage",
			orItem: true,
		});
	});

	test("[R-08-usable] a player who has the skill, from the passive, an item or a gem: named, not locked", () => {
		for (const source of [`Tree:${VIRTUE}`, "Item:7:Kaom's Heart", null]) {
			const own = group(
				source,
				gem("VirtuousBarrierPlayer", "Virtuous Barrier"),
			);
			expect(passiveSkills(guide, build([], spark, own), [])).toEqual(
				new Map([["group:2", { grantedBy }]]),
			);
		}
	});

	test("[R-08-usable] an ordinary gem that a passive grants (Target: Cadigan's Forge: Remnants of Kalguur) stays a gem", () => {
		const cadigan = build(
			[passive(15622, "Target: Cadigan's Forge", "Infiltrator")],
			group(
				"Tree:15622",
				gem("RemnantsOfKalguurPlayer", "Remnants of Kalguur"),
			),
		);
		expect(passiveSkills(cadigan, as(build([], spark), "Amazon"), [])).toEqual(
			new Map(),
		);
	});

	test("[R-08-usable] another option of the same passive: no rank, and no unit but the choice's own", () => {
		const acidic = build(
			[passive(CONCOCTION, "Acidic Concoction", "Pathfinder")],
			group(
				`Tree:${CONCOCTION}`,
				skillOf("AcidicConcoctionPlayer", "Acidic Concoction"),
			),
		);
		const explosive = build(
			[passive(CONCOCTION, "Explosive Concoction", "Pathfinder")],
			group(
				`Tree:${CONCOCTION}`,
				skillOf("ExplosiveConcoctionPlayer", "Explosive Concoction"),
			),
		);
		const { groups } = acidic.skills;
		const grantedBy = {
			item: "Acidic Concoction",
			slot: "Pathfinder",
			passive: CONCOCTION,
		};
		// R-08-choice: the choice has a unit and a number.
		const choice: DiffUnit = {
			kind: "passive-choice",
			nodeId: CONCOCTION,
			name: "Brew Concoction",
			guide: { effectId: 1, name: "Acidic Concoction" },
			user: { effectId: 2, name: "Explosive Concoction" },
		};
		const skills = passiveSkills(acidic, explosive, [choice]);
		expect(skills.get("group:1")).toEqual({
			grantedBy,
			locked: { until: ["Acidic Concoction"] },
		});
		expect(withLockedSkills([choice], groups, skills)).toEqual([choice]);
		const { units, unmappedRows } = classifyUnits({
			units: [choice],
			rows: markPassiveSkills(
				[row("group:1", "Acidic Concoction", { dpsPercent: 15 })],
				skills,
			),
			weaponSetMapping: "identity",
			userFlags: userFlagsFor("identity", false),
			guideGroups: groups,
			userGroups: explosive.skills.groups,
		} as Parameters<typeof classifyUnits>[0]);
		expect(units).toHaveLength(1);
		expect(unmappedRows).toEqual([]);
		// The guide's code does not say which option: there is no such unit, and PoB2 grants the skills of all.
		const unknown = passiveSkills(acidic, explosive, []);
		expect(unknown.get("group:1")).toEqual({ grantedBy });
		expect(withLockedSkills([], groups, unknown)).toEqual([]);
	});

	test("[R-08-usable] every other source stays as it is: gems, items, attacks, thorns, explosions, a passive the tree does not list", () => {
		const other = [
			null,
			"Item:3:Sol Mast",
			"Default Attack",
			"Thorns",
			"Explode",
			"Tree:999",
		].map((source) =>
			group(source, skillOf("SigilOfPowerPlayer", "Sigil of Power")),
		);
		expect(passiveSkills(build([virtue], ...other), build([]), [])).toEqual(
			new Map(),
		);
	});
});

const row = (key: string, name: string, more: Partial<Row> = {}): Row => ({
	key,
	category: "Skill gem",
	name,
	dps: 0,
	dpsPercent: 0,
	ehp: 1,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
	...more,
});

const NOTE = "it is locked until you take Essence of Virtue";
const side = { group: 1, gem: "Spark", CombinedDPS: 1, FullDPS: 0 };

/** What the report builds from the rows of a guide with Virtuous Barrier (group 2) and Comet (group 3). */
function reportOf(user: BuildFacts, rows: Row[]): CompareReport {
	const guide = build(
		[virtue],
		spark,
		barrier,
		group(null, gem("CometPlayer", "Comet")),
	);
	const { groups } = guide.skills;
	const skills = passiveSkills(guide, user, []);
	const comet: DiffUnit = {
		kind: "skill-group",
		op: "add",
		key: "CometPlayer",
		name: "Comet",
		occurrence: 1,
		guide: groups[2] as SkillGroupFact,
		user: null,
	};
	const config = {
		kind: "config",
		key: "x",
		guide: true,
		user: null,
	} as unknown as DiffUnit;
	const marked = markPassiveSkills(rows, skills);
	const { units, unmappedRows } = classifyUnits({
		units: withLockedSkills([comet, config], groups, skills),
		rows: marked,
		weaponSetMapping: "identity",
		userFlags: userFlagsFor("identity", false),
		guideGroups: groups,
		userGroups: user.skills.groups,
	} as Parameters<typeof classifyUnits>[0]);
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: side, user: side },
		dpsComparable: true,
		config: [] as ConfigBasisEntry[],
		units,
		rows: marked,
		unmappedRows,
	} as unknown as CompareReport;
}

type Summary = {
	rows: (Pick<Row, "key"> & { grantedBy?: string })[];
	zeroRows: string[];
	unmappedRows: string[];
	units: { id: string; note?: string }[];
};
const mcp = (compare: CompareReport) =>
	JSON.parse(summarize(compare, "report.json")) as Summary;

describe("a skill the player cannot have without a passive (R-08-usable item 8)", () => {
	const without = build([], spark);
	const big = () =>
		reportOf(without, [
			row("group:2", "Virtuous Barrier + Clarity II", { ehpPercent: 37.5 }),
			row("group:3", "Comet", { dpsPercent: 4 }),
		]);

	test("[R-08-usable] [R-11] no card and no rank; the Checklist says until when, and the JSON keeps the row", () => {
		const compare = big();
		const { full, md } = render(compare);
		expect(full.rankedDifferences.map((e) => e.key)).toEqual(["group:3"]);
		expect(full.topDifferences.map((e) => e.key)).toEqual(["group:3"]);
		expect(compare.rows[0]).toMatchObject({
			ehpPercent: 37.5,
			grantedBy,
			locked,
		});
		expect(compare.unmappedRows).toEqual([]);
		expect(md).toContain(
			`- skill-group (add): Virtuous Barrier — not measured: ${NOTE}\n`,
		);
		expect(md).not.toMatch(/37\.5/);
		expect(renderHtml(full, NO_ART)).toContain(NOTE);
	});

	test("[R-08-usable] the Checklist keeps its order: the locked skill comes after the skill groups", () => {
		expect(big().units.map((u) => ("name" in u ? u.name : u.kind))).toEqual([
			"Comet",
			"Virtuous Barrier",
			"config",
		]);
	});

	test("[R-08-usable] [R-12] the MCP summary has the note on the unit and no number", () => {
		const s = mcp(big());
		expect(s.rows.map((r) => r.key)).toEqual(["group:3"]);
		expect(s.unmappedRows).toEqual([]);
		expect(s.units.filter((u) => u.note === NOTE)).toHaveLength(1);
		expect(JSON.stringify(s)).not.toContain("37.5");
	});

	test("[R-08-usable] [R-11-zero] one that reads 0 % is not counted among the zeros either, and has the same note", () => {
		const compare = reportOf(without, [
			row("group:2", "Virtuous Barrier + Clarity II", { zero: true, ehp: 0 }),
			row("group:3", "Comet", { zero: true, ehp: 0 }),
		]);
		const { md } = render(compare);
		expect(md).toContain("Not shown: 1 difference measured at");
		expect(md).toContain("- Skill groups (1): Comet\n");
		expect(md).toContain(`not measured: ${NOTE}`);
		expect(mcp(compare).zeroRows).toEqual(["group:3"]);
	});
});

describe("the author typed the passive's skill in as a gem too (R-08-usable item 8)", () => {
	// S.pb pair, 2026-12-26: "Dart Traps" is no gem of Path of Building, so the typed one has no `skillId`.
	const typed = group(
		null,
		{ ...gem("", "Virtuous Barrier"), skillId: null },
		gem("SupportForkPlayer", "Fork", true),
	);
	const guide = build([virtue], spark, typed, barrier);
	const { groups } = guide.skills;
	const add = (g: SkillGroupFact, key: string, name: string): DiffUnit => ({
		kind: "skill-group",
		op: "add",
		key,
		name,
		occurrence: 1,
		guide: g,
		user: null,
	});
	const typedUnit = add(typed, "Virtuous Barrier", "Virtuous Barrier");
	const classified = (user: BuildFacts, units: DiffUnit[]) => {
		const skills = passiveSkills(guide, user, units);
		const rows = markPassiveSkills(
			[
				row("group:2", "Virtuous Barrier + Fork", { ehpPercent: 2 }),
				row("group:3", "Virtuous Barrier + Clarity II", { ehpPercent: 37.5 }),
			],
			skills,
		);
		return {
			rows,
			...classifyUnits({
				units: withLockedSkills(units, groups, skills),
				rows,
				weaponSetMapping: "identity",
				userFlags: userFlagsFor("identity", false),
				guideGroups: groups,
				userGroups: user.skills.groups,
			} as Parameters<typeof classifyUnits>[0]),
		};
	};

	test("[R-08-usable] both groups are locked, and the Checklist lists the skill once, with the passive it waits for", () => {
		const { rows, units, unmappedRows } = classified(build([], spark), [
			typedUnit,
		]);
		expect(rows.map((r) => r.locked)).toEqual([locked, locked]);
		expect(units).toHaveLength(1);
		expect(units[0]).toMatchObject({
			name: "Virtuous Barrier",
			key: "VirtuousBarrierPlayer",
			measuredBy: "none",
			note: NOTE,
		});
		expect(unmappedRows).toEqual([]);
	});

	test("[R-08-usable] a gem Path of Building knows, or one of another name, stays a gem", () => {
		for (const other of [
			group(null, gem("VirtuousBarrierGem", "Virtuous Barrier")),
			group(null, { ...gem("", "Dart Traps"), skillId: null }),
		])
			expect([
				...passiveSkills(
					build([virtue], spark, other, barrier),
					build([], spark),
					[],
				).keys(),
			]).toEqual(["group:3"]);
	});

	test("[R-08-usable] a group with another skill in it stays a gem group, whatever that one is", () => {
		for (const other of [
			gem("HeraldOfAshPlayer", "Herald of Ash"),
			{ ...gem("HeraldOfAshPlayer", "Herald of Ash"), enabled: false },
			{ ...gem("", "Dart Traps"), skillId: null },
		]) {
			const mixed = group(
				null,
				{ ...gem("", "Virtuous Barrier"), skillId: null },
				other,
			);
			const both = build([virtue], spark, mixed, barrier);
			const unit = add(mixed, "Virtuous Barrier", "Virtuous Barrier");
			const skills = passiveSkills(both, build([], spark), [unit]);
			expect([...skills.keys()]).toEqual(["group:3"]);
			expect(withLockedSkills([unit], both.skills.groups, skills)).toContain(
				unit,
			);
		}
	});

	test("[R-08-usable] a player who has the passive, or typed the same gem in: the typed group stays as it is", () => {
		const owner = build(
			[virtue],
			spark,
			group(`Tree:${VIRTUE}`, gem("VirtuousBarrierPlayer", "Virtuous Barrier")),
		);
		expect([...passiveSkills(guide, owner, []).keys()]).toEqual(["group:3"]);
		expect([
			...passiveSkills(guide, build([], spark, typed), []).keys(),
		]).toEqual(["group:3"]);
	});
});

describe("a skill of another ascendancy (R-08-usable item 8)", () => {
	test("[R-08-usable] [R-11] the note says who can have it, with a or an", () => {
		const note = (ascendancy: string, more: { orItem?: true } = {}) => {
			const skills = new Map([
				[
					"group:2",
					{
						grantedBy: { ...grantedBy, slot: ascendancy },
						locked: {
							...locked,
							...(ascendancy ? { only: ascendancy } : {}),
							...more,
						},
					},
				],
			]);
			const groups = [spark, barrier];
			const { units } = classifyUnits({
				units: withLockedSkills([], groups, skills),
				rows: [],
				weaponSetMapping: "identity",
				userFlags: userFlagsFor("identity", false),
				guideGroups: groups,
				userGroups: [],
			} as unknown as Parameters<typeof classifyUnits>[0]);
			return units.map((u) => ("note" in u ? u.note : ""));
		};
		expect(note("Gemling Legionnaire")).toEqual([
			"only a Gemling Legionnaire can have it (Essence of Virtue)",
		]);
		expect(note("Infernalist")).toEqual([
			"only an Infernalist can have it (Essence of Virtue)",
		]);
		expect(note("Infernalist", { orItem: true })).toEqual([
			"you need an item that grants it (only an Infernalist can take Essence of Virtue)",
		]);
		expect(note("", { orItem: true })).toEqual([
			"it is locked until you take Essence of Virtue or wear an item that grants it",
		]);
	});

	test("[R-08-usable] [R-11] the Checklist has it", () => {
		const { md } = render(
			reportOf(as(build([], spark), "Amazon"), [
				row("group:2", "Virtuous Barrier + Clarity II", { ehpPercent: 37.5 }),
			]),
		);
		expect(md).toContain(
			"- skill-group (add): Virtuous Barrier — not measured: only a Gemling Legionnaire can have it (Essence of Virtue)\n",
		);
		expect(md).not.toContain("locked until");
	});
});

describe("a skill the player has too (R-11-granted)", () => {
	const user = build(
		[virtue],
		spark,
		group(`Tree:${VIRTUE}`, gem("VirtuousBarrierPlayer", "Virtuous Barrier")),
	);
	const compare = reportOf(user, [
		row("group:2", "Virtuous Barrier + Clarity II", { ehpPercent: 5 }),
	]);

	test("[R-11] [R-12] it is ranked as before, and says which passive grants it", () => {
		const { full, md, card } = render(compare);
		expect(full.rankedDifferences.map((e) => e.key)).toEqual(["group:2"]);
		expect(md).toContain(
			"| granted by the guide's Essence of Virtue (Gemling Legionnaire) |",
		);
		expect(card("group:2").md).toContain(
			"Granted by: the guide's Essence of Virtue (Gemling Legionnaire); Virtuous Barrier is not a gem to socket",
		);
		expect(mcp(compare).rows[0]?.grantedBy).toBe(
			"Essence of Virtue (Gemling Legionnaire)",
		);
		expect(md).not.toContain("locked until");
	});

	test("[R-11] the panel does not send to a Checklist entry that is not there: both builds have the passive", () => {
		const page = renderHtml(render(compare).full, NO_ART);
		expect(page).toContain("This row has no entry in the Checklist.");
		expect(page).not.toContain("which has its own entry there");
	});

	test("[R-11] a passive of the main tree has no ascendancy to name", () => {
		const main: Usable = { grantedBy: { item: "Raw Power", slot: "" } };
		const { md } = render({
			...compare,
			rows: [{ ...(compare.rows[0] as Row), ...main }],
		});
		expect(md).toContain("| granted by the guide's Raw Power |");
	});
});
