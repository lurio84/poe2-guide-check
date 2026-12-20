import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	renderMarkdown,
	reportJson,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09q (spec/R-09.md, 2026-12-20): since PoB2 v0.27.0 the quest rewards are `isQuestReward` +
// `isFreeAllocate` nodes of tree 1_0. Fixtures (decoded Spec treeVersion, checked 2026-12-20):
// F1-F3 are 0_5 on both sides, F4 and F5 are 1_0 on both sides.
// Target tests: test.fails until the rule is implemented. Oracle used throughout: the same pair with
// the fixed quest nodes already written into each Spec's `nodes` list. Once the implementation
// allocates them in the realistic profile, the original pair must give the same profile numbers.

const NODES_RE = /(<Spec [^>]*nodes=")([^"]*)"/;
const PROFILE_PRESET = "pinnacle-boss" as const;
const WARNING =
	"Quest rewards are not counted on 0.5 passive trees (Path of Building 2 v0.27.0 moved them to the 1.0 tree).";
// Karui Lesson, option "Kaom's Lesson" (30% increased Armour, Evasion and Energy Shield): a choice
// node with a stat that moves TotalEHP on F4 (probe 2026-12-20: guide 13232.88 -> 14047.62 with it).
const CHOICE_NODE = 61963;
const CHOICE_EFFECT = 53541;

const read = (f: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));

type TreeNode = {
	isQuestReward?: boolean;
	isMultipleChoiceVariant?: boolean;
};
/** Fixed quest node ids read from the loaded 1_0 tree, never a hard-coded list (spec R-09q). */
function questNodeIds(): { fixed: number[]; choice: number[] } {
	const tree = JSON.parse(
		readFileSync(
			join(runtimePaths().pob2, "src", "TreeData", "1_0", "tree.json"),
			"utf8",
		),
	) as { nodes: Record<string, TreeNode> };
	const fixed: number[] = [];
	const choice: number[] = [];
	for (const [id, node] of Object.entries(tree.nodes)) {
		if (!node.isQuestReward) continue;
		(node.isMultipleChoiceVariant ? choice : fixed).push(Number(id));
	}
	return { fixed, choice };
}

const withNodes = (xml: string, ids: number[]) =>
	xml.replace(
		NODES_RE,
		(_m, a: string, b: string) => `${a}${b},${ids.join(",")}"`,
	);
const withChoice = (xml: string) => {
	const node = `<VariantOverride nodeId="${CHOICE_NODE}" effectId="${CHOICE_EFFECT}"/>`;
	const x = withNodes(xml, [CHOICE_NODE]);
	return x.includes("<Overrides>")
		? x.replace("<Overrides>", `<Overrides>${node}`)
		: x.replace("</Spec>", `<Overrides>${node}</Overrides></Spec>`);
};

const versionOf = (g: string, u: string): VersionCheck => ({
	tree: { guide: g, user: u, same: g === u },
	target: { guide: g, user: u, same: g === u },
	ok: true,
	warnings: [],
});

type Side = "guide" | "user";
const SIDES: Side[] = ["guide", "user"];

describe("quest rewards as passive tree nodes (R-09q)", () => {
	let host: EngineHost;
	const cache = new Map<string, Promise<CompareReport>>();
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});
	const report = (key: string, g: string, u: string) => {
		let p = cache.get(key);
		if (!p) {
			p = compareReport(host, g, u, { preset: PROFILE_PRESET });
			cache.set(key, p);
		}
		return p;
	};
	const f4 = () => [read("F4", "guide"), read("F4", "user")] as const;

	// Not a target: documents the oracle's facts at the pin (passes today).
	test("[R-09] R-09q oracle sanity: the tree's fixed quest nodes add the 110 Spirit and the choice option moves EHP", async () => {
		const { fixed, choice } = questNodeIds();
		expect(fixed.length).toBeGreaterThan(0);
		expect(choice.length).toBeGreaterThan(0);
		const [g] = f4();
		const load = async (xml: string) => {
			const { buildId } = await host.call<{ buildId: number }>("load", {
				xml,
				name: "sanity",
			});
			return (
				await host.call<{ output: Record<string, number> }>("calc", {
					buildId,
					keys: ["Spirit", "TotalEHP"],
				})
			).output;
		};
		const plain = await load(g);
		const withFixed = await load(withNodes(g, fixed));
		// Uhtred 10 + Gemrot 30 + Gembloom 30 + Gemcrust 40 (spec: 110 Spirit; probe 2026-12-20: 50 -> 160).
		expect((withFixed.Spirit ?? 0) - (plain.Spirit ?? 0)).toBe(110);
		const withPick = await load(withChoice(g));
		expect(withPick.TotalEHP).not.toBeCloseTo(plain.TotalEHP ?? 0, 0);
	}, 300_000);

	test("[R-09] R-09q 1_0 pair: the realistic and pobDefault profiles count the fixed quest nodes on both sides", async () => {
		const { fixed } = questNodeIds();
		const [g, u] = f4();
		const plain = await report("F4", g, u);
		const oracle = await report(
			"F4-fixed",
			withNodes(g, fixed),
			withNodes(u, fixed),
		);
		const p = plain.profiles;
		const o = oracle.profiles;
		expect(p).toBeDefined();
		expect(o).toBeDefined();
		for (const side of SIDES) {
			// Quests add life and resistances: TotalEHP rises above the guide-config profile (which
			// never applies quests). Probe 2026-12-20, no quest nodes: equal (guide 13232.88, user 1994.93).
			expect(
				p?.realistic[side].TotalEHP,
				`${side} realistic > guideConfig`,
			).toBeGreaterThan(p?.guideConfig[side].TotalEHP ?? Infinity);
			expect(
				p?.pobDefault[side].TotalEHP,
				`${side} pobDefault > guideConfig`,
			).toBeGreaterThan(p?.guideConfig[side].TotalEHP ?? Infinity);
			// Equal to the oracle (nodes pre-allocated). // assumed: the profile adds nothing else
			// at 1_0 (probe 2026-12-20: oracle realistic EHP guide 14679.57, user 2605.19).
			for (const profile of ["realistic", "pobDefault"] as const) {
				for (const stat of ["TotalEHP", "CombinedDPS"] as const)
					expect(
						p?.[profile][side][stat],
						`${profile} ${side} ${stat}`,
					).toBeCloseTo(o?.[profile][side][stat] ?? Number.NaN, 2);
			}
		}
	}, 900_000);

	test("[R-09] R-09q the choice nodes are not forced: a build without one still lacks it under the profiles", async () => {
		const { fixed } = questNodeIds();
		const [g, u] = f4();
		// The guide holds the choice node (with its option); the user does not.
		const plain = await report("F4-choice", withChoice(g), u);
		const oracle = await report(
			"F4-choice-fixed",
			withNodes(withChoice(g), fixed),
			withNodes(u, fixed),
		);
		const p = plain.profiles;
		const o = oracle.profiles;
		for (const side of SIDES) {
			expect(
				p?.realistic[side].TotalEHP,
				`${side} realistic > guideConfig`,
			).toBeGreaterThan(p?.guideConfig[side].TotalEHP ?? Infinity);
			// If the user were given the choice (probe: user EHP 1777.32 -> 1807.96 with it), this
			// would differ from the oracle, where the user has the fixed nodes only.
			for (const profile of ["realistic", "pobDefault"] as const)
				expect(p?.[profile][side].TotalEHP, `${profile} ${side}`).toBeCloseTo(
					o?.[profile][side].TotalEHP ?? Number.NaN,
					2,
				);
		}
	}, 900_000);

	test("[R-09] R-09q warning on 0.5 trees: in Markdown, HTML and JSON when a side is pre-1_0, absent on an all-1_0 pair", async () => {
		const old = buildFullReport(
			await fixtureReport("F1", PROFILE_PRESET),
			versionOf("0_5", "0_5"),
		);
		const [g, u] = f4();
		const current = buildFullReport(
			await report("F4", g, u),
			versionOf("1_0", "1_0"),
		);
		const jsonWarnings = (full: typeof old) =>
			(reportJson(full.compare, full) as { warnings?: string[] }).warnings ??
			[];
		expect(renderMarkdown(old)).toContain(`> ⚠ ${WARNING}`);
		expect(renderHtml(old, NO_ART)).toContain(WARNING);
		expect(jsonWarnings(old)).toContain(WARNING);
		expect(renderMarkdown(current)).not.toContain(WARNING);
		expect(renderHtml(current, NO_ART)).not.toContain(WARNING);
		expect(jsonWarnings(current)).not.toContain(WARNING);
	}, 900_000);

	test("[R-09] R-09q every profile mutate on the builds is restored exactly (allocations, hashOverrides, calc)", async () => {
		const { fixed } = questNodeIds();
		const [g, u] = f4();
		// The guide carries a choice node + option (a hashOverride), so a restore that dropped or
		// kept an override would show in facts (nodes) or calc (armour/evasion/EHP).
		const guideXml = withChoice(g);
		const own = new EngineHost();
		const orig = own.call.bind(own);
		type Snap = string;
		const snap = async (buildId: number): Promise<Snap> =>
			JSON.stringify({
				facts: await orig("facts", { buildId }),
				calc: await orig("calc", { buildId }),
			});
		const stacks = new Map<number, { token: number; before?: Snap }[]>();
		const mismatches: string[] = [];
		let checked = 0;
		// biome-ignore lint/suspicious/noExplicitAny: test-only call interceptor
		(own as any).call = async (method: string, params?: any) => {
			const buildId = params?.buildId;
			if (typeof buildId !== "number") return orig(method, params);
			const stack = stacks.get(buildId) ?? [];
			stacks.set(buildId, stack);
			if (method === "mutate") {
				const before = stack.length === 0 ? await snap(buildId) : undefined;
				// biome-ignore lint/suspicious/noExplicitAny: test-only
				const res = (await orig(method, params)) as any;
				stack.push({ token: res.token, before });
				return res;
			}
			if (method === "restore") {
				const res = await orig(method, params);
				const top = stack.pop();
				if (top?.before !== undefined) {
					checked++;
					if ((await snap(buildId)) !== top.before)
						mismatches.push(`build ${buildId} token ${top.token}`);
				}
				return res;
			}
			return orig(method, params);
		};
		try {
			const r = await compareReport(own, guideXml, u, {
				preset: PROFILE_PRESET,
			});
			// The profiles must have counted the quest nodes at all (fails today: equal).
			const p = r.profiles;
			for (const side of SIDES)
				expect(
					p?.realistic[side].TotalEHP,
					`${side} realistic > guideConfig`,
				).toBeGreaterThan(p?.guideConfig[side].TotalEHP ?? Infinity);
			expect(checked, "outermost mutate/restore pairs seen").toBeGreaterThan(0);
			expect(mismatches).toEqual([]);
			expect(fixed.length).toBeGreaterThan(0);
		} finally {
			await own.shutdown();
		}
	}, 900_000);

	test("[R-09] R-09q pre-allocated quest nodes: no passive point and no tree unit for fixed ones, the choice node stays a unit", async () => {
		const [g, u] = f4();
		const fixedFour = [7753, 9654, 14354, 17386];
		const plain = await report("F4", g, u);
		const pre = await report(
			"F4-prealloc",
			withChoice(withNodes(g, fixedFour)),
			u,
		);
		// PoB2 CountAllocNodes skips isFreeAllocate nodes: the saved quest nodes cost no passive point.
		expect(pre.tree?.guide.passivePoints).toBe(plain.tree?.guide.passivePoints);
		const treeIds = (r: CompareReport) =>
			r.units.flatMap((x) =>
				x.kind === "tree" ? (x as unknown as { nodes: number[] }).nodes : [],
			);
		for (const id of fixedFour)
			expect(treeIds(pre), `fixed ${id}`).not.toContain(id);
		// A choice node is a real build difference (allocation + option), kept as a unit.
		expect(treeIds(pre)).toContain(CHOICE_NODE);
	}, 900_000);

	// Already true at the pin (config:quest rows vanished with the v0.27.0 bump): a plain guard, not test.fails.
	test("[R-09] R-09q no config:quest key in the ranked rows of any fixture pair", async () => {
		const reports: [string, CompareReport][] = [];
		for (const id of ["F1", "F2", "F3"] as const)
			reports.push([id, await fixtureReport(id, PROFILE_PRESET)]);
		for (const id of ["F4", "F5"] as const)
			reports.push([id, await report(id, read(id, "guide"), read(id, "user"))]);
		for (const [id, r] of reports) {
			const full = buildFullReport(r, versionOf("0_5", "0_5"));
			expect(
				r.rows.filter((x) => x.key.startsWith("config:quest")),
				`${id} compare rows`,
			).toEqual([]);
			expect(
				full.rankedDifferences.filter((x) => x.key.startsWith("config:quest")),
				`${id} ranked rows`,
			).toEqual([]);
		}
	}, 1_800_000);
});
