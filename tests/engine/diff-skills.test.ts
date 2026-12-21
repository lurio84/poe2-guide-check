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

// R-07 skills part through the engine: facts invariants and exact unit lists on F4-F7, plus synthetic
// edits of the fixture XML. Expected values come from the engine probe at fe64d19 (post-load
// `socketGroupList`), not from the XML: PoB2 merges and regenerates granted groups
// (`CalcSetup.lua:1882-1940`). Contract: contracts/R-07-skills.md.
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
// source: engine probe at fe64d19 (the XML holds a different number: PoB2 merges and regenerates groups)
const GROUPS: Record<string, [number, number]> = {
	"F4/guide": [10, 8],
	"F4/user": [7, 3],
	"F5/guide": [13, 9],
	"F5/user": [12, 8],
	"F6/guide": [12, 10],
	"F6/user": [12, 8],
	"F7/guide": [9, 6],
	"F7/user": [7, 4],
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

	test("[R-07] facts: F6 user's groups are all post-load groups, granted ones with their source and the player's supports", async () => {
		const u = await host.call<Loaded>("load", { xml: xmlOf("F6/user.txt") });
		const f = (await readFacts(host, u.buildId)) as BuildFactsWithSkills;
		// source: engine probe at fe64d19. Granted groups (Tree:, Item:, Default Attack) are in the facts.
		expect(f.skills.groups).toHaveLength(12);
		expect(f.skills.groups.filter((g) => g.source === null)).toHaveLength(8);
		expect(
			f.skills.groups.map((g) => g.source).filter((x) => x !== null),
		).toEqual([
			"Tree:19370",
			"Tree:1739",
			"Item:10:Torment Mast, Dreaming Quarterstaff",
			"Default Attack",
		]);
		// Granted Tree:19370 group (Hollow Focus) plus 3 supports the player chose.
		const hollow = f.skills.groups[1];
		expect(hollow?.source).toBe("Tree:19370");
		expect(hollow?.enabled).toBe(true);
		expect(hollow?.gems.map((g) => g.skillId)).toEqual([
			"HollowFocusPlayer",
			"SupportCooldownRecoveryPlayerTwo",
			"SupportIncreaseLimitPlayerTwo",
			"SupportCullingStrikePlayerTwo",
		]);
		expect(hollow?.gems.map((g) => g.support)).toEqual([
			false,
			true,
			true,
			true,
		]);
		expect(hollow?.gems[0]).toMatchObject({
			level: 20,
			quality: 0,
			enabled: true,
		});
		// A second active gem (Whirling Assault in Hollow Form, or curses in Hand of Chayula) is not a support.
		const form = f.skills.groups.find(
			(g) => keyOf(g) === "MetaHollowFormPlayer",
		);
		expect(
			form?.gems.find((g) => g.skillId === "WhirlingAssaultPlayer")?.support,
		).toBe(false);
		expect(form?.gems[1]).toMatchObject({ level: 20, quality: 20 });
		// Read-only and deterministic.
		expect(await readFacts(host, u.buildId)).toEqual(f);
	});

	test("[R-07] facts: reading skills does not change the calc output", async () => {
		const u = await host.call<Loaded>("load", { xml: xmlOf("F6/user.txt") });
		const before = await host.call<{ output: Record<string, number> }>("calc", {
			buildId: u.buildId,
		});
		await readFacts(host, u.buildId);
		const after = await host.call<{ output: Record<string, number> }>("calc", {
			buildId: u.buildId,
		});
		expect(after.output).toEqual(before.output);
	});

	for (const pair of ["F4", "F5", "F6", "F7"]) {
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

	test("[R-07] F4: exact units (5 group, 13 support, 3 gem-level) from the engine probe", async () => {
		// source: engine probe at fe64d19
		const d = await diffXml(xmlOf("F4/guide.txt"), xmlOf("F4/user.txt"));
		expect(skillUnits(d).map(brief)).toEqual([
			// user-made groups only: guide-only in guide order (granted groups give no group units).
			"group add TemporalChainsPlayer#1",
			"group add BonestormPlayer#1",
			"group add ConvalescencePlayer#1",
			"group add BlinkReservationPlayer#1",
			"group add ThunderstormPlayer#1",
			// matched groups in user order; removes (user-only) before adds (guide-only) per group.
			"support remove EntanglePlayer#1 SupportZenithPlayerTwo#1",
			"support remove EntanglePlayer#1 SupportHeftPlayer#1",
			"support add EntanglePlayer#1 SupportRapidCastingPlayerTwo#1",
			"support add EntanglePlayer#1 SupportMagnifiedAreaPlayerTwo#1",
			"support remove MetaCastOnCritPlayer#1 ThunderstormPlayer#1",
			"support remove MetaCastOnCritPlayer#1 SupportMagnifiedAreaPlayerTwo#1",
			"support add MetaCastOnCritPlayer#1 BoneCagePlayer#1",
			"support add MetaCastOnCritPlayer#1 SupportAstralProjectionPlayer#1",
			"support add MetaCastOnCritPlayer#1 SupportConcentratedAreaPlayer#1",
			"support add MetaCastOnCritPlayer#1 SupportSpellCascadePlayer#1",
			"support remove ThrashingVinesPlayer#1 SupportPhysicalMasteryPlayer#1",
			"support add ThrashingVinesPlayer#1 SupportBrutalityPlayerTwo#1",
			"support add ThrashingVinesPlayer#1 ProlongedDurationSupportPlayerTwo#1",
			// gem-level units (level, corruption, quality causes)
			"level EntanglePlayer#1 EntanglePlayer#1",
			"level MetaCastOnCritPlayer#1 MetaCastOnCritPlayer#1",
			"level ThrashingVinesPlayer#1 ThrashingVinesPlayer#1",
		]);
		const lv = skillUnits(d).filter((u) => u.kind === "gem-level");
		expect(lv[0]).toMatchObject({
			causes: ["level", "corruption"],
			guide: { level: 20, corruptLevel: 1, effectiveLevel: 21, quality: 20 },
			user: { level: 14, corruptLevel: 0, effectiveLevel: 14, quality: 20 },
		});
		// Level, corruption, and quality all differ on Cast on Critical: still one unit.
		expect(lv[1]).toMatchObject({
			causes: ["level", "corruption", "quality"],
			guide: { level: 19, corruptLevel: 1, effectiveLevel: 20, quality: 20 },
			user: { level: 14, corruptLevel: 0, effectiveLevel: 14, quality: 0 },
		});
		expect(lv[2]).toMatchObject({
			causes: ["level"],
			guide: { level: 19, corruptLevel: 0, effectiveLevel: 19, quality: 20 },
			user: { level: 14, corruptLevel: 0, effectiveLevel: 14, quality: 20 },
		});
	});

	// source: engine probe at fe64d19
	test("[R-07] F6: Rapid Attacks II moved from Pounce (user) to Devour (guide) is a remove and an add; synthetic quality-only diff is one gem-level unit", async () => {
		const d = await diffXml(xmlOf("F6/guide.txt"), xmlOf("F6/user.txt"));
		const lines = skillUnits(d).map(brief);
		expect(lines).toContain(
			"support remove WolfPouncePlayer#1 SupportRapidAttacksPlayerTwo#1",
		);
		expect(lines).toContain(
			"support add WyvernDevourPlayer#1 SupportRapidAttacksPlayerTwo#1",
		);
		// Quality-only gem-level unit (synthetic edit on F6/user Ghost Dance: quality 23 vs 20).
		const orig = xmlOf("F6/user.txt");
		const qGuide = editGroup(orig, "GhostDancePlayer", (b) =>
			editGem(b, "GhostDancePlayer", (t) =>
				t.replace('quality="20"', 'quality="23"'),
			),
		);
		expect(qGuide).not.toBe(orig);
		const qUnits = skillUnits(await diffXml(qGuide, orig));
		expect(qUnits.map(brief)).toEqual([
			"level GhostDancePlayer#1 GhostDancePlayer#1",
		]);
		expect(qUnits[0]).toMatchObject({
			causes: ["quality"],
			guide: { level: 18, quality: 23 },
			user: { level: 18, quality: 20 },
		});
	});

	test("[R-07] synthetic (F6): duplicate Default Attack XML groups merge into one granted group in PoB2 with support adds and no group unit", async () => {
		const orig = xmlOf("F6/guide.txt");
		const sup1 = orig.match(gemLine("SupportCloseCombatPlayerTwo"))?.[0] ?? "";
		const sup2 =
			orig.match(gemLine("SupportMagnifiedAreaPlayerTwo"))?.[0] ?? "";
		expect(sup1).not.toBe("");
		expect(sup2).not.toBe("");
		const daGem =
			'\t\t\t\t<Gem corruptLevel="0" corrupted="false" count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gem/SkillGemPlayerDefaultQuarterstaff" level="20" nameSpec="Quarterstaff Strike" quality="0" skillId="MeleeQuarterstaffPlayer" variantId="PlayerDefaultQuarterstaff"/>\n';
		const daBlock =
			'\t\t\t<Skill enabled="true" includeInFullDPS="nil" label="" mainActiveSkill="nil" mainActiveSkillCalcs="nil" set1="true" set2="false" set3="false" slot="Weapon 1" source="Default Attack">\n' +
			daGem +
			sup1 +
			sup2 +
			"\t\t\t</Skill>\n";
		const guide = orig.replace("</SkillSet>", `${daBlock}\t\t</SkillSet>`);
		expect(guide).not.toBe(orig);
		const d = await diffXml(guide, orig);
		const lines = skillUnits(d).map(brief);
		expect(lines.filter((l) => l.startsWith("group "))).toEqual([]);
		expect(lines).toEqual([
			"support add MeleeQuarterstaffPlayer#1 SupportCloseCombatPlayerTwo#1",
			"support add MeleeQuarterstaffPlayer#1 SupportMagnifiedAreaPlayerTwo#1",
		]);
		// Generated gem is skipped: no gem-level unit for it.
		expect(
			skillUnits(d).filter(
				(u) =>
					u.kind === "gem-level" && u.groupKey === "MeleeQuarterstaffPlayer",
			),
		).toEqual([]);
	});

	test("[R-07] synthetic (F4): two Cast on Critical groups pair by gem overlap, regardless of order", async () => {
		// Build guide (#1 = Meta + Bone Cage, #2 = Meta + Thunderstorm) vs user (#1 = Meta + Thunderstorm, #2 = Meta + Bone Cage)
		// with distinct support sets so each matching pair has higher gem overlap than the crossed pair.
		const orig = xmlOf("F4/user.txt");
		const metaBone = (metaLvl: number, spellLvl: number) =>
			'\t\t\t<Skill enabled="true" includeInFullDPS="false" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" slot="">\n' +
			`\t\t\t\t<Gem enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SkillGemMetaCastOnCrit" level="${metaLvl}" nameSpec="Cast on Critical" quality="20" skillId="MetaCastOnCritPlayer"/>\n` +
			`\t\t\t\t<Gem enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SkillGemBoneCage" level="${spellLvl}" nameSpec="Bone Cage" quality="20" skillId="BoneCagePlayer"/>\n` +
			'\t\t\t\t<Gem enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SupportGemAstralProjection" level="1" nameSpec="Astral Projection" quality="0" skillId="SupportAstralProjectionPlayer"/>\n' +
			'\t\t\t\t<Gem enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SupportGemConcentratedArea" level="1" nameSpec="Concentrated Area" quality="0" skillId="SupportConcentratedAreaPlayer"/>\n' +
			"\t\t\t</Skill>\n";
		const user = orig.replace(
			"</SkillSet>",
			`${metaBone(18, 17)}\t\t</SkillSet>`,
		);
		expect(user).not.toBe(orig);
		// Put Meta+BoneCage BEFORE existing Meta+Thunderstorm on the guide side, with different levels.
		const withGuideBone = orig.replace(
			/<Skill\b[^>]*>(?:(?!<\/Skill>)[\s\S])*?skillId="MetaCastOnCritPlayer"[\s\S]*?<\/Skill>/,
			(m) =>
				`${metaBone(20, 19)}\t\t\t${m
					.replace(
						'skillId="MetaCastOnCritPlayer"',
						'skillId="MetaCastOnCritPlayer"',
					)
					.replace(/level="14"/, 'level="19"')
					.replace(/level="13"/, 'level="18"')}`,
		);
		expect(withGuideBone).not.toBe(orig);
		const d = await diffXml(withGuideBone, user);
		const units = skillUnits(d);
		const lines = units.map(brief);
		// No support or group unit for either Meta group: the paired groups have identical gem sets.
		expect(
			lines.filter((l) => /^(support|group) .*MetaCastOnCritPlayer/.test(l)),
		).toEqual([]);
		// Gem-level units, user group order (#1 = Thunderstorm, #2 = Bone Cage).
		const meta = units.filter(
			(u) => u.kind === "gem-level" && u.groupKey === "MetaCastOnCritPlayer",
		);
		expect(meta.map(brief)).toEqual([
			"level MetaCastOnCritPlayer#1 MetaCastOnCritPlayer#1",
			"level MetaCastOnCritPlayer#1 ThunderstormPlayer#1",
			"level MetaCastOnCritPlayer#2 MetaCastOnCritPlayer#1",
			"level MetaCastOnCritPlayer#2 BoneCagePlayer#1",
		]);
		expect(meta.map((u) => (u as { guide: unknown }).guide)).toMatchObject([
			{ level: 19, quality: 0 },
			{ level: 18, quality: 0 },
			{ level: 20, quality: 20 },
			{ level: 19, quality: 20 },
		]);
		expect(meta.map((u) => (u as { user: unknown }).user)).toMatchObject([
			{ level: 14, quality: 0 },
			{ level: 13, quality: 0 },
			{ level: 18, quality: 20 },
			{ level: 17, quality: 20 },
		]);
	});

	test("[R-07] synthetic: equal builds and a regenerated bare granted group give no skill units", async () => {
		const orig = xmlOf("F7/user.txt");
		expect(skillUnits(await diffXml(orig, orig))).toEqual([]);
		// The Item:15 Gale Needle group has only its generated gem; PoB2 rebuilds it from the item.
		const noGenerated = orig.replace(
			/<Skill\b[^>]*\bsource="Item:15:[^>]*>(?:(?!<\/Skill>)[\s\S])*<\/Skill>\r?\n?/,
			"",
		);
		expect(noGenerated).not.toBe(orig);
		expect(skillUnits(await diffXml(noGenerated, orig))).toEqual([]);
	});

	test("[R-07] synthetic: a disabled support gem is one toggle unit", async () => {
		const orig = xmlOf("F4/user.txt");
		const guide = editGroup(orig, "ThrashingVinesPlayer", (b) =>
			editGem(b, "SupportHeftPlayer", (t) =>
				t.replace('enabled="true"', 'enabled="false"'),
			),
		);
		expect(guide).not.toBe(orig);
		const units = skillUnits(await diffXml(guide, orig));
		expect(units.map(brief)).toEqual([
			"support toggle ThrashingVinesPlayer#1 SupportHeftPlayer#1",
		]);
		expect(units[0]).toMatchObject({
			guide: { enabled: false },
			user: { enabled: true },
		});
	});

	test("[R-07] synthetic: a disabled group is one skill-group toggle unit", async () => {
		const orig = xmlOf("F4/user.txt");
		const guide = editGroup(orig, "ThrashingVinesPlayer", (b) =>
			b.replace(/^(<Skill\b[^>]*?)enabled="true"/, '$1enabled="false"'),
		);
		expect(guide).not.toBe(orig);
		const units = skillUnits(await diffXml(guide, orig));
		expect(units.map(brief)).toEqual(["group toggle ThrashingVinesPlayer#1"]);
		expect(units[0]).toMatchObject({
			guide: { enabled: false },
			user: { enabled: true },
		});
	});

	test("[R-07] synthetic: disabling the only active gem leaves a null-key group, so the user's group is removed and a null-key group is added", async () => {
		const orig = xmlOf("F4/user.txt");
		const guide = editGroup(orig, "ThrashingVinesPlayer", (b) =>
			editGem(b, "ThrashingVinesPlayer", (t) =>
				t.replace('enabled="true"', 'enabled="false"'),
			),
		);
		expect(guide).not.toBe(orig);
		const units = skillUnits(await diffXml(guide, orig));
		expect(units.map(brief)).toEqual([
			"group remove ThrashingVinesPlayer#1",
			"group add null#1",
		]);
		expect(units[1]).toMatchObject({ key: null, name: "" });
	});

	test("[R-07] synthetic: a duplicated support is one add unit with occurrence 2", async () => {
		const orig = xmlOf("F4/user.txt");
		const guide = editGroup(orig, "ThrashingVinesPlayer", (b) => {
			const line = b.match(gemLine("SupportHeftPlayer"))?.[0] ?? "";
			expect(line).not.toBe("");
			return b.replace(line, line + line);
		});
		expect(guide).not.toBe(orig);
		expect(skillUnits(await diffXml(guide, orig)).map(brief)).toEqual([
			"support add ThrashingVinesPlayer#1 SupportHeftPlayer#2",
		]);
	});

	test("[R-07] synthetic: level and quality changed together on Thrashing Vines is one gem-level unit", async () => {
		const orig = xmlOf("F4/user.txt");
		const guide = editGroup(orig, "ThrashingVinesPlayer", (b) =>
			editGem(b, "ThrashingVinesPlayer", (t) =>
				t
					.replace('level="14"', 'level="19"')
					.replace('quality="20"', 'quality="10"'),
			),
		);
		expect(guide).not.toBe(orig);
		const units = skillUnits(await diffXml(guide, orig));
		expect(units.map(brief)).toEqual([
			"level ThrashingVinesPlayer#1 ThrashingVinesPlayer#1",
		]);
		expect(units[0]).toMatchObject({
			guide: { level: 19, quality: 10 },
			user: { level: 14, quality: 20 },
		});
	});

	test("[R-07] synthetic: a support moved from Thrashing Vines (user) to Entangle (guide) is an add in Entangle then a remove in Thrashing Vines", async () => {
		const orig = xmlOf("F4/user.txt");
		let line = "";
		const stripped = editGroup(orig, "ThrashingVinesPlayer", (b) => {
			line = b.match(gemLine("SupportConcentratedAreaPlayer"))?.[0] ?? "";
			expect(line).not.toBe("");
			return b.replace(line, "");
		});
		const guide = editGroup(stripped, "EntanglePlayer", (b) =>
			b.replace(
				/(\s*)<\/Skill>$/,
				(_m, ws: string) => `\n${line.trimEnd()}${ws}</Skill>`,
			),
		);
		expect(guide).not.toBe(orig);
		// User order: Entangle (group 3) comes before Thrashing Vines (group 5).
		expect(skillUnits(await diffXml(guide, orig)).map(brief)).toEqual([
			"support add EntanglePlayer#1 SupportConcentratedAreaPlayer#1",
			"support remove ThrashingVinesPlayer#1 SupportConcentratedAreaPlayer#1",
		]);
	});

	test("[R-07] facts: gem names equal the PoB2 GUI Skills tab (F4 guide, tiered supports)", async () => {
		const g = await host.call<Loaded>("load", { xml: xmlOf("F4/guide.txt") });
		const f = (await readFacts(host, g.buildId)) as BuildFactsWithSkills;
		const names = (first: string) =>
			f.skills.groups
				.find((x) => x.gems[0]?.name === first)
				?.gems.map((gem) => gem.name);
		// source: engine probe at fe64d19 (Data/Gems.lua names shown in SkillsTab.lua).
		expect(names("Convalescence")).toEqual([
			"Convalescence",
			"Cooldown Recovery II",
			"Second Wind II",
			"Prolonged Duration II",
			"Clarity II",
		]);
		expect(names("Thunderstorm")).toEqual([
			"Thunderstorm",
			"Living Lightning II",
			"Shock",
			"Prolonged Duration I",
			"Magnified Area II",
		]);
		expect(names("Thrashing Vines")).toEqual([
			"Thrashing Vines",
			"Concentrated Area",
			"Brutality II",
			"Heft",
			"Rapid Casting II",
			"Prolonged Duration II",
		]);
	});
	// [R-07] weapon-set assignment of a group is a unit of the weapon-sets part: tests/{unit,engine}/diff-weaponsets.test.ts
});
