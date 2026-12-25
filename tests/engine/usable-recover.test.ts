import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuild } from "../../src/parse.ts";
import { buildFullReport } from "../../src/report/render.ts";
import { versionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-recover item 8: the engine fails on purpose (`_fault-bridge.lua`) while it reads what a change needs, tries a
// jewel in a socket or measures a gem level usable now. That change is "not measured" and every other number stays.

const bridge = vi.hoisted(() => ({ path: undefined as string | undefined }));
vi.mock("../../src/engine/paths.ts", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("../../src/engine/paths.ts")>();
	return {
		...actual,
		runtimePaths: () => {
			const paths = actual.runtimePaths();
			return bridge.path ? { ...paths, bridge: bridge.path } : paths;
		},
	};
});

const has = existsSync("tests/fixtures/F7/user.txt");
const xml = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F7/${side}.txt`, "utf8"));
const NOTE = "Path of Building failed on this change";

async function faultyReport(faults: string): Promise<CompareReport> {
	bridge.path = join(import.meta.dirname, "_fault-bridge.lua");
	vi.stubEnv("POE2GC_FAULT", faults);
	const host = new EngineHost();
	bridge.path = undefined;
	try {
		return await compareReport(host, xml("guide"), xml("user"), {
			preset: "pinnacle-boss",
		});
	} finally {
		vi.unstubAllEnvs();
		await host.shutdown();
	}
}

describe.skipIf(!has)(
	"a change that fails after its number (R-08-recover)",
	() => {
		let clean: CompareReport;
		beforeAll(async () => {
			clean = await fixtureReport("F7", "pinnacle-boss");
		}, 300_000);
		afterAll(shutdownReportHost);

		/** `broken` is `clean` with only `lost` (and its row) not measured, and no card or ranked row names it. */
		function onlyLost(broken: CompareReport, lost: ClassifiedUnit | undefined) {
			const at = clean.units.indexOf(lost as ClassifiedUnit);
			expect(at).toBeGreaterThanOrEqual(0);
			expect(broken.units[at]).toMatchObject({
				measuredBy: "none",
				reason: "other",
				note: NOTE,
			});
			for (const field of ["needs", "usableNow", "flags", "dpsPct"])
				expect(broken.units[at]).not.toHaveProperty(field);
			const others = (r: CompareReport) => r.units.filter((_, i) => i !== at);
			expect(others(broken)).toEqual(others(clean));
			const failed = new Set(broken.failedChanges?.map((f) => f.id));
			expect(failed.size).toBe(1);
			expect(broken.rows).toEqual(clean.rows.filter((r) => !failed.has(r.key)));
		}

		const gemLevels = () =>
			clean.units.filter(
				(u) => u.kind === "gem-level" && u.measuredBy === "loop",
			);

		test("[R-08-recover] while its requirements are read", async () => {
			const broken = await faultyReport("requirements/gemLevel:1:measure");
			onlyLost(broken, gemLevels()[0]);
		}, 300_000);

		test("[R-08-recover] while a gem level usable now is measured", async () => {
			const spark = gemLevels().find((u) => u.usableNow);
			// Both gem levels of F7 need more than the player has, so both are measured again, in this order.
			const nth = gemLevels().findIndex((u) => u.usableNow) + 1;
			const set = clean.basis.ehpWeaponSet?.user;
			const passes = set?.measured === set?.saved ? 1 : 2;
			const broken = await faultyReport(
				`gemLevel:${gemLevels().length * passes + nth}:measure`,
			);
			onlyLost(broken, spark);
		}, 300_000);

		test("[R-08-recover] while a jewel is tried in a socket", async () => {
			const broken = await faultyReport("jewelPlaces:1:measure");
			const key = broken.failedChanges?.[0]?.id ?? "";
			expect(key).toMatch(/^jewel:\d+$/);
			expect(clean.rows.find((r) => r.key === key)?.place).toBeDefined();
			onlyLost(
				broken,
				clean.units.find(
					(u) => u.kind === "jewel" && key === `jewel:${u.nodeId}`,
				),
			);
			const full = buildFullReport(
				broken,
				versionCheck(parseBuild(xml("guide")), parseBuild(xml("user"))),
			);
			expect(full.rankedDifferences.map((r) => r.key)).not.toContain(key);
		}, 300_000);
	},
);
