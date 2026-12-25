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

describe("quest rewards as passive tree nodes (R-09q)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const report = (g: string, u: string) =>
		compareReport(host, g, u, { preset: PROFILE_PRESET });

	test("[R-09] R-09q the choice nodes are not forced: a build without one still lacks it under the profiles", async () => {
		const { fixed } = questNodeIds();
		const [g, u] = f4();
		// The guide holds the choice node (with its option); the user does not.
		const plain = await report(withChoice(g), u);
		const oracle = await report(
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
});
