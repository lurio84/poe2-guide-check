import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { PresetName } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// Choice nodes (PoB2 `isMultipleChoiceVariant`; rules: spec R-07-choice, R-08-choice,
// R-09q). No fixture pair holds one with two different choices, so each build here is a fixture
// whose saved `<VariantOverride>` was edited, which is what PoB writes when a player picks another
// option. Expected numbers are PoB's own `calc` on the build with the choice really made.
//
// The tests read only the report (units, ranked differences, Markdown) and the bridge's `load`,
// `facts` and `calc`; how the choice is switched and measured is left open.
//
// The target tests carry the sub-rule tag ([R-07-choice], [R-08-choice], [R-09q]), not the bare ID:
// R-07, R-08 and R-09 are marked passing, and features-status-consistency.test.ts refuses `.fails`
// under a passing ID (same as [R-04a-patch] before it went live).

type Side = "guide" | "user";
type Option = { effectId: number; name: string; stats: string[] };
type TreeNode = { name: string; ascendancyName?: string; options?: Option[] };
type Unit = CompareReport["units"][number];
type Output = Record<string, number>;

const TREE = (
	JSON.parse(
		readFileSync(
			join(runtimePaths().pob2, "src", "TreeData", "1_0", "tree.json"),
			"utf8",
		),
	) as { nodes: Record<string, TreeNode> }
).nodes;

const nodeName = (id: number): string => TREE[id]?.name ?? `no node ${id}`;
function option(id: number, effectId: number): Option {
	const o = TREE[id]?.options?.find((x) => x.effectId === effectId);
	if (!o) throw new Error(`node ${id} has no option ${effectId}`);
	return o;
}

// Deadeye, Projectile Proximity Specialisation: moves DPS, not EHP.
const PROXIMITY = 42416;
const FAR_SHOT = 59542;
const POINT_BLANK = 41875;
// Master at Arms, Formative Years: each option grants a skill. Defensive Styles: same on both sides.
const FORMATIVE_YEARS = 30726;
const SLUMBORN_CUNNING = 52303;
const DEFENSIVE_STYLES = 57008;
// Quest rewards F6's user holds.
const KARUI_LESSON = 61963;
const RAKIATAS_LESSON = 28333;
const TATTOO_NGAMAHU = 7855;
const FIRE_TATTOO = 47471;
/** Both options are called "Goddess of Justice"; only their stat differs. */
const GODDESS = 64768;
const GODDESS_MANA = 57480;
const SAME_QUEST_CHOICES = [22820, 30762, 52660, 61559];

const read = (f: string, side: Side) =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));

function edit(
	s: string,
	re: RegExp,
	to: (m: string, ...g: string[]) => string,
): string {
	if (!re.test(s)) throw new Error(`fixture edit: no match for ${re}`);
	return s.replace(re, to);
}

/** The build with `effectId` chosen on `nodeId` (allocated too when it was not). */
function choose(xml: string, nodeId: number, effectId: number): string {
	option(nodeId, effectId);
	const override = `<VariantOverride effectId="${effectId}" nodeId="${nodeId}"/>`;
	const saved = new RegExp(`<VariantOverride [^>]*nodeId="${nodeId}"[^>]*/>`);
	if (saved.test(xml)) return xml.replace(saved, override);
	return edit(
		edit(xml, /(<Spec [^>]*\bnodes=")([^"]*)"/, (_m, a, b) =>
			b?.split(",").includes(String(nodeId))
				? `${a}${b}"`
				: `${a}${b},${nodeId}"`,
		),
		/<Overrides>/,
		(m) => m + override,
	);
}

/**
 * An F7 build as a Deadeye with the way to node 42416 allocated. Ranger and Huntress start on the
 * same node, so the main tree stays; only the ascendancy nodes go.
 */
function deadeye(xml: string): string {
	const s = edit(xml, /<Spec [^>]*>/, (m) =>
		m
			.replace(/ascendClassId="\d+"/, 'ascendClassId="1"')
			.replace(/ascendancyInternalId="[^"]*"/, 'ascendancyInternalId="Ranger1"')
			.replace(/ classId="\d+"/, ' classId="2"')
			.replace(/classInternalId="\d+"/, 'classInternalId="2"')
			.replace(/\bnodes="([^"]*)"/, (_n, ids: string) => {
				const kept = ids.split(",").filter((k) => !TREE[k]?.ascendancyName);
				return `nodes="${[...kept, "46990", "61461"].join(",")}"`;
			}),
	);
	return s
		.replace(/ascendClassName="[^"]*"/, 'ascendClassName="Deadeye"')
		.replace(/ className="[^"]*"/, ' className="Ranger"');
}

const BLOOD_GROUP =
	/<Skill [^>]*>\s*<Gem [^>]*nameSpec="Blood of the Arena"[^>]*\/>\s*<\/Skill>/g;
const SUPPORT =
	'<Gem count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" gemId="Metadata/Items/Gems/SupportGemMartialTempoTwo" level="1" nameSpec="Rapid Attacks II" quality="0" skillId="SupportRapidAttacksPlayerTwo" variantId="RapidAttacksSupportTwo"/>';

const VERSION: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

const pct = (from: number, to: number) => ((to - from) / Math.abs(from)) * 100;

/** Every reported unit on this tree node. */
const unitsOn = (r: CompareReport, id: number): Unit[] =>
	r.units.filter((u) => "nodeId" in u && u.nodeId === id);
/** One side of a unit, as text. */
const sideText = (u: Unit | undefined, side: Side): string =>
	JSON.stringify((u as Record<string, unknown> | undefined)?.[side] ?? null);
/** True when `x` says all of `texts` anywhere. */
const says = (x: unknown, ...texts: string[]): boolean => {
	const s = typeof x === "string" ? x : JSON.stringify(x);
	return texts.every((t) => s.includes(t));
};
const ranked = (r: CompareReport, ...texts: string[]) =>
	buildFullReport(r, VERSION).rankedDifferences.filter((d) =>
		says(d, ...texts),
	);
const markdownLines = (r: CompareReport, ...texts: string[]) =>
	renderMarkdown(buildFullReport(r, VERSION))
		.split("\n")
		.filter((l) => says(l, ...texts));

describe("multiple-choice passive nodes", () => {
	let host: EngineHost;
	const reports = new Map<string, Promise<CompareReport>>();
	const outputs = new Map<string, Promise<Output>>();
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	/** Reports are shared between tests: one engine, each pair compared once. */
	const once = (key: string, g: string, u: string, preset?: PresetName) => {
		let p = reports.get(key);
		if (!p) {
			p = compareReport(host, g, u, preset ? { preset } : undefined);
			reports.set(key, p);
		}
		return p;
	};
	const load = async (xml: string) =>
		(await host.call<{ buildId: number }>("load", { xml, name: "oracle" }))
			.buildId;
	/** PoB's numbers for a build under its own saved config (what a report without a preset uses). */
	const calc = (xml: string) => {
		let p = outputs.get(xml);
		if (!p) {
			p = load(xml).then(
				async (buildId) =>
					(await host.call<{ output: Output }>("calc", { buildId })).output,
			);
			outputs.set(xml, p);
		}
		return p;
	};

	const userF7 = () => deadeye(read("F7", "user"));
	const userFarShot = () => choose(userF7(), PROXIMITY, FAR_SHOT);
	const userPointBlank = () => choose(userF7(), PROXIMITY, POINT_BLANK);
	/** The player of `proximityPair`: F7's user as a Deadeye, one ring slot empty. */
	const player = (effectId: number) =>
		edit(
			choose(userF7(), PROXIMITY, effectId),
			/itemId="\d+"([^>]*name="Ring 2")/,
			(_m, rest) => `itemId="0"${rest}`,
		);
	/**
	 * The player holds Far Shot. The guide is the same character with `guideEffect`, the ring and a
	 * higher main gem, so the report also has a Compare row and a loop unit that move the numbers,
	 * and the guide's own DPS is not the player's with the choice made.
	 */
	const proximityPair = (guideEffect: number) =>
		once(
			`proximity ${guideEffect}`,
			edit(
				choose(userF7(), PROXIMITY, guideEffect),
				/level="\d+"( nameSpec="Spark")/,
				(_m, rest) => `level="12"${rest}`,
			),
			player(FAR_SHOT),
		);

	/** F6's user against itself with three quest choices and one attribute choice changed. */
	const questPair = () => {
		const user = read("F6", "user");
		let guide = choose(user, KARUI_LESSON, RAKIATAS_LESSON);
		guide = choose(guide, TATTOO_NGAMAHU, FIRE_TATTOO);
		guide = choose(guide, GODDESS, GODDESS_MANA);
		guide = edit(guide, /<AttributeOverride [^>]*>/, (tag) =>
			tag
				.replace(`dexNodes="${ATTRIBUTE_NODE},`, 'dexNodes="')
				.replace('strNodes="', `strNodes="${ATTRIBUTE_NODE}`),
		);
		return once("quest", guide, user);
	};
	/** First Dexterity node of F6's user (its `strNodes` list is empty). */
	const ATTRIBUTE_NODE = 4059;

	/** F5's user with a support in the skill Formative Years grants, against the same build with another choice. */
	const grantedUser = () =>
		edit(
			read("F5", "user"),
			/nameSpec="Blood of the Arena"[^>]*\/>/,
			(m) => m + SUPPORT,
		);
	const grantedGuide = () =>
		choose(
			edit(read("F5", "user"), BLOOD_GROUP, () => ""),
			FORMATIVE_YEARS,
			SLUMBORN_CUNNING,
		);
	const loadedByGranted: { buildId: number; xml: string }[] = [];
	const grantedPair = () => {
		const key = "granted";
		if (!reports.has(key)) {
			const watched = Object.create(host) as EngineHost;
			watched.call = async <T>(method: string, params?: object) => {
				const res = await host.call<T>(method, params as never);
				if (method === "load")
					loadedByGranted.push({
						buildId: (res as { buildId: number }).buildId,
						xml: (params as { xml: string }).xml,
					});
				return res;
			};
			reports.set(key, compareReport(watched, grantedGuide(), grantedUser()));
		}
		return reports.get(key) as Promise<CompareReport>;
	};

	test.fails("[R-07-choice] a choice node both builds hold with a different choice is one difference naming the node and both choices", async () => {
		const r = await proximityPair(POINT_BLANK);
		const units = unitsOn(r, PROXIMITY);
		expect(units).toHaveLength(1);
		expect(says(units[0], nodeName(PROXIMITY))).toBe(true);
		expect(sideText(units[0], "guide")).toContain("Point Blank");
		expect(sideText(units[0], "guide")).not.toContain("Far Shot");
		expect(sideText(units[0], "user")).toContain("Far Shot");
		expect(sideText(units[0], "user")).not.toContain("Point Blank");
		expect(
			markdownLines(r, nodeName(PROXIMITY), "Point Blank", "Far Shot"),
		).not.toEqual([]);
	}, 120_000);

	test.fails("[R-07-choice] two choices with the same name are told apart by their stats", async () => {
		const r = await questPair();
		const saved = option(GODDESS, 37114);
		const guide = option(GODDESS, GODDESS_MANA);
		expect(guide.name).toBe(saved.name);
		const units = unitsOn(r, GODDESS);
		expect(units).toHaveLength(1);
		expect(sideText(units[0], "guide")).toContain(guide.stats[0]);
		expect(sideText(units[0], "user")).toContain(saved.stats[0]);
		expect(
			markdownLines(r, String(guide.stats[0]), String(saved.stats[0])),
		).not.toEqual([]);
	}, 120_000);

	test("[R-07] the same choice on both sides is no difference", async () => {
		const quest = await questPair();
		for (const id of SAME_QUEST_CHOICES)
			expect(unitsOn(quest, id), nodeName(id)).toEqual([]);
		const granted = await grantedPair();
		expect(unitsOn(granted, DEFENSIVE_STYLES)).toEqual([]);
	}, 120_000);

	test("[R-07] a Str/Dex/Int node with another attribute keeps its own attribute unit", async () => {
		const units = unitsOn(await questPair(), ATTRIBUTE_NODE);
		expect(units).toHaveLength(1);
		expect(units[0]).toMatchObject({
			kind: "attribute",
			guide: "Strength",
			user: "Dexterity",
		});
	}, 120_000);

	test("[R-07] a choice node only the guide holds is named by the guide's choice and never measured with another", async () => {
		// Point Blank is the second option: PoB allocates the first (Far Shot) when nothing is chosen.
		expect(TREE[PROXIMITY]?.options?.[0]?.effectId).toBe(FAR_SHOT);
		const r = await once("guide-only", userPointBlank(), userF7());
		const units = unitsOn(r, PROXIMITY);
		expect(units).toHaveLength(1);
		expect(units[0]).toMatchObject({ op: "add", name: "Point Blank" });
		// Today the unit has no number: PoB's Compare skips ascendancy nodes (R-11f lists them under
		// Not measured), so this list is empty. A number, if one ever appears, must be Point Blank's.
		const without = await calc(userF7());
		const withGuide = await calc(userPointBlank());
		const dps = pct(without[r.dpsStat] ?? 0, withGuide[r.dpsStat] ?? 0);
		for (const d of ranked(r, "Point Blank"))
			expect(d.dpsPercent).toBeCloseTo(dps, 3);
	}, 120_000);

	test.fails("[R-08-choice] an ascendancy choice is measured by making the guide's choice on the user's build, and ranked", async () => {
		const r = await proximityPair(POINT_BLANK);
		const before = await calc(player(FAR_SHOT));
		const after = await calc(player(POINT_BLANK));
		const dps = pct(before[r.dpsStat] ?? 0, after[r.dpsStat] ?? 0);
		const ehp = pct(before.TotalEHP ?? 0, after.TotalEHP ?? 0);
		expect(dps, "the choice moves the user's DPS").toBeGreaterThan(5);
		expect(unitsOn(r, PROXIMITY)).toHaveLength(1);
		expect(unitsOn(r, PROXIMITY)[0]?.measuredBy).not.toBe("none");
		const entries = ranked(r, "Point Blank", "Far Shot");
		expect(entries).toHaveLength(1);
		expect(entries[0]?.dpsPercent).toBeCloseTo(dps, 3);
		expect(entries[0]?.ehpPercent).toBeCloseTo(ehp, 3);
	}, 120_000);

	test.fails("[R-08-choice] under a preset the choice is measured on the realistic profile", async () => {
		// Same build on both sides, so the guide's realistic profile is the user's with the choice made.
		const r = await once(
			"preset",
			userPointBlank(),
			userFarShot(),
			"pinnacle-boss",
		);
		expect(r.dpsStat).toBe("CombinedDPS");
		const p = r.profiles?.realistic;
		const dps = pct(p?.user.CombinedDPS ?? 0, p?.guide.CombinedDPS ?? 0);
		expect(dps, "the choice moves the user's DPS").toBeGreaterThan(5);
		const entries = ranked(r, "Point Blank", "Far Shot");
		expect(entries).toHaveLength(1);
		expect(entries[0]?.dpsPercent).toBeCloseTo(dps, 3);
	}, 120_000);

	test.fails("[R-08-choice] a choice that grants a skill is measured and the builds end as they were loaded, supports in the granted skill included", async () => {
		const r = await grantedPair();
		const units = unitsOn(r, FORMATIVE_YEARS);
		expect(units).toHaveLength(1);
		expect(units[0]?.measuredBy).not.toBe("none");
		// The granted skills themselves are no extra difference (R-07: granted groups).
		expect(r.units).toHaveLength(1);
		const state = async (buildId: number) => ({
			facts: await host.call("facts", { buildId }),
			calc: await host.call("calc", { buildId }),
		});
		expect(loadedByGranted.length).toBeGreaterThan(1);
		const fresh = new Map<string, unknown>();
		for (const { buildId, xml } of loadedByGranted) {
			if (!fresh.has(xml)) fresh.set(xml, await state(await load(xml)));
			expect(await state(buildId)).toEqual(fresh.get(xml));
		}
	}, 120_000);

	test("[R-08] a different choice changes no other unit or row", async () => {
		const other = (r: CompareReport) => ({
			units: r.units.filter((u) => !says(u, "Point Blank")),
			rows: r.rows.filter((x) => !says(x, "Point Blank")),
			unmappedRows: r.unmappedRows,
		});
		const same = await proximityPair(FAR_SHOT);
		expect(unitsOn(same, PROXIMITY)).toEqual([]);
		// The pair does have a Compare row and a loop unit whose numbers a leftover choice would move.
		expect(same.rows.find((x) => x.key === "slot:Ring 2")?.zero).toBe(false);
		expect(same.units.map((u) => u.measuredBy)).toContain("loop");
		expect(other(await proximityPair(POINT_BLANK))).toEqual(other(same));
	}, 120_000);

	test.fails("[R-09q] a different quest reward choice is listed with both choices, not measured and not ranked", async () => {
		const r = await questPair();
		for (const [id, guideEffect, userEffect] of [
			[KARUI_LESSON, RAKIATAS_LESSON, 53541],
			[TATTOO_NGAMAHU, FIRE_TATTOO, 28411],
		] as const) {
			const guide = option(id, guideEffect).name;
			const user = option(id, userEffect).name;
			const units = unitsOn(r, id);
			expect(units, nodeName(id)).toHaveLength(1);
			expect(says(units[0], nodeName(id))).toBe(true);
			expect(sideText(units[0], "guide")).toContain(guide);
			expect(sideText(units[0], "user")).toContain(user);
			expect(units[0]?.measuredBy).toBe("none");
			expect(ranked(r, guide)).toEqual([]);
			expect(markdownLines(r, nodeName(id), guide, user)).not.toEqual([]);
		}
	}, 120_000);
});
