import { afterAll, expect, test } from "vitest";
import {
	headlinesOf,
	reportFactsOf,
	SUMMARY_BUDGET,
	summarize,
} from "../../src/mcp/summary.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-12-facts (spec/R-12.md) on the four real pairs.

const version: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

afterAll(async () => {
	await shutdownReportHost();
});

test.each(["F4", "F5", "F6", "F7"] as const)(
	"[R-12] %s: every headline key has a row, and the Spirit warnings are the report's",
	async (id) => {
		const compare = await fixtureReport(id, "pinnacle-boss");
		const full = buildFullReport(compare, version);
		const text = summarize(compare, "x.json", {
			headlines: headlinesOf(full),
			...reportFactsOf(full),
			notice: full.notice,
			...(full.limits ? { limits: full.limits } : {}),
		});
		expect(text.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
		const out = JSON.parse(text);
		const rows = new Set(
			[...out.rows, ...(out.loopRows ?? [])].map((r: { key: string }) => r.key),
		);
		for (const key of [...out.top, ...out.keepYours, ...out.configChecks])
			expect(rows, key).toContain(key);
		const unitIds = new Set(out.units.map((u: { id: string }) => u.id));
		for (const r of out.loopRows ?? []) {
			expect(r.units.length).toBeGreaterThan(0);
			for (const u of r.units) expect(unitIds, u).toContain(u);
		}
		expect(out.spiritWarnings ?? []).toEqual(full.spirit?.warnings ?? []);
	},
	600_000,
);
