import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-17n (spec/R-17.md). Target test written by Claude; `test.fails` stays until the integrator
// removes it. In-test XML edit of F5 (tests/fixtures is protected): the user saved on group 5
// (Engage, an average-damage attack). Probe 2026-12-16 (pin 3d6df1a): AverageDamage 4227.3166 =
// CombinedDPS; dpsStat was "none" with 0 of 36 rows carrying DPS.

const raw = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F5/${side}.txt`, "utf8"));

function userOnEngage(): string {
	const x = raw("user");
	expect(x).toContain('mainSocketGroup="6"');
	return x.replace('mainSocketGroup="6"', 'mainSocketGroup="5"');
}

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
});

describe("R-17n: average-damage main skill", () => {
	test.fails("[R-17n] rows and figures use AverageDamage, labelled as average hit", async () => {
		engine ??= new EngineHost();
		const report = await compareReport(engine, raw("guide"), userOnEngage());
		expect(report.mainSkill.user.gem).toBe("Engage");
		expect(report.dpsStat).toBe("AverageDamage");
		expect(report.rows.filter((r) => r.dps !== 0).length).toBeGreaterThan(0);
		const md = renderMarkdown(buildFullReport(report, version));
		expect(md).toMatch(/average hit/i);
		expect(md).not.toMatch(/DPS stat:\*\* `none`/);
	}, 600_000);
});
