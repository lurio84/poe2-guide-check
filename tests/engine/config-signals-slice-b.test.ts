import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PRESETS } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09h slice B (spec/R-09.md "R-09h"). Target test written by Claude: `test.fails` until the
// Lua signals land. Expected values from the agy engine probe of 2026-12-09 (PoB2 601768b):
// F1 guide Life 2333, F2 guide (Chaos Inoculation) Life 1; base maximum Valour 50 on every build.
type Maxima = Record<string, number>;
const values = PRESETS["pinnacle-boss"];

describe("config signals slice B (R-09h)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	async function maxima(f: string): Promise<Maxima> {
		await host.call("load", {
			xml: decodeShareCode(
				readFileSync(`tests/fixtures/${f}/guide.txt`, "utf8"),
			),
		});
		return (
			await host.call<{ signals: { maxima: Maxima } }>("configSignals", {
				values,
			})
		).signals.maxima;
	}

	test("[R-09h] configSignals reads maximum life and maximum Valour", async () => {
		const f1 = await maxima("F1");
		// 2333 -> 2196 at PoB2 v0.27.0: #2951 dropped the saved quest config (+Life rewards) on this 0_5 tree (R-09q).
		expect(f1.Life).toBe(2196);
		expect(f1.MaximumValour).toBe(50);
		const f2 = await maxima("F2");
		expect(f2.Life).toBe(1);
		expect(f2.MaximumValour).toBe(50);
	}, 300_000);
});
