import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-gap-disable (contracts/R-08-gap-disable.md). Expected values from the in-process probe of
// 2026-12-01 (local maintainer data, not in the repo, pin 601768b); F3's sidebar key is TotalDPS.
// PoB2 868135a (2026-12-13): expected values re-derived outside the loop code (fresh load of the user
// XML with the swap written into it, or a direct itemEquip with the guide's item text), a method that
// reproduces the 601768b values above exactly when run at 601768b.
// F3 rests on a tree PoB2 868135a truncates on load (10 user notables), not flagged by the tool yet.
// assumed: tolerance 0.01 percentage points.

type SkillGroupUnitLike = {
	kind: string;
	op?: string;
	name?: string;
	user?: { gems?: { name: string }[] } | null;
	measuredBy: string;
	dpsPct?: number;
	ehpPct?: number;
	outsideMetric?: boolean;
};

type ReportLike = {
	dpsStat: string;
	units: SkillGroupUnitLike[];
};

const fx = (id: string, side: "guide" | "user") =>
	`tests/fixtures/${id}/${side}.txt`;
const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(fx(id, side), "utf8"));

function findBlasphemyRemoval(r: ReportLike): SkillGroupUnitLike | undefined {
	return r.units.find(
		(u) =>
			u.kind === "skill-group" &&
			u.op === "remove" &&
			(u.name === "Blasphemy" ||
				u.user?.gems?.some((g) => g.name === "Blasphemy")),
	);
}

describe.skipIf(!existsSync(fx("F3", "user")))(
	"Blind-spot loop gap 3: user-only skill group removal (R-08)",
	() => {
		afterAll(async () => {
			await shutdownReportHost();
		});

		test("[R-08] F3 user-only Blasphemy skill group removal is a loop unit, dpsPct -18.10 ± 0.01, ehpPct 0", async () => {
			const r = (await fixtureReport("F3")) as unknown as ReportLike;
			expect(r.dpsStat).toBe("TotalDPS");
			const u = findBlasphemyRemoval(r);
			expect(u).toBeDefined();
			expect(u?.measuredBy).toBe("loop");
			expect(Math.abs((u?.dpsPct ?? Number.NaN) - -18.1002)).toBeLessThan(0.01); // 601768b: -13.1468
			expect(u?.ehpPct).toBe(0);
		}, 300_000);

		test("[R-08] F3 user-only skill group removal restores cleanly and is order-independent", async () => {
			const fwd = (await fixtureReport("F3")) as unknown as ReportLike;
			const host = new EngineHost();
			try {
				const rev = (await compareReport(
					host,
					xmlOf("F3", "guide"),
					xmlOf("F3", "user"),
					{ loopOrder: "reversed" },
				)) as unknown as ReportLike;
				const pick = (r: ReportLike) =>
					r.units
						.filter(
							(u) =>
								u.kind === "skill-group" &&
								u.op === "remove" &&
								u.measuredBy === "loop",
						)
						.map((u) => [u.name, u.dpsPct, u.ehpPct, u.outsideMetric]);
				expect(pick(fwd).length).toBeGreaterThan(0);
				expect(pick(rev)).toEqual(pick(fwd));
			} finally {
				await host.shutdown();
			}
		}, 600_000);
	},
);
