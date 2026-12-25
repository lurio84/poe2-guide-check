import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	f4,
	PROFILE_PRESET,
	questNodeIds,
	SIDES,
	withChoice,
	withNodes,
} from "./_quest-nodes.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09q (spec/R-09.md, 2026-12-20): since PoB2 v0.27.0 the quest rewards are `isQuestReward` +
// `isFreeAllocate` nodes of tree 1_0. Fixtures (decoded Spec treeVersion, checked 2026-12-20):
// F1-F3 are 0_5 on both sides, F4-F7 are 1_0 on both sides. The 0.5-tree warning and its test are
// gone since 0.x trees are refused (R-34 item 7, 2026-12-21).
// Target tests. Oracle used throughout: the same pair with
// the fixed quest nodes already written into each Spec's `nodes` list. Once the implementation
// allocates them in the realistic profile, the original pair must give the same profile numbers.

// The other R-09q tests are in quest-nodes-*.test.ts; helpers in _quest-nodes.ts.

describe("quest rewards as passive tree nodes (R-09q)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});
	const report = (g: string, u: string) =>
		compareReport(host, g, u, { preset: PROFILE_PRESET });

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
		const plain = await fixtureReport("F4", PROFILE_PRESET);
		const oracle = await report(withNodes(g, fixed), withNodes(u, fixed));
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
});
