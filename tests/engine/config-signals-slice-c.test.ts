import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PRESETS } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09i slice C (spec/R-09.md "R-09i"). Target test written by Claude: `test.fails` until the Lua
// signal lands. Probe 2026-12-09 (PoB2 601768b): no F1-F3 build can apply exposure, so every
// skill's exposure chances read 0; the test pins the new fields and the Blind chance still read.
type Skill = { name: string; chances: Record<string, number> };
const values = PRESETS["pinnacle-boss"];

describe("config signals slice C (R-09i)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-09i] configSignals reads per-skill exposure chances", async () => {
		await host.call("load", {
			xml: decodeShareCode(readFileSync("tests/fixtures/F2/guide.txt", "utf8")),
		});
		const { skills } = (
			await host.call<{ signals: { skills: Skill[] } }>("configSignals", {
				values,
			})
		).signals;
		expect(skills.length).toBeGreaterThan(0);
		for (const s of skills) {
			for (const k of ["FireExposure", "ColdExposure", "LightningExposure"]) {
				expect(s.chances[k], `${s.name} ${k}`).toBe(0);
			}
		}
		// Probe 601768b: Gale Force had Blind 100 on the F2 guide. 868135a (1.0 data): Blind II became Blinding
		// Potency, which no longer blinds, so Blind is 0; Gale Force's Daze 49 (probed at 868135a) is the non-zero chance now.
		const gale = skills.find((s) => s.name === "Gale Force");
		expect(gale?.chances.Blind).toBe(0);
		expect(gale?.chances.Daze).toBe(49);
	}, 300_000);
});
