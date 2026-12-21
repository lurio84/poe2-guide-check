import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PRESETS } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09h slice B (spec/R-09.md "R-09h"). Target test written by Claude: `test.fails` until the
// Lua signals land. Expected values from the agy engine probe of 2026-12-09 (PoB2 601768b):
// base maximum Valour 50 on every build. Moved off the 0.5 fixtures F1/F2 on 2026-12-21 (engine probe at the
// current pin): F4 guide Life 1378, F6 guide (Chaos Inoculation) Life 1.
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
		const f4 = await maxima("F4");
		expect(f4.Life).toBe(1378);
		expect(f4.MaximumValour).toBe(50);
		const f6 = await maxima("F6");
		expect(f6.Life).toBe(1);
		expect(f6.MaximumValour).toBe(50);
	}, 300_000);
});
