import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-12-verdict (spec/R-12.md). Target test written by Claude before the implementation.
// Moved off the 0.5 pairs F1-F3 to the 1.0 pairs F4-F7 (2026-12-21); the illegal row that must never
// headline is F5's Rageforged II (was F2's Minion Pact II; flagged illegal under pinnacle-boss, probe 2026-12-21).
// biome-ignore lint/suspicious/noExplicitAny: module shape checked by the tests
const summary = (): Promise<any> => import("../../src/mcp/summary.ts");

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};
type Entry = { key: string; cardNotes?: string[] };
const keys = (xs: readonly { key: string }[] | undefined) =>
	(xs ?? []).map((x) => x.key);

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-12-verdict", () => {
	test.each(["F4", "F5", "F6", "F7"] as const)(
		"[R-12] %s: summary header carries the headline lists",
		async (id) => {
			const report = await fixtureReport(id, "pinnacle-boss");
			const full = buildFullReport(report, version) as unknown as {
				topDifferences: Entry[];
				keepYours: Entry[];
				noVerdict?: Entry[];
				configChecks: Entry[];
			};
			const { summarize, headlinesOf } = await summary();
			const h = headlinesOf(full);
			// R-11m: the F6 guide's boots are the only card with no verdict; the list is absent when empty.
			const noVerdict = id === "F6" ? { noVerdict: ["slot:Boots"] } : {};
			expect(keys(full.noVerdict)).toEqual(noVerdict.noVerdict ?? []);
			// R-11l, R-11m: each pair has cards with a note.
			const noted = [
				...full.topDifferences,
				...full.keepYours,
				...(full.noVerdict ?? []),
			].flatMap((x) => (x.cardNotes ? [[x.key, x.cardNotes]] : []));
			expect(noted.length).toBeGreaterThan(0);
			expect(h).toEqual({
				top: keys(full.topDifferences),
				keepYours: keys(full.keepYours),
				...noVerdict,
				configChecks: keys(full.configChecks),
				cardNotes: Object.fromEntries(noted),
			});
			const text: string = summarize(report, "x.json", { headlines: h });
			expect(text.length).toBeLessThanOrEqual(32_000);
			const obj = JSON.parse(text);
			expect(obj.top).toEqual(h.top);
			expect(obj.keepYours).toEqual(h.keepYours);
			expect(obj.noVerdict).toEqual(h.noVerdict);
			expect(obj.configChecks).toEqual(h.configChecks);
			const order = Object.keys(obj);
			const at = order.indexOf("dpsComparable");
			const lists = ["top", "keepYours", ...Object.keys(noVerdict)];
			expect(order.slice(at + 1, at + 2 + lists.length)).toEqual([
				...lists,
				"configChecks",
			]);
			if (id === "F5") {
				const key = "support:3:Rageforged II";
				expect(keys(report.rows)).toContain(key);
				expect(obj.top).not.toContain(key);
			}
			// without headlines the summary is unchanged
			expect(summarize(report, "x.json")).not.toContain('"keepYours"');
		},
	);

	test("[R-12] compare_builds passes the lists and tells the model how to use them", () => {
		const src =
			readFileSync("src/mcp/server.ts", "utf8") +
			readFileSync("src/mcp/compare.ts", "utf8");
		expect(src).toContain("headlinesOf(");
		expect(src).toMatch(/`top`/);
		expect(src).toMatch(/`keepYours`/);
		expect(src).toMatch(/`configChecks`/);
	});
});
