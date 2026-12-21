import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PRESETS } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09i slice C (spec/R-09.md "R-09i"). No F4-F7 build has a non-zero chance field in
// configSignals, so we add a global Blind chance mod to Ring 1 of F5/user.txt in-test:
// every skill's exposure chances read 0 while Eviscerate reads Blind 25.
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
		const orig = decodeShareCode(
			readFileSync("tests/fixtures/F5/user.txt", "utf8"),
		);
		const ringId =
			orig.match(/<Slot\b[^>]*name="Ring 1"[^>]*itemId="(\d+)"/)?.[1] ??
			orig.match(/<Slot\b[^>]*itemId="(\d+)"[^>]*name="Ring 1"/)?.[1];
		expect(ringId).toBeTruthy();
		const xml = orig.replace(
			new RegExp(`(<Item id="${ringId}"[^>]*>[\\s\\S]*?)(<ModRange|</Item>)`),
			"$125% global chance to Blind Enemies on Hit\n$2",
		);
		await host.call("load", { xml });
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
		const eviscerate = skills.find((s) => s.name === "Eviscerate");
		expect(eviscerate?.chances.Blind).toBe(25);
		expect(eviscerate?.chances.Daze).toBe(0);
	}, 300_000);
});
