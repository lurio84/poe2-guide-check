import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { type BuildDiff, diffBuilds, readFacts } from "../../src/diff/index.ts";
import type { SkillDiffUnit } from "../../src/diff/skills.ts";
import type {
	BuildFactsWithSkills,
	SkillGroupFact,
} from "../../src/diff/skills-types.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-07 skills part through the engine: facts invariants and exact unit lists on F1-F3, plus synthetic
// edits of the fixture XML. Expected values come from the engine probe (post-load `socketGroupList`,
// %TEMP%/r07-skills-probe.json, 2026-11-28), not from the XML: PoB2 merges and regenerates granted
// groups (`CalcSetup.lua:1882-1940`). Contract: contracts/R-07-skills.md.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
type Loaded = { buildId: number };

const KINDS = new Set(["skill-group", "support", "gem-level"]);
const skillUnits = (d: BuildDiff) =>
	d.units.filter((u) => KINDS.has(u.kind)) as unknown as SkillDiffUnit[];
const skillsOf = (d: BuildDiff) => ({
	guide: (d.guide as BuildFactsWithSkills).skills,
	user: (d.user as BuildFactsWithSkills).skills,
});
/** One comparable line per unit. */
const brief = (u: SkillDiffUnit) =>
	u.kind === "skill-group"
		? `group ${u.op} ${u.key}#${u.occurrence}`
		: u.kind === "support"
			? `support ${u.op} ${u.groupKey}#${u.groupOccurrence} ${u.gemKey}#${u.occurrence}`
			: `level ${u.groupKey}#${u.groupOccurrence} ${u.gemKey}#${u.occurrence}`;

const SKILL_BLOCK = /<Skill\b[^>]*>(?:(?!<\/Skill>)[\s\S])*<\/Skill>/g;
/** Applies `edit` to the first user-made group (no `source=`) that contains `skillId="<key>"`. */
function editGroup(xml: string, key: string, edit: (block: string) => string) {
	let hit = false;
	const out = xml.replace(SKILL_BLOCK, (block) => {
		const open = block.match(/^<Skill\b[^>]*>/)?.[0] ?? "";
		if (hit || /\bsource="/.test(open) || !block.includes(`skillId="${key}"`))
			return block;
		hit = true;
		return edit(block);
	});
	expect(hit, `group ${key}`).toBe(true);
	return out;
}
const gemLine = (skillId: string) =>
	new RegExp(`[ \\t]*<Gem\\b[^>]*\\bskillId="${skillId}"[^>]*/>\\r?\\n?`);
/** Edits the tag of one gem inside a group block. */
function editGem(
	block: string,
	skillId: string,
	edit: (tag: string) => string,
): string {
	const re = new RegExp(`<Gem\\b[^>]*\\bskillId="${skillId}"[^>]*/>`);
	expect(re.test(block), `gem ${skillId}`).toBe(true);
	return block.replace(re, edit);
}
/** Post-load group counts per fixture side: [all groups, groups without `source`]. */
// source: engine probe 2026-11-28 (the XML holds a different number: PoB2 merges and regenerates groups)
const GROUPS: Record<string, [number, number]> = {
	"F1/guide": [11, 8],
	"F1/user": [14, 10],
	"F2/guide": [14, 10],
	"F2/user": [15, 11],
	"F3/guide": [15, 11],
	"F3/user": [15, 11],
};

/** Independent group key: first enabled non-support gem's skillId, else null. */
const keyOf = (g: SkillGroupFact) =>
	g.gems.find((x) => x.enabled && !x.support)?.skillId ?? null;

describe("skill diff through the engine (R-07)", () => {
	let host: EngineHost;
	const diffXml = async (guideXml: string, userXml: string) => {
		const g = await host.call<Loaded>("load", { xml: guideXml });
		const u = await host.call<Loaded>("load", { xml: userXml });
		return diffBuilds(host, g.buildId, u.buildId);
	};
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-07] facts: F1 user's groups are all post-load groups, granted ones with their source and the player's supports", async () => {
		const u = await host.call<Loaded>("load", { xml: xmlOf("F1/user.txt") });
		const f = (await readFacts(host, u.buildId)) as BuildFactsWithSkills;
		// source: engine probe 2026-11-28. Granted groups (Default Attack, Tree:, Item:) are in the facts.
		expect(f.skills.groups).toHaveLength(14);
		expect(f.skills.groups.filter((g) => g.source === null)).toHaveLength(10);
		expect(
			f.skills.groups.map((g) => g.source).filter((x) => x !== null),
		).toEqual([
			"Default Attack",
			"Tree:38601",
			"Item:16:Atziri's Rule, Reflecting Staff",
			"Item:20:Sands of Silk, Shrouded Vest",
		]);
		// First group: the generated MeleeBowPlayer plus 5 supports the player chose.
		const first = f.skills.groups[0];
		expect(first?.source).toBe("Default Attack");
		expect(first?.enabled).toBe(true);
		expect(first?.gems.map((g) => g.skillId)).toEqual([
			"MeleeBowPlayer",
			"SupportBleedPlayerThree",
			"SupportArmourBreakPlayer",
			"SupportBrutalityPlayer",
			"SupportBlindPlayerTwo",
			"SupportCullingStrikePlayerTwo",
		]);
		expect(first?.gems.map((g) => g.support)).toEqual([
			false,
			true,
			true,
			true,
			true,
			true,
		]);
		expect(first?.gems[0]).toMatchObject({
			level: 20,
			quality: 0,
			enabled: true,
		});
		// A second active gem (a curse in the Blasphemy group) is not a support.
		const bless = f.skills.groups.find((g) => keyOf(g) === "BlasphemyPlayer");
		expect(
			bless?.gems.find((g) => g.skillId === "TemporalChainsPlayer")?.support,
		).toBe(false);
		expect(bless?.gems[1]).toMatchObject({ level: 20, quality: 20 });
		// Read-only and deterministic.
		expect(await readFacts(host, u.buildId)).toEqual(f);
	});

	test("[R-07] facts: reading skills does not change the calc output", async () => {
		const u = await host.call<Loaded>("load", { xml: xmlOf("F2/user.txt") });
		const before = await host.call<{ output: Record<string, number> }>("calc", {
			buildId: u.buildId,
		});
		await readFacts(host, u.buildId);
		const after = await host.call<{ output: Record<string, number> }>("calc", {
			buildId: u.buildId,
		});
		expect(after.output).toEqual(before.output);
	});

	for (const pair of ["F1", "F2", "F3"]) {
		test(`[R-07] ${pair}: group units are the per-key count differences of the user-made groups (granted groups give none); kinds come in group, support, gem-level order`, async () => {
			const d = await diffXml(
				xmlOf(`${pair}/guide.txt`),
				xmlOf(`${pair}/user.txt`),
			);
			const { guide, user } = skillsOf(d);
			expect(guide.groups).toHaveLength(GROUPS[`${pair}/guide`]?.[0] ?? -1);
			expect(user.groups).toHaveLength(GROUPS[`${pair}/user`]?.[0] ?? -1);
			// Only user-made groups (no `source`) count towards add/remove units.
			const plain = (groups: SkillGroupFact[]) =>
				groups.filter((g) => g.source === null);
			expect(plain(guide.groups)).toHaveLength(
				GROUPS[`${pair}/guide`]?.[1] ?? -1,
			);
			expect(plain(user.groups)).toHaveLength(
				GROUPS[`${pair}/user`]?.[1] ?? -1,
			);
			const count = (groups: SkillGroupFact[]) => {
				const m = new Map<string | null, number>();
				for (const g of plain(groups))
					m.set(keyOf(g), (m.get(keyOf(g)) ?? 0) + 1);
				return m;
			};
			const cg = count(guide.groups);
			const cu = count(user.groups);
			const keys = new Set([...cg.keys(), ...cu.keys()]);
			let add = 0;
			let remove = 0;
			for (const k of keys) {
				add += Math.max(0, (cg.get(k) ?? 0) - (cu.get(k) ?? 0));
				remove += Math.max(0, (cu.get(k) ?? 0) - (cg.get(k) ?? 0));
			}
			const units = skillUnits(d);
			const groupUnits = units.filter((u) => u.kind === "skill-group");
			expect(groupUnits.filter((u) => u.op === "add")).toHaveLength(add);
			expect(groupUnits.filter((u) => u.op === "remove")).toHaveLength(remove);
			expect(groupUnits.filter((u) => u.op === "toggle")).toHaveLength(0);
			const rank = (k: string) =>
				["skill-group", "support", "gem-level"].indexOf(k);
			const ranks = units.map((u) => rank(u.kind));
			expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
			// Group units: user-order removes, then guide-order adds.
			expect(units.length).toBeGreaterThan(0);
		});
	}

	test("[R-07] F1: exact units (12 group, 20 support, 4 gem-level) from the engine probe", async () => {
		// source: engine probe 2026-11-28
		const d = await diffXml(xmlOf("F1/guide.txt"), xmlOf("F1/user.txt"));
		expect(skillUnits(d).map(brief)).toEqual([
			// user-made groups only: user-only in user order, then guide-only in guide order. The granted
			// Blink Reservation (Item:20, user only) gives no unit; the user-made one is a remove.
			"group remove BlinkReservationPlayer#1",
			"group remove BallLightningPlayer#1",
			"group remove ManaTempestPlayer#1",
			"group remove FlameWallPlayer#1",
			"group remove ManaRemnantsPlayer#1",
			"group remove ArchmagePlayer#1",
			"group remove TimeOfNeedPlayer#1",
			"group add ShockwaveTotemPlayer#1",
			"group add SeismicCryPlayer#1",
			"group add InfernalCryPlayer#1",
			"group add FreezingMarkPlayer#1",
			"group add EscapeShotPlayer#1",
			// matched groups in user order (granted ones included, generated gem skipped); removes
			// (user-only) before adds (guide-only) per group. Default Attack: the user's 5 supports.
			"support remove MeleeBowPlayer#1 SupportBleedPlayerThree#1",
			"support remove MeleeBowPlayer#1 SupportArmourBreakPlayer#1",
			"support remove MeleeBowPlayer#1 SupportBrutalityPlayer#1",
			"support remove MeleeBowPlayer#1 SupportBlindPlayerTwo#1",
			"support remove MeleeBowPlayer#1 SupportCullingStrikePlayerTwo#1",
			"support remove SorceryWardPlayer#1 SupportUhtredOmenPlayer#1",
			"support add SorceryWardPlayer#1 SupportVitalityPlayer#1",
			"support remove MirrorOfRefractionPlayer#1 SupportDiallasDesirePlayer#1",
			"support remove MirrorOfRefractionPlayer#1 SupportUhtredAuguryPlayer#1",
			"support add MirrorOfRefractionPlayer#1 SupportUhtredOmenPlayer#1",
			"support remove BlasphemyPlayer#1 SupportDecayingHexPlayer#1",
			"support add BlasphemyPlayer#1 SupportCurseEffectPlayer#1",
			"support remove FrostWallPlayer#1 SupportVerglasPlayer#1",
			"support remove FrostWallPlayer#1 SupportMagnifiedAreaPlayerTwo#1",
			"support add FrostWallPlayer#1 SupportGlacierPlayer#1",
			"support add FrostWallPlayer#1 SupportColdMasteryPlayer#1",
			"support remove FrostboltPlayer#1 SupportIncreasedCriticalDamagePlayer#1",
			"support remove FrostboltPlayer#1 SupportProjectileAccelerationPlayerThree#1",
			"support add FrostboltPlayer#1 SupportDeliberationPlayer#1",
			// PoB2 868135a: Cold Penetration has no gem data (see the F3 Spear Throw test), so its key is the name.
			"support add FrostboltPlayer#1 Cold Penetration#1",
			// guide L18/L19/L19 Q20 vs user L20/L20/L20 Q20/Q20/Q0
			"level BlasphemyPlayer#1 BlasphemyPlayer#1",
			"level BlasphemyPlayer#1 TemporalChainsPlayer#1",
			"level FrostWallPlayer#1 FrostWallPlayer#1",
			// guide Frostbolt L20 vs user L20 corrupted +1 (engine probe 2026-11-29): effective 20 vs 21
			"level FrostboltPlayer#1 FrostboltPlayer#1",
		]);
		const lv = skillUnits(d).filter((u) => u.kind === "gem-level");
		expect(lv[0]).toMatchObject({
			guide: { level: 18, quality: 20 },
			user: { level: 20, quality: 20 },
		});
		// Both level and quality differ on Frost Wall: still one unit.
		expect(lv[2]).toMatchObject({
			guide: { level: 19, quality: 20 },
			user: { level: 20, quality: 0 },
		});
		// User Frost Wall is also corrupted +1 (probe 2026-11-29).
		expect(lv[2]).toMatchObject({
			causes: ["level", "corruption", "quality"],
			user: { corruptLevel: 1, effectiveLevel: 21 },
		});
		expect(lv[3]).toMatchObject({
			causes: ["corruption"],
			guide: { level: 20, corruptLevel: 0, effectiveLevel: 20, quality: 20 },
			user: { level: 20, corruptLevel: 1, effectiveLevel: 21, quality: 20 },
		});
	});

	// source: engine probe 2026-11-28 (values unchanged from the XML for this case)
	test("[R-07] F2: Clarity moved from Ghost Dance (user) to Charge Regulation (guide) is a remove and an add; Ghost Dance quality 23 vs 20 is one gem-level unit", async () => {
		const d = await diffXml(xmlOf("F2/guide.txt"), xmlOf("F2/user.txt"));
		const lines = skillUnits(d).map(brief);
		expect(lines).toContain(
			"support add ChargeRegulationPlayer#1 SupportClarityPlayer#1",
		);
		expect(lines).toContain(
			"support remove GhostDancePlayer#1 SupportClarityPlayer#1",
		);
		expect(lines).toContain("level GhostDancePlayer#1 GhostDancePlayer#1");
		const gd = skillUnits(d).find(
			(u) => u.kind === "gem-level" && u.gemKey === "GhostDancePlayer",
		);
		expect(gd).toMatchObject({
			guide: { level: 19, quality: 23 },
			user: { level: 19, quality: 20 },
		});
	});

	test("[R-07] F3: the guide's three Spear Throw XML groups are one granted Default Attack group in PoB2; its 9 player supports are 9 support adds and there is no group unit", async () => {
		// source: engine probe 2026-11-28 (guide group 2, source "Default Attack": SpearThrowPlayer L20 + 9 supports;
		// user group 2: SpearThrowPlayer L20 alone). The XML has 3 Spear Throw groups; PoB2 merges them.
		const d = await diffXml(xmlOf("F3/guide.txt"), xmlOf("F3/user.txt"));
		const lines = skillUnits(d).map(brief);
		expect(lines.filter((l) => l.startsWith("group "))).toEqual([
			"group remove BlasphemyPlayer#1",
			"group add ConvalescencePlayer#1",
		]);
		expect(
			lines.filter((l) => l.startsWith("support add SpearThrowPlayer#1")),
		).toEqual([
			"support add SpearThrowPlayer#1 SupportMagnifiedAreaPlayerTwo#1",
			"support add SpearThrowPlayer#1 SupportAmbushPlayer#1",
			"support add SpearThrowPlayer#1 SupportPracticalMagicPlayerTwo#1",
			"support add SpearThrowPlayer#1 SupportPinpointCriticalPlayer#1",
			"support add SpearThrowPlayer#1 SupportPerpetualChargePlayer#1",
			"support add SpearThrowPlayer#1 SupportEmbitterPlayer#1",
			"support add SpearThrowPlayer#1 SupportMinionPactPlayerTwo#1",
			"support add SpearThrowPlayer#1 SupportWitheringTouchPlayer#1",
			// PoB2 868135a: Cold Penetration has no gem data (its gem id maps to Elemental Penetration in
			// Data/Gems.lua), so its key falls back to the gem name; R-20 flags it as unrecognised.
			"support add SpearThrowPlayer#1 Cold Penetration#1",
		]);
		// The generated gem is skipped (same level 20 on both sides anyway): no gem-level unit for it.
		expect(
			skillUnits(d).filter(
				(u) => u.kind === "gem-level" && u.groupKey === "SpearThrowPlayer",
			),
		).toEqual([]);
	});

	test("[R-07] F3: two Cast on Critical groups pair by gem overlap, so Lightning Warp pairs with Lightning Warp and Ball Lightning with Ball Lightning", async () => {
		// Guide: #1 = Meta + Lightning Warp, #2 = Meta + Ball Lightning. User: #1 = Meta + Ball Lightning, #2 = Meta + Lightning Warp.
		// Overlaps: guide#1-user#2 and guide#2-user#1 share 6 gem keys, the crossed pairs 3. Occurrence = user position.
		const d = await diffXml(xmlOf("F3/guide.txt"), xmlOf("F3/user.txt"));
		const units = skillUnits(d);
		const lines = units.map(brief);
		// source: engine probe 2026-11-28. The item-granted Meta group (list position 14, occurrence 3)
		// pairs only with the user's granted one and gives no unit (its generated gem is skipped).
		// No support or group unit for either Meta group: the paired groups have identical gem sets.
		expect(
			lines.filter((l) => /^(support|group) .*MetaCastOnCritPlayer/.test(l)),
		).toEqual([]);
		// Gem-level units, user group order then gem order (user #1 = Ball Lightning, user #2 = Lightning Warp).
		const meta = units.filter(
			(u) => u.kind === "gem-level" && u.groupKey === "MetaCastOnCritPlayer",
		);
		expect(meta.map(brief)).toEqual([
			"level MetaCastOnCritPlayer#1 MetaCastOnCritPlayer#1",
			"level MetaCastOnCritPlayer#1 BallLightningPlayer#1",
			"level MetaCastOnCritPlayer#2 MetaCastOnCritPlayer#1",
			"level MetaCastOnCritPlayer#2 LightningWarpPlayer#1",
		]);
		// Guide #1 Cast on Critical is corrupted +1 (engine probe 2026-11-29); no F3 user gem is corrupted.
		expect(meta.map((u) => (u as { guide: unknown }).guide)).toMatchObject([
			{ level: 20, corruptLevel: 1, effectiveLevel: 21, quality: 23 },
			{ level: 12, quality: 20 },
			{ level: 18, quality: 0 },
			{ level: 9, quality: 20 },
		]);
		expect(meta.map((u) => (u as { user: unknown }).user)).toMatchObject([
			{ level: 18, quality: 0 },
			{ level: 18, quality: 0 },
			{ level: 18, quality: 20 },
			{ level: 18, quality: 0 },
		]);
	});

	test("[R-07] synthetic: equal builds and a regenerated bare granted group give no skill units", async () => {
		const orig = xmlOf("F1/user.txt");
		expect(skillUnits(await diffXml(orig, orig))).toEqual([]);
		// The Item:20 Blink Reservation group has only its generated gem; PoB2 rebuilds it from the item
		// (probe 2026-11-28: identical post-load groups with and without the XML block).
		const noGenerated = orig.replace(
			/<Skill\b[^>]*\bsource="Item:20:[^>]*>(?:(?!<\/Skill>)[\s\S])*<\/Skill>\r?\n?/,
			"",
		);
		expect(noGenerated).not.toBe(orig);
		expect(skillUnits(await diffXml(noGenerated, orig))).toEqual([]);
	});

	test("[R-07] synthetic: a disabled support gem is one toggle unit", async () => {
		const orig = xmlOf("F1/user.txt");
		const guide = editGroup(orig, "FrostboltPlayer", (b) =>
			editGem(b, "SupportConsideredCastingPlayer", (t) =>
				t.replace('enabled="true"', 'enabled="false"'),
			),
		);
		expect(guide).not.toBe(orig);
		const units = skillUnits(await diffXml(guide, orig));
		expect(units.map(brief)).toEqual([
			"support toggle FrostboltPlayer#1 SupportConsideredCastingPlayer#1",
		]);
		expect(units[0]).toMatchObject({
			guide: { enabled: false },
			user: { enabled: true },
		});
	});

	test("[R-07] synthetic: a disabled group is one skill-group toggle unit", async () => {
		const orig = xmlOf("F1/user.txt");
		const guide = editGroup(orig, "FrostboltPlayer", (b) =>
			b.replace(/^(<Skill\b[^>]*?)enabled="true"/, '$1enabled="false"'),
		);
		expect(guide).not.toBe(orig);
		const units = skillUnits(await diffXml(guide, orig));
		expect(units.map(brief)).toEqual(["group toggle FrostboltPlayer#1"]);
		expect(units[0]).toMatchObject({
			guide: { enabled: false },
			user: { enabled: true },
		});
	});

	test("[R-07] synthetic: disabling the only active gem leaves a null-key group, so the user's group is removed and a null-key group is added", async () => {
		const orig = xmlOf("F1/user.txt");
		const guide = editGroup(orig, "FrostboltPlayer", (b) =>
			editGem(b, "FrostboltPlayer", (t) =>
				t.replace('enabled="true"', 'enabled="false"'),
			),
		);
		expect(guide).not.toBe(orig);
		const units = skillUnits(await diffXml(guide, orig));
		expect(units.map(brief)).toEqual([
			"group remove FrostboltPlayer#1",
			"group add null#1",
		]);
		expect(units[1]).toMatchObject({ key: null, name: "" });
	});

	test("[R-07] synthetic: a duplicated support is one add unit with occurrence 2", async () => {
		const orig = xmlOf("F1/user.txt");
		const guide = editGroup(orig, "FrostboltPlayer", (b) => {
			const line = b.match(gemLine("SupportZenithPlayerTwo"))?.[0] ?? "";
			expect(line).not.toBe("");
			return b.replace(line, line + line);
		});
		expect(guide).not.toBe(orig);
		expect(skillUnits(await diffXml(guide, orig)).map(brief)).toEqual([
			"support add FrostboltPlayer#1 SupportZenithPlayerTwo#2",
		]);
	});

	test("[R-07] synthetic: level and quality changed together on Frostbolt is one gem-level unit", async () => {
		const orig = xmlOf("F1/user.txt");
		const guide = editGroup(orig, "FrostboltPlayer", (b) =>
			editGem(b, "FrostboltPlayer", (t) =>
				t
					.replace('level="20"', 'level="19"')
					.replace('quality="20"', 'quality="10"'),
			),
		);
		expect(guide).not.toBe(orig);
		const units = skillUnits(await diffXml(guide, orig));
		expect(units.map(brief)).toEqual([
			"level FrostboltPlayer#1 FrostboltPlayer#1",
		]);
		expect(units[0]).toMatchObject({
			guide: { level: 19, quality: 10 },
			user: { level: 20, quality: 20 },
		});
	});

	test("[R-07] synthetic: a support moved from Frostbolt (user) to Flame Wall (guide) is an add in Flame Wall then a remove in Frostbolt", async () => {
		const orig = xmlOf("F1/user.txt");
		let line = "";
		const stripped = editGroup(orig, "FrostboltPlayer", (b) => {
			line = b.match(gemLine("SupportConsideredCastingPlayer"))?.[0] ?? "";
			expect(line).not.toBe("");
			return b.replace(line, "");
		});
		const guide = editGroup(stripped, "FlameWallPlayer", (b) =>
			b.replace(
				/(\s*)<\/Skill>$/,
				(_m, ws: string) => `\n${line.trimEnd()}${ws}</Skill>`,
			),
		);
		expect(guide).not.toBe(orig);
		// User order: Flame Wall (group 9) comes before Frostbolt (group 11).
		expect(skillUnits(await diffXml(guide, orig)).map(brief)).toEqual([
			"support add FlameWallPlayer#1 SupportConsideredCastingPlayer#1",
			"support remove FrostboltPlayer#1 SupportConsideredCastingPlayer#1",
		]);
	});

	test("[R-07] facts: gem names equal the PoB2 GUI Skills tab (F1 guide, tiered supports)", async () => {
		const g = await host.call<Loaded>("load", { xml: xmlOf("F1/guide.txt") });
		const f = (await readFacts(host, g.buildId)) as BuildFactsWithSkills;
		const names = (first: string) =>
			f.skills.groups
				.find((x) => x.gems[0]?.name === first)
				?.gems.map((gem) => gem.name);
		// source: PoB2 GUI run from source at 601768b, Skills tab after Import from code, 2026-11-29.
		// The GUI shows the Gems.lua name (SkillsTab.lua:1314/1326/1342, set at :1554). At 868135a the names
		// come from Data/Gems.lua at that pin, not from a GUI read: two tiered supports are renamed with the
		// same grantedEffectIds, SupportRapidAttacksPlayerThree "Frantic Rapid Attacks" (line 215) and
		// SupportProjectileAccelerationPlayerThree "Ballistics" (line 323).
		expect(names("Sorcery Ward")).toEqual([
			"Sorcery Ward",
			"Cold Mastery",
			"Vitality I",
		]);
		expect(names("Shockwave Totem")).toEqual([
			"Shockwave Totem",
			"Splinter Totem II",
			"Reinforced Totems II",
		]);
		expect(names("Escape Shot")).toEqual([
			"Escape Shot",
			"Frantic Rapid Attacks",
			"Ballistics",
			"Hit and Run",
			"Cadence",
		]);
	});
	// [R-07] weapon-set assignment of a group is a unit of the weapon-sets part: tests/{unit,engine}/diff-weaponsets.test.ts
});
