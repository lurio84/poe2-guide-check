import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-17l (spec/R-17.md). F6 facts: probe 2026-12-21 at the current pin (guide saved main group 1 = Rend;
// the guide also runs Hollow Focus, the user's main skill, in group 2). The exact gem strings are read
// from the report, not assumed. The mismatch case is an in-test edit of F7: the user saved on group 6
// (Whirling Slash), a skill the F7 guide does not have (probe 2026-12-21: not comparable).

const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};
type Main = {
	gem: string;
	group: number;
	switchedFrom?: { gem: string; group: number };
};

let engine: EngineHost | undefined;
afterAll(async () => {
	await engine?.shutdown();
	await shutdownReportHost();
});

const raw = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${id}/${side}.txt`, "utf8"));

/** F7 pair with the user saved on group 6 (Whirling Slash), which the guide lacks. */
async function f7Mismatch(): Promise<CompareReport> {
	const user = raw("F7", "user");
	expect(user).toContain('mainSocketGroup="7"');
	engine ??= new EngineHost();
	return compareReport(
		engine,
		raw("F7", "guide"),
		user.replace('mainSocketGroup="7"', 'mainSocketGroup="6"'),
	);
}

describe("R-17l: guide main skill alignment", () => {
	test("[R-17] F6: guide computed with the user's main skill, comparable", async () => {
		const report = await fixtureReport("F6");
		const m = report.mainSkill as unknown as { guide: Main; user: Main };
		expect(m.guide.gem).toBe(m.user.gem);
		// assumed: PoB names the saved guide skill "Rend" (probe read mainSocketGroup=1)
		expect(m.guide.switchedFrom?.gem).toBe("Rend");
		expect(m.guide.switchedFrom?.group).not.toBe(m.guide.group);
		expect(report.dpsComparable).toBe(true);
		const md = renderMarkdown(buildFullReport(report, version));
		expect(md).toContain(
			`Guide main skill: ${m.user.gem} (the skill your build uses; the guide's PoB is saved with Rend).`,
		);
		expect(md).not.toContain("this may not be the same build");
	}, 600_000);

	test("[R-17] F4-F7 and an F7 mismatch: a switch only ever makes the gems equal; a mismatch warns", async () => {
		const cases: [string, () => Promise<CompareReport>][] = [
			["F4", () => fixtureReport("F4")],
			["F5", () => fixtureReport("F5")],
			["F6", () => fixtureReport("F6")],
			["F7", () => fixtureReport("F7")],
			["F7 mismatch", f7Mismatch],
		];
		let mismatch: CompareReport | undefined;
		for (const [id, get] of cases) {
			const report = await get();
			if (id === "F7 mismatch") mismatch = report;
			const m = report.mainSkill as unknown as { guide: Main; user: Main };
			const md = renderMarkdown(buildFullReport(report, version));
			if (m.guide.switchedFrom) expect(m.guide.gem, id).toBe(m.user.gem);
			expect(report.dpsComparable, id).toBe(
				m.guide.gem !== "" && m.guide.gem === m.user.gem,
			);
			expect(md.includes("this may not be the same build"), id).toBe(
				!report.dpsComparable,
			);
		}
		// The mismatch branch is exercised: probe 2026-12-21, user Whirling Slash, guide Spark.
		expect(mismatch?.mainSkill.user.gem).toBe("Whirling Slash");
		expect(mismatch?.mainSkill.guide.gem).toBe("Spark");
		expect(mismatch?.dpsComparable).toBe(false);
	}, 900_000);
});
