import { describe, expect, test } from "vitest";
import { diffSkills } from "../../src/diff/skills.ts";
import type {
	GemFact,
	SkillGroupFact,
	SkillsFacts,
} from "../../src/diff/skills-types.ts";

// R-07 skills part (units 6, 7, 8) on synthetic facts (no engine). Contract: contracts/R-07-skills.md.

const act = (skillId: string, o: Partial<GemFact> = {}): GemFact => ({
	skillId,
	name: skillId.replace("Player", ""),
	support: false,
	enabled: true,
	level: 20,
	corruptLevel: 0,
	quality: 0,
	...o,
});
const sup = (skillId: string, o: Partial<GemFact> = {}): GemFact => ({
	skillId,
	name: skillId.replace("Support", "").replace("Player", ""),
	support: true,
	enabled: true,
	level: 1,
	corruptLevel: 0,
	quality: 0,
	...o,
});
const grp = (
	gems: GemFact[],
	o: Partial<SkillGroupFact> = {},
): SkillGroupFact => ({
	label: null,
	source: null,
	set1: true,
	set2: true,
	enabled: true,
	gems,
	...o,
});
const facts = (...groups: SkillGroupFact[]): SkillsFacts => ({ groups });

type Loose = {
	kind: string;
	op?: string;
	key?: string;
	gemKey?: string;
	groupKey?: string | null;
};
const loose = (u: unknown) => u as Loose;

describe("skill diff on synthetic facts (R-07)", () => {
	test("[R-07] identical skill sets give no units; a wholly missing group is one unit that carries the group", () => {
		const frost = grp([act("FrostboltPlayer"), sup("SupportZenithPlayer")]);
		const wall = grp([act("FrostWallPlayer"), sup("SupportGlacierPlayer")]);
		const user = facts(frost);
		expect(diffSkills(user, user)).toEqual([]);
		expect(diffSkills(facts(frost, wall), user)).toEqual([
			{
				kind: "skill-group",
				op: "add",
				key: "FrostWallPlayer",
				name: "FrostWall",
				occurrence: 1,
				guide: wall,
				user: null,
			},
		]);
		expect(diffSkills(user, facts(frost, wall))).toEqual([
			{
				kind: "skill-group",
				op: "remove",
				key: "FrostWallPlayer",
				name: "FrostWall",
				occurrence: 1,
				guide: null,
				user: wall,
			},
		]);
	});

	test("[R-07] groups are matched by key, not by position or by their supports", () => {
		const a = grp([act("FrostboltPlayer"), sup("SupportZenithPlayer")]);
		const b = grp([act("FrostWallPlayer"), sup("SupportGlacierPlayer")]);
		expect(diffSkills(facts(a, b), facts(b, a))).toEqual([]);
	});

	test("[R-07] same-key groups pair by gem overlap (ties in socket-group order); extras on either side are add/remove units", () => {
		const t1 = grp([act("SpearThrowPlayer"), sup("SupportEmbitterPlayer")]);
		const t2 = grp([act("SpearThrowPlayer")]);
		const t3 = grp([act("SpearThrowPlayer"), sup("SupportAmbushPlayer")]);
		expect(diffSkills(facts(t1, t2, t3), facts(t1))).toEqual([
			{
				kind: "skill-group",
				op: "add",
				key: "SpearThrowPlayer",
				name: "SpearThrow",
				occurrence: 2,
				guide: t2,
				user: null,
			},
			{
				kind: "skill-group",
				op: "add",
				key: "SpearThrowPlayer",
				name: "SpearThrow",
				occurrence: 3,
				guide: t3,
				user: null,
			},
		]);
		// Second copy pairs with the second copy: t3 (guide) vs t2 (user) differ by one support.
		const d = diffSkills(facts(t1, t3), facts(t1, t2));
		expect(d).toHaveLength(1);
		expect(d[0]).toMatchObject({
			kind: "support",
			op: "add",
			groupKey: "SpearThrowPlayer",
			groupOccurrence: 2,
			gemKey: "SupportAmbushPlayer",
		});
	});

	test("[R-07] same-key groups pair by gem overlap, so the result does not depend on group order", () => {
		const meta = act("MetaCastOnCritPlayer");
		const g1 = grp([meta, act("LightningWarpPlayer"), sup("SupportAPlayer")]);
		const g2 = grp([meta, act("BallLightningPlayer"), sup("SupportBPlayer")]);
		const u1 = grp([
			meta,
			act("BallLightningPlayer"),
			sup("SupportBPlayer"),
			sup("SupportCPlayer"),
		]);
		const u2 = grp([
			meta,
			act("LightningWarpPlayer"),
			sup("SupportAPlayer"),
			sup("SupportDPlayer"),
		]);
		// Occurrence numbers follow the user's order, so compare units without them.
		const norm = (d: unknown[]) =>
			d
				.map((u) => {
					const x = u as Loose;
					return JSON.stringify([x.kind, x.op, x.groupKey, x.gemKey]);
				})
				.sort();
		const base = diffSkills(facts(g1, g2), facts(u1, u2));
		// True counterparts pair (g2-u1, g1-u2): only the two extra supports differ.
		expect(base.map((u) => [loose(u).op, loose(u).gemKey])).toEqual([
			["remove", "SupportCPlayer"],
			["remove", "SupportDPlayer"],
		]);
		expect(
			base.map((u) => (u as { groupOccurrence: number }).groupOccurrence),
		).toEqual([1, 2]);
		for (const [g, u] of [
			[facts(g2, g1), facts(u1, u2)] as const,
			[facts(g1, g2), facts(u2, u1)] as const,
			[facts(g2, g1), facts(u2, u1)] as const,
		]) {
			expect(norm(diffSkills(g, u))).toEqual(norm(base));
		}
	});

	test("[R-07] when every candidate pair has the same gem overlap, same-key groups pair in socket-group order", () => {
		const meta = act("MetaCastOnCritPlayer");
		const guide = facts(
			grp([meta, sup("SupportXPlayer")]),
			grp([meta, sup("SupportYPlayer")]),
		);
		const user = facts(
			grp([meta, sup("SupportZPlayer")]),
			grp([meta, sup("SupportWPlayer")]),
		);
		const d = diffSkills(guide, user);
		expect(
			d.map((u) => [
				loose(u).op,
				(u as { groupOccurrence: number }).groupOccurrence,
				loose(u).gemKey,
			]),
		).toEqual([
			["remove", 1, "SupportZPlayer"],
			["add", 1, "SupportXPlayer"],
			["remove", 2, "SupportWPlayer"],
			["add", 2, "SupportYPlayer"],
		]);
	});

	test("[R-07] a support only on one side is one unit: add when the guide has it, remove when only the user has it", () => {
		const user = facts(
			grp([
				act("FrostboltPlayer"),
				sup("SupportZenithPlayer"),
				sup("SupportColdPenetrationPlayer"),
			]),
		);
		const guide = facts(
			grp([
				act("FrostboltPlayer"),
				sup("SupportZenithPlayer"),
				sup("SupportDeliberationPlayer"),
			]),
		);
		expect(diffSkills(guide, user)).toEqual([
			{
				kind: "support",
				op: "remove",
				groupKey: "FrostboltPlayer",
				groupName: "Frostbolt",
				groupOccurrence: 1,
				gemKey: "SupportColdPenetrationPlayer",
				name: "ColdPenetration",
				occurrence: 1,
				guide: null,
				user: sup("SupportColdPenetrationPlayer"),
			},
			{
				kind: "support",
				op: "add",
				groupKey: "FrostboltPlayer",
				groupName: "Frostbolt",
				groupOccurrence: 1,
				gemKey: "SupportDeliberationPlayer",
				name: "Deliberation",
				occurrence: 1,
				guide: sup("SupportDeliberationPlayer"),
				user: null,
			},
		]);
	});

	test("[R-07] a support moved between groups is an add in the group that gained it and a remove in the group that lost it", () => {
		const frostG = grp([act("FrostboltPlayer")]);
		const wallG = grp([act("FrostWallPlayer"), sup("SupportClarityPlayer")]);
		const frostU = grp([act("FrostboltPlayer"), sup("SupportClarityPlayer")]);
		const wallU = grp([act("FrostWallPlayer")]);
		// User group order: Frostbolt, then Frost Wall.
		const d = diffSkills(facts(frostG, wallG), facts(frostU, wallU));
		expect(d.map((u) => [u.kind, loose(u).op, loose(u).groupKey])).toEqual([
			["support", "remove", "FrostboltPlayer"],
			["support", "add", "FrostWallPlayer"],
		]);
	});

	test("[R-07] duplicate gems in a group pair in list order; the extra copy is one unit with its occurrence", () => {
		const one = grp([act("FrostboltPlayer"), sup("SupportZenithPlayer")]);
		const two = grp([
			act("FrostboltPlayer"),
			sup("SupportZenithPlayer"),
			sup("SupportZenithPlayer", { level: 3 }),
		]);
		expect(diffSkills(facts(two), facts(one))).toEqual([
			{
				kind: "support",
				op: "add",
				groupKey: "FrostboltPlayer",
				groupName: "Frostbolt",
				groupOccurrence: 1,
				gemKey: "SupportZenithPlayer",
				name: "Zenith",
				occurrence: 2,
				guide: sup("SupportZenithPlayer", { level: 3 }),
				user: null,
			},
		]);
		// Both sides have two copies: the second pairs with the second, so only its level differs.
		const twoUser = grp([
			act("FrostboltPlayer"),
			sup("SupportZenithPlayer"),
			sup("SupportZenithPlayer", { level: 1 }),
		]);
		expect(diffSkills(facts(two), facts(twoUser))).toEqual([
			{
				kind: "gem-level",
				groupKey: "FrostboltPlayer",
				groupName: "Frostbolt",
				groupOccurrence: 1,
				gemKey: "SupportZenithPlayer",
				name: "Zenith",
				occurrence: 2,
				causes: ["level"],
				guide: { level: 3, corruptLevel: 0, effectiveLevel: 3, quality: 0 },
				user: { level: 1, corruptLevel: 0, effectiveLevel: 1, quality: 0 },
			},
		]);
	});

	test("[R-07] a disabled support is a toggle unit; a disabled group is a skill-group toggle", () => {
		const on = grp([act("FrostboltPlayer"), sup("SupportZenithPlayer")]);
		const gemOff = grp([
			act("FrostboltPlayer"),
			sup("SupportZenithPlayer", { enabled: false }),
		]);
		const grpOff = grp([act("FrostboltPlayer"), sup("SupportZenithPlayer")], {
			enabled: false,
		});
		expect(diffSkills(facts(gemOff), facts(on))).toEqual([
			{
				kind: "support",
				op: "toggle",
				groupKey: "FrostboltPlayer",
				groupName: "Frostbolt",
				groupOccurrence: 1,
				gemKey: "SupportZenithPlayer",
				name: "Zenith",
				occurrence: 1,
				guide: sup("SupportZenithPlayer", { enabled: false }),
				user: sup("SupportZenithPlayer"),
			},
		]);
		expect(diffSkills(facts(grpOff), facts(on))).toEqual([
			{
				kind: "skill-group",
				op: "toggle",
				key: "FrostboltPlayer",
				name: "Frostbolt",
				occurrence: 1,
				guide: grpOff,
				user: on,
			},
		]);
	});

	test("[R-07] the key is the first enabled active gem: a disabled first gem hands the key to the next active gem", () => {
		const cursed = grp([act("BlasphemyPlayer"), act("TemporalChainsPlayer")]);
		const firstOff = grp([
			act("BlasphemyPlayer", { enabled: false }),
			act("TemporalChainsPlayer"),
		]);
		const d = diffSkills(facts(firstOff), facts(cursed));
		// Different keys (Temporal Chains vs Blasphemy): the user group is removed, the guide group added.
		expect(d.map((u) => [u.kind, loose(u).op, loose(u).key])).toEqual([
			["skill-group", "remove", "BlasphemyPlayer"],
			["skill-group", "add", "TemporalChainsPlayer"],
		]);
	});

	test("[R-07] a group whose active gems are all disabled keeps its first one's key; only a support-only group has a null key", () => {
		const supOnly = grp([sup("SupportZenithPlayer")]);
		const allOff = grp([
			act("FrostboltPlayer", { enabled: false }),
			sup("SupportZenithPlayer"),
		]);
		const supOnlyMore = grp([
			sup("SupportZenithPlayer"),
			sup("SupportGlacierPlayer"),
		]);
		// Identical support-only groups are no difference.
		expect(diffSkills(facts(supOnly), facts(supOnly))).toEqual([]);
		// Support-only (user) vs all-active-disabled (guide) are two different groups.
		const d = diffSkills(facts(allOff), facts(supOnlyMore));
		expect(d.map((u) => [u.kind, loose(u).op, loose(u).key])).toEqual([
			["skill-group", "remove", null],
			["skill-group", "add", "FrostboltPlayer"],
		]);
		// The same group with that gem enabled is one toggle, and the gem gives no unit of its own.
		const on = grp([act("FrostboltPlayer"), sup("SupportZenithPlayer")]);
		expect(
			diffSkills(facts(on), facts(allOff)).map((u) => [
				u.kind,
				loose(u).op,
				loose(u).key,
			]),
		).toEqual([["skill-group", "toggle", "FrostboltPlayer"]]);
		// A lone null-key group is a group unit with an empty name.
		expect(diffSkills(facts(), facts(supOnly))).toEqual([
			{
				kind: "skill-group",
				op: "remove",
				key: null,
				name: "",
				occurrence: 1,
				guide: null,
				user: supOnly,
			},
		]);
	});

	test("[R-07] gem level/quality: one unit per gem even when both differ; equal gems and wholly missing groups give none", () => {
		const user = facts(
			grp([
				act("FrostWallPlayer", { level: 20, quality: 0 }),
				sup("SupportGlacierPlayer"),
			]),
			grp([act("FrostboltPlayer", { level: 20, quality: 20 })]),
		);
		const guide = facts(
			grp([
				act("FrostWallPlayer", { level: 19, quality: 20 }),
				sup("SupportGlacierPlayer"),
			]),
			grp([act("FrostboltPlayer", { level: 20, quality: 20 })]),
			grp([act("ArchmagePlayer", { level: 15 })]),
		);
		const d = diffSkills(guide, user);
		expect(d.map((u) => u.kind)).toEqual(["skill-group", "gem-level"]);
		expect(d[1]).toEqual({
			kind: "gem-level",
			groupKey: "FrostWallPlayer",
			groupName: "FrostWall",
			groupOccurrence: 1,
			gemKey: "FrostWallPlayer",
			name: "FrostWall",
			occurrence: 1,
			causes: ["level", "quality"],
			guide: { level: 19, corruptLevel: 0, effectiveLevel: 19, quality: 20 },
			user: { level: 20, corruptLevel: 0, effectiveLevel: 20, quality: 0 },
		});
	});

	test("[R-07] corruption: effective level max(level + corruptLevel, 1) decides the unit; causes say why", () => {
		const one = (g: Partial<GemFact>, u: Partial<GemFact>) =>
			diffSkills(
				facts(grp([act("FrostboltPlayer", g)])),
				facts(grp([act("FrostboltPlayer", u)])),
			);
		// Guide 20 corrupted +1 vs user 20: a level 21 exists only via corruption.
		const up = one({ level: 20, corruptLevel: 1 }, { level: 20 });
		expect(up).toHaveLength(1);
		expect(up[0]).toMatchObject({
			kind: "gem-level",
			causes: ["corruption"],
			guide: { level: 20, corruptLevel: 1, effectiveLevel: 21 },
			user: { level: 20, corruptLevel: 0, effectiveLevel: 20 },
		});
		// User 20 corrupted -1 vs guide 20.
		expect(
			one({ level: 20 }, { level: 20, corruptLevel: -1 })[0],
		).toMatchObject({
			causes: ["corruption"],
			user: { effectiveLevel: 19 },
		});
		// 19+1 vs 20+0: same effective level and quality, no stat difference, no unit.
		expect(one({ level: 19, corruptLevel: 1 }, { level: 20 })).toEqual([]);
		// Floor at 1: level 1 corrupted -1 computes as level 1.
		expect(one({ level: 1, corruptLevel: -1 }, { level: 1 })).toEqual([]);
		// All three differ: one unit, causes in fixed order.
		expect(
			one(
				{ level: 20, corruptLevel: 1, quality: 23 },
				{ level: 18, quality: 20 },
			)[0],
		).toMatchObject({ causes: ["level", "corruption", "quality"] });
		// Equal effective level (20+1 vs 21+0), only quality differs: causes is quality alone.
		expect(
			one(
				{ level: 20, corruptLevel: 1, quality: 20 },
				{ level: 21, quality: 23 },
			)[0],
		).toMatchObject({ causes: ["quality"] });
	});

	test("[R-07] the same support at a different level is a gem-level unit, not a support unit", () => {
		const d = diffSkills(
			facts(
				grp([act("FrostboltPlayer"), sup("SupportZenithPlayer", { level: 3 })]),
			),
			facts(
				grp([act("FrostboltPlayer"), sup("SupportZenithPlayer", { level: 1 })]),
			),
		);
		expect(d.map((u) => u.kind)).toEqual(["gem-level"]);
	});

	test("[R-07] a gem that is both toggled and re-levelled gives a toggle unit and a gem-level unit", () => {
		const d = diffSkills(
			facts(
				grp([
					act("FrostboltPlayer"),
					sup("SupportZenithPlayer", { level: 3, enabled: false }),
				]),
			),
			facts(
				grp([act("FrostboltPlayer"), sup("SupportZenithPlayer", { level: 1 })]),
			),
		);
		expect(d.map((u) => u.kind)).toEqual(["support", "gem-level"]);
	});

	test("[R-07] result order: all group units, then support units, then gem-level units; user groups first, then guide-only", () => {
		const user = facts(
			grp([act("AAPlayer"), sup("SupportXPlayer")]),
			grp([act("BBPlayer"), sup("SupportYPlayer", { level: 1 })]),
			grp([act("CCPlayer")]),
		);
		const guide = facts(
			grp([act("DDPlayer")]),
			grp([act("BBPlayer"), sup("SupportYPlayer", { level: 2 })]),
			grp([act("AAPlayer"), sup("SupportZPlayer")]),
		);
		const d = diffSkills(guide, user);
		expect(
			d.map((u) => [
				u.kind,
				loose(u).op ?? "",
				loose(u).key ?? loose(u).gemKey,
			]),
		).toEqual([
			["skill-group", "remove", "CCPlayer"],
			["skill-group", "add", "DDPlayer"],
			["support", "remove", "SupportXPlayer"],
			["support", "add", "SupportZPlayer"],
			["gem-level", "", "SupportYPlayer"],
		]);
	});

	test("[R-07] granted groups (source set) pair apart from user-made ones, give no add/remove unit, skip the generated gem, but diff the player's supports", () => {
		// source: engine probe 2026-11-28 (F1 user "Default Attack" MeleeBowPlayer with 5 supports; F3 item-granted Cast on Critical).
		const da = (...gems: GemFact[]) => grp(gems, { source: "Default Attack" });
		const guide = facts(
			da(act("MeleeBowPlayer", { level: 18 })),
			grp([act("MetaCastOnCritPlayer"), act("BallLightningPlayer")]),
			grp([act("MetaCastOnCritPlayer")], { source: "Item:13:Soul Pendant" }),
			grp([act("BlinkReservationPlayer")], { source: "Item:20:Boots" }),
		);
		const user = facts(
			da(
				act("MeleeBowPlayer", { level: 20 }),
				sup("SupportBleedPlayerThree"),
				sup("SupportBlindPlayerTwo"),
			),
			grp([act("MetaCastOnCritPlayer"), act("BallLightningPlayer")]),
			grp([act("MetaCastOnCritPlayer")], { source: "Item:14:Other Pendant" }),
			grp([act("SorceryWardPlayer")], { source: "Tree:38601" }),
		);
		// Unpaired granted groups (Blink guide-only, Sorcery Ward user-only) give no unit; the two Cast on
		// Critical pairs match within their own space; the generated gem's level (18 vs 20) gives nothing.
		const d = diffSkills(guide, user);
		expect(d.map((u) => [u.kind, loose(u).op, loose(u).groupKey])).toEqual([
			["support", "remove", "MeleeBowPlayer"],
			["support", "remove", "MeleeBowPlayer"],
		]);
		expect(d.map((u) => loose(u).gemKey)).toEqual([
			"SupportBleedPlayerThree",
			"SupportBlindPlayerTwo",
		]);
		// A disabled granted group is a toggle; a differing generated gem alone gives nothing else.
		const off = facts(
			grp([act("MeleeBowPlayer")], {
				source: "Default Attack",
				enabled: false,
			}),
		);
		const on = facts(da(act("MeleeBowPlayer", { level: 3 })));
		expect(diffSkills(off, on).map((u) => [u.kind, loose(u).op])).toEqual([
			["skill-group", "toggle"],
		]);
	});

	test("[R-07] pure: inputs are not mutated and two runs are equal", () => {
		const guide = facts(
			grp([act("FrostboltPlayer"), sup("SupportZenithPlayer")]),
		);
		const user = facts(
			grp([act("FrostboltPlayer"), sup("SupportGlacierPlayer")]),
		);
		const snap = JSON.stringify([guide, user]);
		const a = diffSkills(guide, user);
		expect(JSON.stringify([guide, user])).toBe(snap);
		expect(diffSkills(guide, user)).toEqual(a);
		expect(a.length).toBeGreaterThan(0);
	});
});
