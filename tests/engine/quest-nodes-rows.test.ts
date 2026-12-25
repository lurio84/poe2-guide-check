import { afterAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { PROFILE_PRESET } from "./_quest-nodes.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

const versionOf = (g: string, u: string): VersionCheck => ({
	tree: { guide: g, user: u, same: g === u },
	target: { guide: g, user: u, same: g === u },
	ok: true,
	warnings: [],
});

describe("quest rewards as passive tree nodes (R-09q)", () => {
	afterAll(async () => {
		await shutdownReportHost();
	});

	// Already true at the pin (config:quest rows vanished with the v0.27.0 bump): a plain guard.
	test("[R-09] R-09q no config:quest key in the ranked rows of any fixture pair", async () => {
		const reports: [string, CompareReport][] = [];
		for (const id of ["F4", "F5", "F6", "F7"] as const)
			reports.push([id, await fixtureReport(id, PROFILE_PRESET)]);
		for (const [id, r] of reports) {
			const full = buildFullReport(r, versionOf("1_0", "1_0"));
			expect(
				r.rows.filter((x) => x.key.startsWith("config:quest")),
				`${id} compare rows`,
			).toEqual([]);
			expect(
				full.rankedDifferences.filter((x) => x.key.startsWith("config:quest")),
				`${id} ranked rows`,
			).toEqual([]);
		}
	}, 1_800_000);
});
