import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-08-gap-voices (contracts/R-08-gap-voices.md). Migrated off F3 to a synthetic pair from F7/guide:
// F7/guide sockets Voices at 38296 with three jewels in its granted sockets (23960, 26178, 62152);
// F7/user does not allocate socket 38296, so the user side here is F7/guide with those four <Socket>
// entries removed (keeping node 38296 allocated). Expected values re-derived from engine probe at
// current pin (fe64d19): FullDPS +15.7509%, EHP +3.8278%.
// assumed: tolerance 0.01 percentage points; shared setKey across parent Voices and granted jewels.
// assumed: Compare jewel rows 38296, 23960, 26178, 62152 are claimed by the Voices set unit.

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

const guidePath = "tests/fixtures/F7/guide.txt";
const VOICES_NODES = [38296, 23960, 26178, 62152] as const;

function makeVoicesPair(): { guideXml: string; userXml: string } {
	const guideXml = decodeShareCode(readFileSync(guidePath, "utf8"));
	const nodeSet = new Set<number>(VOICES_NODES);
	let removed = 0;
	const userXml = guideXml.replace(
		/[ \t]*<Socket\b[^>]*\bnodeId="(\d+)"[^>]*\/>\r?\n?/g,
		(m, id: string) => {
			if (!nodeSet.has(Number(id))) return m;
			removed++;
			return "";
		},
	);
	expect(removed).toBe(VOICES_NODES.length);
	return { guideXml, userXml };
}

function voicesUnits(r: ReportLike): JewelUnitLike[] {
	return VOICES_NODES.map((nodeId) =>
		r.units.find((u) => u.kind === "jewel" && u.nodeId === nodeId),
	).filter((u): u is JewelUnitLike => u !== undefined);
}

describe.skipIf(!existsSync(guidePath))(
	"Blind-spot loop gap 2: socket-granting jewel set (R-08)",
	() => {
		let host: EngineHost;
		let fwd: ReportLike;

		beforeAll(async () => {
			host = new EngineHost();
			const { guideXml, userXml } = makeVoicesPair();
			fwd = (await compareReport(
				host,
				guideXml,
				userXml,
			)) as unknown as ReportLike;
		}, 300_000);

		afterAll(async () => {
			await host.shutdown();
		});

		test("[R-08] F7 Voices and its granted-socket jewels form one loop set unit, dpsPct +15.75 ± 0.01, ehpPct +3.83 ± 0.01", () => {
			expect(fwd.dpsStat).toBe("FullDPS");
			const members = voicesUnits(fwd);
			expect(members).toHaveLength(VOICES_NODES.length);
			const setKeys = new Set(members.map((u) => u.setKey));
			expect(setKeys.size).toBe(1);
			const [onlyKey] = setKeys;
			expect(typeof onlyKey).toBe("string");
			expect((onlyKey ?? "").length).toBeGreaterThan(0);
			for (const u of members) {
				expect(u.measuredBy, String(u.nodeId)).toBe("loop");
				expect(
					Math.abs((u.dpsPct ?? Number.NaN) - 15.7509),
					String(u.nodeId),
				).toBeLessThan(0.01);
				expect(
					Math.abs((u.ehpPct ?? Number.NaN) - 3.8278),
					String(u.nodeId),
				).toBeLessThan(0.01);
			}
			for (const nodeId of VOICES_NODES) {
				expect(fwd.unmappedRows).not.toContain(`jewel:${nodeId}`);
			}
		});

		test("[R-08] F7 Voices set unit restores cleanly and is order-independent", async () => {
			const { guideXml, userXml } = makeVoicesPair();
			const rev = (await compareReport(host, guideXml, userXml, {
				loopOrder: "reversed",
			})) as unknown as ReportLike;
			const pick = (r: ReportLike) =>
				voicesUnits(r)
					.filter((u) => u.measuredBy === "loop")
					.map((u) => [u.nodeId, u.dpsPct, u.ehpPct, u.setKey]);
			expect(pick(fwd)).toHaveLength(VOICES_NODES.length);
			expect(pick(rev)).toEqual(pick(fwd));
		}, 600_000);
	},
);
