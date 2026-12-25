import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { LoopRequest, LoopResult } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-11i reads the Culling Strike and the enemy Life part of a card in one measurement.
type Unit = LoopResult & { alsoPct?: number };
type Params = { xml: string; stat: string; units: LoopRequest[] };

describe("the loop read in two stats at once (R-11i)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	// F7's report asks for every kind but "jewelset" and "choice".
	test("[R-11i] F7: each unit's second number is the one that stat gives alone", async () => {
		const [guide, user] = (["guide", "user"] as const).map((side) =>
			decodeShareCode(readFileSync(`tests/fixtures/F7/${side}.txt`, "utf8")),
		) as [string, string];
		// The report's own units.
		const call = host.call.bind(host);
		let asked: Params | undefined;
		host.call = (async (method: string, params: Params) => {
			if (method === "loopMeasure" && params.stat !== "none") asked ??= params;
			return call(method, params);
		}) as typeof host.call;
		await compareReport(host, guide, user).finally(() => {
			host.call = call;
		});
		const units = asked?.units ?? [];
		expect([...new Set(units.map((u) => u.kind))].sort()).toEqual([
			"gem",
			"group-disable",
			"item",
			"path",
			"slotset",
		]);

		await host.call("load", { xml: user });
		const read = async (stat: string, also?: string) =>
			(
				await host.call<{ units: Unit[] }>("loopMeasure", {
					xml: asked?.xml,
					units,
					stat,
					...(also ? { also } : {}),
				})
			).units;
		const both = await read("CullingDPS", "UnreservedDPS");
		const [culling, unreserved] = [
			await read("CullingDPS"),
			await read("UnreservedDPS"),
		];
		expect(both.map(({ alsoPct: _, ...u }) => u)).toEqual(culling);
		expect(both.map((u) => [u.id, u.alsoPct])).toEqual(
			unreserved.map((u) => [u.id, u.dpsPct]),
		);
		expect(unreserved.some((u) => u.dpsPct !== 0)).toBe(true);
		expect(culling.some((u) => "alsoPct" in u)).toBe(false);
	}, 300_000);
});
