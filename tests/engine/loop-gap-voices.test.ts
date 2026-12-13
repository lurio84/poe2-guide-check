import { existsSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-gap-voices (contracts/R-08-gap-voices.md). Expected values from the in-process probe of
// 2026-12-01 (local maintainer data, not in the repo, pin 601768b); F3's sidebar key is TotalDPS.
// PoB2 868135a (2026-12-13): expected values re-derived outside the loop code (fresh load of the user
// XML with the swap written into it, or a direct itemEquip with the guide's item text), a method that
// reproduces the 601768b values above exactly when run at 601768b.
// F3 rests on a tree PoB2 868135a truncates on load (10 user notables), warned by the report (R-35).
// assumed: tolerance 0.01 percentage points; shared setKey across parent Voices and granted jewels.
// assumed: Compare jewel rows 61419, 62152, 26178 are claimed by the Voices set unit.

type JewelUnitLike = {
	kind: string;
	nodeId?: number;
	measuredBy: string;
	dpsPct?: number;
	ehpPct?: number;
	setKey?: string;
};

type ReportLike = {
	dpsStat: string;
	units: JewelUnitLike[];
	unmappedRows: string[];
};

const fx = (id: string, side: "guide" | "user") =>
	`tests/fixtures/${id}/${side}.txt`;
const xmlOf = (id: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(fx(id, side), "utf8"));

const VOICES_NODES = [61419, 62152, 26178] as const;

function voicesUnits(r: ReportLike): JewelUnitLike[] {
	return VOICES_NODES.map((nodeId) =>
		r.units.find((u) => u.kind === "jewel" && u.nodeId === nodeId),
	).filter((u): u is JewelUnitLike => u !== undefined);
}

describe.skipIf(!existsSync(fx("F3", "user")))(
	"Blind-spot loop gap 2: socket-granting jewel set (R-08)",
	() => {
		afterAll(async () => {
			await shutdownReportHost();
		});

		test("[R-08] F3 Voices and its granted-socket jewels form one loop set unit, dpsPct +18.60 ± 0.01, ehpPct -2.18 ± 0.01", async () => {
			const r = (await fixtureReport("F3")) as unknown as ReportLike;
			expect(r.dpsStat).toBe("TotalDPS");
			const members = voicesUnits(r);
			expect(members).toHaveLength(VOICES_NODES.length);
			const setKeys = new Set(members.map((u) => u.setKey));
			expect(setKeys.size).toBe(1);
			const [onlyKey] = setKeys;
			expect(typeof onlyKey).toBe("string");
			expect((onlyKey ?? "").length).toBeGreaterThan(0);
			for (const u of members) {
				expect(u.measuredBy, String(u.nodeId)).toBe("loop");
				expect(
					Math.abs((u.dpsPct ?? Number.NaN) - 18.6017), // 601768b: 22.3313
					String(u.nodeId),
				).toBeLessThan(0.01);
				expect(
					Math.abs((u.ehpPct ?? Number.NaN) - -2.1806), // 601768b: -1.5615
					String(u.nodeId),
				).toBeLessThan(0.01);
			}
			for (const nodeId of VOICES_NODES) {
				expect(r.unmappedRows).not.toContain(`jewel:${nodeId}`);
			}
		}, 300_000);

		test("[R-08] F3 Voices set unit restores cleanly and is order-independent", async () => {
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
					voicesUnits(r)
						.filter((u) => u.measuredBy === "loop")
						.map((u) => [u.nodeId, u.dpsPct, u.ehpPct, u.setKey]);
				expect(pick(fwd)).toHaveLength(VOICES_NODES.length);
				expect(pick(rev)).toEqual(pick(fwd));
			} finally {
				await host.shutdown();
			}
		}, 600_000);
	},
);
