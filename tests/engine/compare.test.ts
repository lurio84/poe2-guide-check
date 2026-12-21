import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

type PowerResult = {
	category: string;
	name: string;
	impact: number;
	impactPercent?: number;
};
const pair = (side: "guide" | "user") => `tests/fixtures/F4/${side}.txt`;

describe.skipIf(!existsSync(pair("user")))(
	"ComparePowerBuilder headless (R-16)",
	() => {
		let host: EngineHost;
		beforeAll(async () => {
			host = new EngineHost();
			await host.call("load", {
				xml: decodeShareCode(readFileSync(pair("user"), "utf8")),
			});
		}, 120_000); // boots PoB + a load: over the 10 s default hook timeout on CI
		afterAll(async () => {
			await host.shutdown();
		});

		for (const stat of ["FullDPS", "TotalEHP"]) {
			test(`[R-16] F4 compare power report by ${stat} returns impact results (unsorted; the GUI list sorts them)`, async () => {
				const r = await host.call<{ results: PowerResult[] }>("comparePower", {
					xml: decodeShareCode(readFileSync(pair("guide"), "utf8")),
					stat,
				});
				expect(r.results.length).toBeGreaterThan(0);
				for (const x of r.results) {
					expect(typeof x.category).toBe("string");
					expect(typeof x.name).toBe("string");
					expect(Number.isFinite(x.impact)).toBe(true);
				}
				expect(r.results.some((x) => x.impact > 0)).toBe(true);
			});
		}

		test("[R-16] the compared build is removed again, leaving the user build intact", async () => {
			const before = (
				await host.call<{ output: Record<string, number> }>("calc", {
					keys: ["TotalEHP"],
				})
			).output;
			await host.call("comparePower", {
				xml: decodeShareCode(readFileSync(pair("guide"), "utf8")),
			});
			const after = (
				await host.call<{ output: Record<string, number> }>("calc", {
					keys: ["TotalEHP"],
				})
			).output;
			expect(after.TotalEHP).toBe(before.TotalEHP);
		});
	},
);
