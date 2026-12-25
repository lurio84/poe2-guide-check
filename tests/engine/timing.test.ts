import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-13 (spec/R-13.md): warm process, full report under a preset < 60 s per pair. Tower baseline
// 2026-12-21: 10.2 / 15.1 / 18.8 / 13.9 s (F4/F5/F6/F7, pinnacle-boss, CPU shared with other runs;
// the 2026-12-03 F1/F2/F3 baseline was 10.0 / 13.5 / 11.2 s). A GitHub runner took up to 2.6x as long
// (F6 65.5 s, 2026-12-25), so there the limit is 150 s: it catches a report that doubles. The 60 s
// budget is checked on the tower, before each release.
const LIMIT_S = process.env.CI ? 150 : 60;
const FIX = ["F4", "F5", "F6", "F7"] as const;
const xml = (f: string, s: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${s}.txt`, "utf8"));
const has = FIX.every((f) => existsSync(`tests/fixtures/${f}/user.txt`));

describe.skipIf(!has)("time budget (R-13)", () => {
	let host: EngineHost;
	beforeAll(async () => {
		host = new EngineHost();
		await compareReport(host, xml("F4", "guide"), xml("F4", "user"));
	}, 300_000);
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-13] F4-F7 full report with pinnacle-boss, warm process: each under the limit", async () => {
		for (const f of FIX) {
			const t = performance.now();
			await compareReport(host, xml(f, "guide"), xml(f, "user"), {
				preset: "pinnacle-boss",
			});
			const s = (performance.now() - t) / 1000;
			expect(s, `${f} seconds`).toBeLessThan(LIMIT_S);
		}
	}, 700_000);
});
