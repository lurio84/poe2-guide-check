import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	CHOICE_NODE,
	f4,
	PROFILE_PRESET,
	withChoice,
	withNodes,
} from "./_quest-nodes.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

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

	test("[R-09] R-09q pre-allocated quest nodes: no passive point and no tree unit for fixed ones, the choice node stays a unit", async () => {
		const [g, u] = f4();
		const fixedFour = [7753, 9654, 14354, 17386];
		const plain = await fixtureReport("F4", PROFILE_PRESET);
		const pre = await report(withChoice(withNodes(g, fixedFour)), u);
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
});
