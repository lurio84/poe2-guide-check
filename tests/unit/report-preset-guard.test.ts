import { describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { PresetName } from "../../src/config/presets.ts";
import type { EngineHost } from "../../src/engine/host.ts";

describe("compareReport preset guard (R-10b)", () => {
	const unusedEngine = {
		call: () => {
			throw new Error("engine should not be called for invalid preset");
		},
	} as unknown as EngineHost;

	test("[R-10] compareReport rejects unknown preset before calling engine", async () => {
		await expect(
			compareReport(unusedEngine, "<PathOfBuilding/>", "<PathOfBuilding/>", {
				preset: "boss" as PresetName,
			}),
		).rejects.toThrow(/boss/);
	});

	test("[R-10] compareReport rejects inherited Object property names as preset", async () => {
		await expect(
			compareReport(unusedEngine, "<PathOfBuilding/>", "<PathOfBuilding/>", {
				preset: "toString" as PresetName,
			}),
		).rejects.toThrow(/toString/);
	});
});
