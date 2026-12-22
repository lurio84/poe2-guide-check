import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17q (spec/R-17.md): `comparePower` changes the loaded build's own nodes while it measures the guide's
// weapon-set passives, and must leave them as they were for the next call.
const xmlOf = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8"));
/** F4 guide-only passives with DPS in the user's active set 1: Comradery's path and Arcane Nature. */
const MOVED = 49153;
const SKIPPED = 16940;

describe("comparePower restores the passives it re-binds (R-17q)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-17q] a call with nodeSets leaves no trace in the next one without", async () => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: xmlOf("user"),
		});
		const run = async (nodeSets?: Record<string, number | false>) =>
			(
				await host.call<{ results: { nodeId?: number }[] }>("comparePower", {
					buildId,
					xml: xmlOf("guide"),
					stat: "TotalDPS",
					...(nodeSets ? { nodeSets } : {}),
				})
			).results;
		const ids = (rows: { nodeId?: number }[]) => rows.map((r) => r.nodeId);

		const before = await run();
		expect(ids(before)).toEqual(expect.arrayContaining([MOVED, SKIPPED]));
		// Set 2 is not the active one, and `false` is not measured: neither gives a row.
		const bound = ids(await run({ [MOVED]: 2, [SKIPPED]: false }));
		expect(bound).not.toContain(MOVED);
		expect(bound).not.toContain(SKIPPED);
		const byNode = (rows: { nodeId?: number }[]) =>
			[...rows].sort((a, b) => (a.nodeId ?? 0) - (b.nodeId ?? 0));
		expect(byNode(await run())).toEqual(byNode(before));
	}, 300_000);
});
