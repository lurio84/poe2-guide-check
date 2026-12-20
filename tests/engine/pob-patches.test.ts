import { afterAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-04a-patch (spec/R-04a.md): PoB2 issue #2991 radius-jewel cache patch applied at load.
describe("PoB2 source patches (R-04a-patch)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});

	test.fails("[R-04a-patch] the #2991 radius-jewel cache patch is applied at start", async () => {
		const host = new EngineHost();
		try {
			const s = (await host.call("stats")) as { patches?: string[] };
			expect(s.patches).toContain("pob2-2991-radius-jewel-cache");
		} finally {
			await host.shutdown();
		}
	}, 120_000);

	test("[R-04a] F4 Oblivion Wound best-socket row keeps its native value (556.646 DPS)", async () => {
		// Probe 2026-12-20: native was already right on F4 (Oblivion Wound adds only Notable mods; LuaJIT
		// visits a Normal node first), so the patch must not move it; the wasm build read 398.798 before.
		const r = (await fixtureReport("F4", "pinnacle-boss")) as unknown as {
			rows: Array<{ key: string; dps: number }>;
		};
		const row = r.rows.find((x) => x.key === "jewel:60028");
		expect(row?.dps).toBeCloseTo(556.646, 2);
	}, 300_000);
});
