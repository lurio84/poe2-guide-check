import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-gap-disable (contracts/R-08-gap-disable.md). Expected values re-derived on F5 (tree 1_0)
// outside the loop code (fresh load of F5/user.txt with Ferocious Roar disabled); F5's sidebar
// keys are TotalDPS and an ignite line, so the stat is CombinedDPS (R-17x).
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

function findFerociousRoarRemoval(
	r: ReportLike,
): SkillGroupUnitLike | undefined {
	return r.units.find(
		(u) =>
			u.kind === "skill-group" &&
			u.op === "remove" &&
			(u.name === "Ferocious Roar" ||
				u.user?.gems?.some((g) => g.name === "Ferocious Roar")),
	);
}

describe.skipIf(!existsSync(fx("F5", "user")))(
	"Blind-spot loop gap 3: user-only skill group removal (R-08)",
	() => {
		afterAll(async () => {
			await shutdownReportHost();
		});

		test("[R-08] F5 user-only Ferocious Roar skill group removal is a loop unit, dpsPct -1.80 ± 0.01, ehpPct -3.67 ± 0.01", async () => {
			const r = (await fixtureReport("F5")) as unknown as ReportLike;
			expect(r.dpsStat).toBe("CombinedDPS");
			const u = findFerociousRoarRemoval(r);
			expect(u).toBeDefined();
			expect(u?.measuredBy).toBe("loop");
			expect(Math.abs((u?.dpsPct ?? Number.NaN) - -1.797)).toBeLessThan(0.01);
			expect(Math.abs((u?.ehpPct ?? Number.NaN) - -3.6721)).toBeLessThan(0.01);
		}, 300_000);

		test("[R-08] F5 user-only skill group removal restores cleanly and is order-independent", async () => {
			const fwd = (await fixtureReport("F5")) as unknown as ReportLike;
			const host = new EngineHost();
			try {
				const rev = (await compareReport(
					host,
					xmlOf("F5", "guide"),
					xmlOf("F5", "user"),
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
