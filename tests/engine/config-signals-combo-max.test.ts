import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PRESETS } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09j (spec/R-09.md "R-09j"). Target test written by Claude: `test.fails` until the bridge
// emits a per-skill `comboStacksMax`. Values from the probe of 2026-12-09 (PoB2 601768b): Culmination II
// gives 10 (Data/Skills/sup_dex.lua:1651); Mantra of Destruction has no maximum of its own.
type Skill = { name: string; group: number; comboStacksMax?: number };
type Signals = { maxima: { ComboStacksMax: number }; skills: Skill[] };
const file = "tests/fixtures/F2/guide.txt";

describe.skipIf(!existsSync(file))("R-09j per-skill combo maximum", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test.fails("[R-09j] F2 guide: each skill carries its own comboStacksMax", async () => {
		await host.call("load", {
			xml: decodeShareCode(readFileSync(file, "utf8")),
		});
		const s = (
			await host.call<{ signals: Signals }>("configSignals", {
				values: PRESETS["pinnacle-boss"],
			})
		).signals;
		const max = (name: string) =>
			s.skills.find((k) => k.name === name)?.comboStacksMax;
		expect(s.maxima.ComboStacksMax).toBe(10);
		expect(max("Falling Thunder")).toBe(10);
		expect(max("Gale Force")).toBe(10);
		expect(max("Shattering Palm")).toBe(10);
		expect(max("Mantra of Destruction")).toBe(0);
	}, 600_000);
});
