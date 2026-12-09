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

	test.fails("[R-09i] configSignals reads per-skill exposure chances", async () => {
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
		// Probe: Gale Force has Blind 100 on the F2 guide.
		expect(skills.find((s) => s.name === "Gale Force")?.chances.Blind).toBe(
			100,
		);
	}, 300_000);
});
