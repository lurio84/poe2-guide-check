import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	type FullReport,
	GGG_NOTICE,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import {
	BOW_AND_QUIVER,
	bowShotGroup,
	equipSynthetic,
} from "./_synthetic-weapons.ts";
import { withoutUnresolvedGems } from "./_unresolved-gems.ts";

// R-32b (spec/R-32.md): partial-guide report rows for a guide rebuilt from a `.build` file.
// Target tests written by Claude before the implementation: `test.fails` until the gate removes it.
// The guide side is made like build-file-roundtrip.test.ts: a fixture guide -> PoB's exporter ->
// `fromBuildFile`. No Mobalytics or creator `.build` data is used.
// Moved off the 0.5 fixtures F1/F2 on 2026-12-21 (engine probe at the current pin, pinnacle-boss preset):
// F7 rebuilt vs F7 user has gem-level (2) and jewel (1) units (was F2); the granted-group case runs on the
// synthetic F4 bow pair of tests/engine/_synthetic-weapons.ts (was F1's Bow Shot user): rebuilt with its
// default-attack entries removed, it leaves 5 support units on the user's Bow Shot default attack
// (groupKey MeleeBowPlayer), measuredBy none / partial-guide.
// assumed: unreadable `.build` items are skipped (open maintainer ruling); no fixture item is unreadable.
// assumed: granted skills stay kept as groups (open maintainer ruling); rule 4 relies on it.

const NOTICE =
	"This product isn't affiliated with or endorsed by Grinding Gear Games in any way.";
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
// A made-up version mismatch, so the report carries a version warning line (checked below).
const version: VersionCheck = {
	tree: { guide: "1_0", user: "0_4", same: false },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: false,
	warnings: ["Passive tree version differs: guide 1_0, yours 0_4"],
};

type Loaded = { buildId: number };
type Loose = Record<string, unknown> & {
	kind: string;
	measuredBy: string;
	reason?: string;
};
type PartialCompare = CompareReport & {
	basis: CompareReport["basis"] & { guideSource?: string };
	partialGuide?: { notMeasured: { what: string; reason: string }[] };
};
type Built = {
	compare: PartialCompare;
	full: FullReport;
	md: string;
	html: string;
	json: Record<string, unknown>;
	summary: string;
	guideXml: string;
};

async function rebuiltGuide(
	host: EngineHost,
	guideXml: string,
	dropDefaultAttacks: boolean,
): Promise<string> {
	// PoB2's exporter crashes on a gem it cannot resolve (BuildExportPoE2.lua:155): drop such gem
	// elements before exporting (tests/engine/_unresolved-gems.ts). A game `.build` never holds one.
	const clean = await withoutUnresolvedGems(host, guideXml);
	const orig = await host.call<Loaded>("load", { xml: clean.xml });
	const out = await host.call<{ json: string }>("exportBuildFile", {
		buildId: orig.buildId,
	});
	const raw = JSON.parse(out.json) as { skills: { id: string }[] };
	// Real game files carry no granted-skill entry (FINDINGS 2026-12-12); PoB's exporter writes
	// the default attack, so drop it to make the file look like a game one.
	if (dropDefaultAttacks)
		raw.skills = raw.skills.filter((s) => !/PlayerDefault/.test(s.id));
	const rebuilt = await host.call<{ xml: string }>("fromBuildFile", {
		build: parseBuildFile(JSON.stringify(raw)),
	});
	return rebuilt.xml;
}

/** Fixture pair `pair`, or explicit guide and user XML (synthetic pairs). */
async function build(
	host: EngineHost,
	pair: string | { guide: string; user: string },
	dropDefaultAttacks: boolean,
): Promise<Built> {
	const sides =
		typeof pair === "string"
			? { guide: xmlOf(`${pair}/guide.txt`), user: xmlOf(`${pair}/user.txt`) }
			: pair;
	const guideXml = await rebuiltGuide(host, sides.guide, dropDefaultAttacks);
	const compare = (await compareReport(
		host,
		guideXml,
		sides.user,
		// biome-ignore lint/suspicious/noExplicitAny: option added by R-32b
		{ preset: "pinnacle-boss", guideSource: "build-file" } as any,
	)) as PartialCompare;
	const full = buildFullReport(compare, version);
	return {
		compare,
		full,
		md: renderMarkdown(full),
		html: renderHtml(full),
		json: JSON.parse(JSON.stringify(reportJson(compare, full))),
		summary: summarize(compare, "r.json", {
			notice: GGG_NOTICE,
			versionWarnings: version.warnings,
		}),
		guideXml,
	};
}

const units = (c: CompareReport) => c.units as unknown as Loose[];
const whats = (c: PartialCompare) =>
	(c.partialGuide?.notMeasured ?? []).map((n) => n.what);
const plain = (html: string) =>
	html
		.replace(/<[^>]*>/g, " ")
		.replace(/&#39;/g, "'")
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&amp;/g, "&");

/** Slots whose guide item is a unique in the rebuilt XML (rebuilt from a name only). */
function uniqueSlots(xml: string): string[] {
	const uniqueIds = new Set<string>();
	for (const m of xml.matchAll(/<Item id="(\d+)"[^>]*>([\s\S]*?)<\/Item>/g)) {
		if (/Rarity: UNIQUE/i.test(m[2] ?? "")) uniqueIds.add(m[1] as string);
	}
	const slots: string[] = [];
	for (const m of xml.matchAll(
		/<Slot [^>]*name="([^"]+)"[^>]*itemId="(\d+)"/g,
	)) {
		if (uniqueIds.has(m[2] as string)) slots.push(m[1] as string);
	}
	return slots;
}

/**
 * R-32e rule 7: a support used once in the guide file that gives no support unit on the untouched
 * compare, so the user has it on the paired group and skipping it guide-side would read as "remove".
 */
function pickMatchedSupport(
	skills: { id: string; support_skills?: string[] }[],
	built: Built,
): { gameId: string; name: string } | undefined {
	const userXml = xmlOf("F4/user.txt");
	const inUser = (gameId: string) => userXml.includes(`gemId="${gameId}"`);
	// Only groups whose active gem the user also has (a guide-only group gives a group unit, not
	// support units), and only supports the user also has.
	const allSupports = skills.flatMap((s) => s.support_skills ?? []);
	const candidates = skills
		.filter((s) => inUser(s.id))
		.flatMap((s) => (s.support_skills ?? []).filter(inUser));
	const supportNames = new Set(
		units(built.compare)
			.filter((u) => u.kind === "support")
			.map((u) => String(u.name)),
	);
	for (const gameId of candidates) {
		if (allSupports.filter((x) => x === gameId).length !== 1) continue;
		const tag = [...built.guideXml.matchAll(/<Gem [^>]*>/g)]
			.map((m) => m[0])
			.find((t) => t.includes(`gemId="${gameId}"`));
		const name = tag?.match(/nameSpec="([^"]+)"/)?.[1];
		if (name && !supportNames.has(name)) return { gameId, name };
	}
	return undefined;
}

/**
 * R-32e rule 7b: a guide group the F4 user lacks entirely (its active gem is not in the user's
 * build) that has a support, with the support's id and the group's active gem name.
 */
function pickGuideOnlyGroup(
	skills: { id: string; support_skills?: string[] }[],
	built: Built,
): { gameId: string; skill: string } | undefined {
	const userXml = xmlOf("F4/user.txt");
	for (const s of skills) {
		if (userXml.includes(`gemId="${s.id}"`)) continue;
		const support = s.support_skills?.[0];
		if (!support) continue;
		const tag = [...built.guideXml.matchAll(/<Gem [^>]*>/g)]
			.map((m) => m[0])
			.find((t) => t.includes(`gemId="${s.id}"`));
		const skill = tag?.match(/nameSpec="([^"]+)"/)?.[1];
		const hasAdd = units(built.compare).some(
			(u) => u.kind === "skill-group" && u.op === "add" && u.name === skill,
		);
		if (skill && hasAdd) return { gameId: support, skill };
	}
	return undefined;
}

describe("R-32b partial-guide report", () => {
	let host: EngineHost;
	let f4: Built;
	beforeAll(async () => {
		host = new EngineHost();
		f4 = await build(host, "F4", false);
	}, 300_000);
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-32b] F4: marker in JSON and summary, partial guide stated in Markdown and HTML", () => {
		expect(f4.compare.basis.guideSource).toBe("build-file");
		expect(
			(f4.json.basis as { guideSource?: string } | undefined)?.guideSource,
		).toBe("build-file");
		const sum = JSON.parse(f4.summary) as { basis?: { guideSource?: string } };
		expect(sum.basis?.guideSource).toBe("build-file");
		expect(f4.md).toMatch(/partial guide/i);
		expect(plain(f4.html)).toMatch(/partial guide/i);
		expect(f4.summary).toMatch(/partial guide/i);
	});

	test("[R-32b] F7: gem levels, jewels, anoints and quest rewards are not measured and listed", async () => {
		const f7 = await build(host, "F7", false);
		const u = units(f7.compare);
		const kinds: [string, (x: Loose) => boolean][] = [
			["gem-level", (x) => x.kind === "gem-level"],
			["jewel", (x) => x.kind === "jewel"],
			["anoint", (x) => x.kind === "anoint"],
			[
				"quest-reward",
				(x) => x.kind === "config" && String(x.key ?? "").startsWith("quest"),
			],
		];
		// Probe: F7 has gem-level and jewel units (F4 user has 0 jewels); the test would be vacuous without them.
		expect(u.some((x) => x.kind === "gem-level")).toBe(true);
		expect(u.some((x) => x.kind === "jewel")).toBe(true);
		for (const [what, pick] of kinds) {
			const hit = u.filter(pick);
			for (const x of hit) {
				expect(x.measuredBy, `${what} ${JSON.stringify(x.key ?? x.name)}`).toBe(
					"none",
				);
				expect(x.reason).toBe("partial-guide");
			}
			if (hit.length > 0) expect(whats(f7.compare)).toContain(what);
		}
		for (const n of f7.compare.partialGuide?.notMeasured ?? [])
			expect(n.reason.length, n.what).toBeGreaterThan(10);
		const ranked = f7.full.rankedDifferences;
		expect(ranked.filter((e) => e.category === "gem-level")).toEqual([]);
		expect(ranked.filter((e) => e.category === "jewel")).toEqual([]);
		expect(ranked.filter((e) => e.category === "anoint")).toEqual([]);
		expect(ranked.filter((e) => e.key.startsWith("jewel:"))).toEqual([]);
		expect(ranked.filter((e) => e.key.startsWith("config:quest"))).toEqual([]);
	}, 300_000);

	test("[R-32b] F4: item rows keep DPS, EHP not measured; unique-by-name slots not ranked; weapon rows flagged", () => {
		const ranked = f4.full.rankedDifferences;
		const itemRows = ranked.filter(
			(e) => e.key.startsWith("slot:") || e.category === "item",
		);
		expect(itemRows.length).toBeGreaterThan(0);
		for (const e of itemRows) expect(e.ehpNotMeasured, e.key).toBe(true);
		expect(whats(f4.compare)).toContain("item-ehp");
		const uniques = uniqueSlots(f4.guideXml);
		expect(uniques.length).toBeGreaterThan(0); // F4 guide has unique items
		for (const slot of uniques)
			expect(ranked.map((e) => e.key)).not.toContain(`slot:${slot}`);
		const weapon = ranked.filter((e) => e.key.startsWith("slot:Weapon"));
		for (const e of weapon)
			expect(e.flags, e.key).toContain("partial-guide-understated");
	});

	test("[R-32b] F4: guide totals suppressed, user side kept", () => {
		expect(f4.full.plainSummary).toBeUndefined();
		expect(f4.json.plainSummary).toBeUndefined();
		expect(f4.md).not.toMatch(/In short/);
		expect(whats(f4.compare)).toContain("guide-totals");
		// Each profile pair keeps the user's side only (stripGuideProfiles).
		const profiles = f4.compare.profiles as
			| Record<string, { guide?: unknown; user?: unknown }>
			| undefined;
		expect(profiles).toBeDefined();
		const pairs = Object.entries(profiles ?? {});
		expect(pairs.map(([k]) => k).sort()).toEqual([
			"guideConfig",
			"pobDefault",
			"realistic",
		]);
		for (const [key, pair] of pairs) {
			expect(pair.guide, key).toBeUndefined();
			expect(pair.user, key).toBeDefined();
		}
	});

	test("[R-32b] F4: kept rows and invariants (notice, version warning, parity)", () => {
		const ranked = f4.full.rankedDifferences;
		expect(ranked.some((e) => e.category === "Tree")).toBe(true);
		for (const out of [f4.md, plain(f4.html), f4.summary])
			expect(out).toContain(NOTICE);
		expect(f4.md).toContain("Passive tree version differs");
		expect(f4.summary).toContain("Passive tree version differs");
		// Markdown <-> JSON: every ranked entry is in the Markdown, and every unit the JSON marks
		// partial-guide is not ranked.
		for (const e of ranked)
			expect(f4.md, e.key).toContain(e.name.replace(/\|/g, "\\|"));
		const jsonUnits = (f4.json.units as Loose[]).filter(
			(x) => x.reason === "partial-guide",
		);
		expect(jsonUnits.length).toBeGreaterThan(0);
	});

	test("[R-32b] F4 bow pair: supports on a default attack the file lacks are not measured (granted-group)", async () => {
		const bowPair = await build(
			host,
			{
				guide: equipSynthetic(
					xmlOf("F4/guide.txt"),
					BOW_AND_QUIVER,
					bowShotGroup(2),
				),
				user: equipSynthetic(
					xmlOf("F4/user.txt"),
					BOW_AND_QUIVER,
					bowShotGroup(5),
				),
			},
			true,
		);
		const bow = units(bowPair.compare).filter(
			(x) =>
				(x.kind === "support" || x.kind === "gem-level") &&
				x.groupKey === "MeleeBowPlayer",
		);
		expect(bow.length).toBe(5); // probe: Bleed III, Armour Break, Brutality I, Blinding Potency, Culling Strike II
		for (const x of bow) {
			expect(x.measuredBy).toBe("none");
			expect(x.reason).toBe("partial-guide");
		}
		expect(whats(bowPair.compare)).toContain("granted-group");
		for (const e of bowPair.full.rankedDifferences)
			expect(e.name, e.key).not.toMatch(/Bow Shot/);
		// Groups the file carries keep their support rows (Thrashing Vines' supports measured by the loop in the probe).
		expect(
			units(bowPair.compare).some(
				(x) =>
					x.kind === "support" &&
					x.groupKey === "ThrashingVinesPlayer" &&
					x.measuredBy === "loop",
			),
		).toBe(true);
	}, 300_000);
	// R-32e (maintainer ruling 2026-12-13): a guide item the file names but that could not be rebuilt
	// (unknown unique, unreadable text) leaves its slot empty; that slot must not read as "the guide
	// has nothing there".
	test("[R-32e] F4: a guide slot whose .build item was skipped is not measured and not ranked", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F4/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const raw = JSON.parse(out.json) as {
			inventory_slots: {
				inventory_id: string;
				additional_text?: string;
				unique_name?: string;
			}[];
		};
		// A non-weapon, non-flask, non-charm item that is not a unique (unique text is 175,96,37).
		const target = raw.inventory_slots.find(
			(s) =>
				!/^(Weapon|Offhand|Flask|Charm)/i.test(s.inventory_id) &&
				!(s.additional_text ?? "").includes("175, 96, 37"),
		);
		expect(
			target,
			"F4 export has a non-unique armour or jewellery item",
		).toBeDefined();
		if (!target) return;
		delete target.additional_text;
		target.unique_name = "No Such Unique R32e";
		const rebuilt = await host.call<{ xml: string; skippedSlots?: string[] }>(
			"fromBuildFile",
			{ build: parseBuildFile(JSON.stringify(raw)) },
		);
		const slot = rebuilt.skippedSlots?.[0];
		expect(slot).toBeDefined();
		if (!slot) return;
		// Not vacuous: the untouched F4 compare has an item unit or a slot row on that slot.
		const had =
			units(f4.compare).some((u) => u.kind === "item" && u.slot === slot) ||
			f4.full.rankedDifferences.some((e) => e.key === `slot:${slot}`);
		expect(had, `F4 has rows on ${slot}`).toBe(true);
		const compare = (await compareReport(
			host,
			rebuilt.xml,
			xmlOf("F4/user.txt"),
			{
				preset: "pinnacle-boss",
				guideSource: "build-file",
				guideSkippedSlots: rebuilt.skippedSlots,
			},
		)) as PartialCompare;
		const full = buildFullReport(compare, version);
		for (const u of units(compare)) {
			if (u.kind !== "item" || u.slot !== slot) continue;
			expect(u.measuredBy, String(u.key)).toBe("none");
			expect(u.reason, String(u.key)).toBe("partial-guide");
		}
		expect(full.rankedDifferences.map((e) => e.key)).not.toContain(
			`slot:${slot}`,
		);
		expect(whats(compare)).toContain("skipped-item");
	}, 300_000);

	// R-32e rule 7 (maintainer ruling 2026-12-14): a support the guide file names but PoB lacks is
	// skipped on the guide side; the user's copy of it must not read as "the guide does not use it".
	test("[R-32e] F4: the user's supports on a guide group that lost an unknown support are not measured or ranked", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F4/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const raw = JSON.parse(out.json) as {
			skills: { id: string; support_skills?: string[] }[];
		};
		const picked = pickMatchedSupport(raw.skills, f4);
		expect(picked, "F4 has a guide support the user matches").toBeDefined();
		if (!picked) return;
		const { gameId, name } = picked;
		for (const s of raw.skills)
			s.support_skills = (s.support_skills ?? []).map((x) =>
				x === gameId ? "Metadata/Items/Gems/SupportGemNoSuchR32e" : x,
			);
		const rebuilt = await host.call<{
			xml: string;
			skippedSupports?: { skill: string; gameId: string }[];
		}>("fromBuildFile", { build: parseBuildFile(JSON.stringify(raw)) });
		expect(rebuilt.skippedSupports?.length).toBe(1);
		const compare = (await compareReport(
			host,
			rebuilt.xml,
			xmlOf("F4/user.txt"),
			{
				preset: "pinnacle-boss",
				guideSource: "build-file",
				guideSkippedSupports: rebuilt.skippedSupports,
				// biome-ignore lint/suspicious/noExplicitAny: option added by R-32e rule 7
			} as any,
		)) as PartialCompare;
		const full = buildFullReport(compare, version);
		const removes = units(compare).filter(
			(u) => u.kind === "support" && u.op === "remove" && u.name === name,
		);
		expect(
			removes.length,
			`the user's ${name} now has no guide match`,
		).toBeGreaterThan(0);
		// Fix round 1: every support unit on that group pair (add, remove, toggle) is not measured.
		const group = removes[0] as Loose;
		const onGroup = units(compare).filter(
			(u) =>
				u.kind === "support" &&
				u.groupKey === group.groupKey &&
				u.groupOccurrence === group.groupOccurrence,
		);
		for (const u of onGroup) {
			expect(u.measuredBy, `${String(u.op)} ${String(u.name)}`).toBe("none");
			expect(u.reason, String(u.name)).toBe("partial-guide");
		}
		expect(
			full.rankedDifferences.filter(
				(e) => /support/i.test(e.category) && e.name.includes(name),
			),
		).toEqual([]);
		// Rule 7c: the only group that lost a support here is paired, so no ranked row may carry the
		// guide-only flag (its group row is out of the ranking instead).
		expect(
			full.rankedDifferences.filter((e) =>
				e.flags.includes("partial-guide-skipped-support"),
			),
		).toEqual([]);
		expect(whats(compare)).toContain("skipped-support");
	}, 300_000);

	// R-32e rule 7b (maintainer ruling 2026-12-14): adding a guide group that lost a support stays
	// measured but is flagged as possibly understated.
	test("[R-32e] F4: a guide-only group that lost an unknown support is measured and flagged partial-guide-skipped-support", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F4/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const raw = JSON.parse(out.json) as {
			skills: { id: string; support_skills?: string[] }[];
		};
		const picked = pickGuideOnlyGroup(raw.skills, f4);
		expect(picked, "F4 has a guide-only group with a support").toBeDefined();
		if (!picked) return;
		const before = units(f4.compare).find(
			(u) =>
				u.kind === "skill-group" && u.op === "add" && u.name === picked.skill,
		);
		expect(
			before,
			`F4 has a skill-group add for ${picked.skill}`,
		).toBeDefined();
		for (const s of raw.skills)
			s.support_skills = (s.support_skills ?? []).map((x) =>
				x === picked.gameId ? "Metadata/Items/Gems/SupportGemNoSuchR32e" : x,
			);
		const rebuilt = await host.call<{
			xml: string;
			skippedSupports?: { skill: string; gameId: string }[];
		}>("fromBuildFile", { build: parseBuildFile(JSON.stringify(raw)) });
		expect(rebuilt.skippedSupports?.map((s) => s.skill)).toContain(
			picked.skill,
		);
		const compare = (await compareReport(
			host,
			rebuilt.xml,
			xmlOf("F4/user.txt"),
			{
				preset: "pinnacle-boss",
				guideSource: "build-file",
				guideSkippedSupports: rebuilt.skippedSupports,
				// biome-ignore lint/suspicious/noExplicitAny: option added by R-32e rule 7
			} as any,
		)) as PartialCompare;
		const full = buildFullReport(compare, version);
		const unit = units(compare).find(
			(u) =>
				u.kind === "skill-group" && u.op === "add" && u.name === picked.skill,
		);
		expect(unit).toBeDefined();
		expect(unit?.measuredBy).not.toBe("none");
		expect((unit?.flags as string[] | undefined) ?? []).toContain(
			"partial-guide-skipped-support",
		);
		const json = JSON.stringify(reportJson(compare, full));
		expect(json).toContain("partial-guide-skipped-support");
		const ranked = full.rankedDifferences.filter((e) =>
			e.name.includes(picked.skill),
		);
		for (const e of ranked)
			expect(e.flags, e.name).toContain("partial-guide-skipped-support");
		if (ranked.length > 0)
			expect(renderMarkdown(full)).toMatch(
				/partial-guide-skipped-support` = .*not know yet/,
			);
	}, 300_000);

	// R-32e rule 7c (review round 1 of 7b): in one compare, a paired group and a guide-only group both
	// lose a support. The paired group's `group:<n>` row leaves the ranking; the guide-only group stays
	// ranked with the flag.
	test("[R-32e] F4: rule 7c, a paired group that lost an unknown support has no ranked group row while a guide-only group is flagged", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F4/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const raw = JSON.parse(out.json) as {
			skills: { id: string; support_skills?: string[] }[];
		};
		const paired = pickMatchedSupport(raw.skills, f4);
		const guideOnly = pickGuideOnlyGroup(raw.skills, f4);
		expect(paired, "F4 has a guide support the user matches").toBeDefined();
		expect(guideOnly, "F4 has a guide-only group with a support").toBeDefined();
		if (!paired || !guideOnly) return;
		const lost = new Set([paired.gameId, guideOnly.gameId]);
		for (const s of raw.skills)
			s.support_skills = (s.support_skills ?? []).map((x) =>
				lost.has(x) ? `Metadata/Items/Gems/SupportGemNoSuchR32e${x.length}` : x,
			);
		const rebuilt = await host.call<{
			xml: string;
			skippedSupports?: { skill: string; gameId: string }[];
		}>("fromBuildFile", { build: parseBuildFile(JSON.stringify(raw)) });
		expect(rebuilt.skippedSupports?.length).toBeGreaterThanOrEqual(2);
		const compare = (await compareReport(
			host,
			rebuilt.xml,
			xmlOf("F4/user.txt"),
			{
				preset: "pinnacle-boss",
				guideSource: "build-file",
				guideSkippedSupports: rebuilt.skippedSupports,
				// biome-ignore lint/suspicious/noExplicitAny: option added by R-32e rule 7
			} as any,
		)) as PartialCompare;
		const full = buildFullReport(compare, version);
		// Every `group:<n>` row the filter excluded is absent from the ranking, with no flag on it.
		const excluded = compare.rows.filter(
			(r) => /^group:\d+$/.test(r.key) && r.partialGuideExcluded,
		);
		expect(excluded.length, "a paired group row is excluded").toBeGreaterThan(
			0,
		);
		const rankedKeys = full.rankedDifferences.map((e) => e.key);
		for (const r of excluded) {
			expect(rankedKeys, r.key).not.toContain(r.key);
			expect(r.flags ?? [], r.key).not.toContain(
				"partial-guide-skipped-support",
			);
		}
		// The flag stays on the guide-only group's add unit and on no paired group.
		const unit = units(compare).find(
			(u) =>
				u.kind === "skill-group" &&
				u.op === "add" &&
				u.name === guideOnly.skill,
		);
		expect((unit?.flags as string[] | undefined) ?? []).toContain(
			"partial-guide-skipped-support",
		);
		expect(whats(compare)).toContain("skipped-support");
	}, 300_000);

	// R-32e review round 1: the MCP summary lists no item mods for a skipped guide slot (it would read
	// as `guide: []`), and the checklist does not show the guide side as empty.
	test("[R-32e] F4: a skipped guide slot has no MCP itemMods entry and is not shown as empty", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F4/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const raw = JSON.parse(out.json) as {
			inventory_slots: {
				inventory_id: string;
				additional_text?: string;
				unique_name?: string;
			}[];
		};
		const target = raw.inventory_slots.find(
			(s) =>
				/^(Helm|BodyArmour|Gloves|Boots)/.test(s.inventory_id) &&
				!(s.additional_text ?? "").includes("175, 96, 37"),
		);
		expect(target, "F4 export has a non-unique armour item").toBeDefined();
		if (!target) return;
		delete target.additional_text;
		target.unique_name = "No Such Unique R32e";
		const rebuilt = await host.call<{ xml: string; skippedSlots: string[] }>(
			"fromBuildFile",
			{ build: parseBuildFile(JSON.stringify(raw)) },
		);
		const slot = rebuilt.skippedSlots[0] as string;
		expect(rebuilt.skippedSlots).toHaveLength(1);
		const compare = (await compareReport(
			host,
			rebuilt.xml,
			xmlOf("F4/user.txt"),
			{
				preset: "pinnacle-boss",
				guideSource: "build-file",
				guideSkippedSlots: rebuilt.skippedSlots,
			},
		)) as PartialCompare;
		// Not vacuous: the user wears an item there, so an item unit exists on the slot.
		expect(
			units(compare).some(
				(u) => u.kind === "item" && u.slot === slot && u.user !== null,
			),
		).toBe(true);
		const full = buildFullReport(compare, version);
		const summary = JSON.parse(
			summarize(compare, "r.json", {
				notice: GGG_NOTICE,
				versionWarnings: version.warnings,
			}),
		) as { itemMods?: Record<string, unknown> };
		expect(Object.keys(summary.itemMods ?? {})).not.toContain(slot);
		const md = renderMarkdown(full);
		const line = md.split("\n").find((l) => l.startsWith(`- item (${slot}):`));
		expect(line).toBeDefined();
		expect(line).toContain("-> (guide item not rebuilt)");
		expect(plain(renderHtml(full))).toContain("(guide item not rebuilt)");
	}, 300_000);
});
