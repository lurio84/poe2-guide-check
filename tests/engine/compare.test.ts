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

// The builder's second reading is answered from the calculations of its first (lua/power-rows.lua).
describe("ComparePowerBuilder read in two stats at once (R-16)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	const code = (f: string, side: string) =>
		decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));

	// F4 and F7 have jewels tried in every socket, F5 items that grant skills, F6 guide-only groups.
	test.each([
		["F4", "CombinedDPS", "TotalEHP"],
		["F5", "CombinedDPS", "TotalEHP"],
		["F6", "AverageDamage", "TotalEHP"],
		["F6", "TotalEHP", "TotalDPS"],
		["F7", "CullingDPS", "UnreservedDPS"],
		["F7", "FullDPS", "TotalEHP"],
	])(
		"[R-16] %s: %s and %s together give the rows each gives alone",
		async (f, stat, also) => {
			await host.call("load", { xml: code(f, "user") });
			type Rows = { results: PowerResult[]; alsoResults?: PowerResult[] };
			const read = (params: { stat: string; also?: string }) =>
				host.call<Rows>("comparePower", { xml: code(f, "guide"), ...params });
			const both = await read({ stat, also });
			const [first, second] = [
				await read({ stat }),
				await read({ stat: also }),
			];
			expect(second.results.length).toBeGreaterThan(0);
			expect(both.results).toEqual(first.results);
			expect(both.alsoResults).toEqual(second.results);
			expect(first).not.toHaveProperty("alsoResults");
		},
		120_000,
	);
});
