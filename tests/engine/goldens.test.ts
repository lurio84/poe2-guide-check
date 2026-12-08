import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuild } from "../../src/parse.ts";

// R-05: our numbers, formatted by PoB2's own FormatStat, must equal the PoB2 GUI sidebar strings
// that the maintainer read (tests/fixtures/goldens.json). Separators depend on PoB's display settings,
// so both strings are compared digit for digit (same format string ⇒ same digit count).
type Golden = {
	configSet: string | null;
	dpsKey: string | null;
	dps: string | null;
	TotalEHP: string | null;
};
const GOLDENS = "tests/fixtures/goldens.json";
const goldens: Record<string, Record<string, Golden>> = existsSync(GOLDENS)
	? JSON.parse(readFileSync(GOLDENS, "utf8"))
	: {};
const digits = (s: string) => s.replace(/[^\d-]/g, "");
const cases = Object.entries(goldens)
	.filter(([k]) => !k.startsWith("_"))
	.flatMap(([fixture, sides]) =>
		Object.entries(sides).map(([side, g]) => ({ fixture, side, g })),
	);

describe.skipIf(cases.length === 0)("PoB2 GUI parity (R-05)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	for (const { fixture, side, g } of cases) {
		const ready =
			g.configSet !== null &&
			g.dpsKey !== null &&
			g.dps !== null &&
			g.TotalEHP !== null;
		test.skipIf(!ready)(
			`[R-05] ${fixture} ${side}: ${g.dpsKey === "none" ? "" : `${g.dpsKey ?? "DPS"} and `}TotalEHP match the GUI`,
			async () => {
				const xml = decodeShareCode(
					readFileSync(`tests/fixtures/${fixture}/${side}.txt`, "utf8"),
				);
				// The golden was read under a specific config set; the engine loads the active one.
				expect(parseBuild(xml).active.configSetId).toBe(g.configSet);
				await host.call("load", { xml });
				// dpsKey "none": the GUI sidebar showed no DPS line for this build as imported
				// (e.g. a non-damaging main skill and nothing in Full DPS), so only EHP is compared.
				const key = g.dpsKey as string;
				const keys = key === "none" ? ["TotalEHP"] : [key, "TotalEHP"];
				const r = await host.call<{ strings: Record<string, string> }>(
					"display",
					{ keys },
				);
				if (key !== "none") {
					expect(digits(r.strings[key] ?? "missing")).toBe(
						digits(g.dps as string),
					);
				}
				expect(digits(r.strings.TotalEHP ?? "missing")).toBe(
					digits(g.TotalEHP as string),
				);
			},
		);
	}
});
