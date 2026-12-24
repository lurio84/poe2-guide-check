import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, test, vi } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { ENGINE_TIMEOUT, EngineHost } from "../../src/engine/host.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-08-recover (spec/R-08-recover.md): the engine fails on one change on purpose (`_fault-bridge.lua` breaks the undo
// or the measurement of the n-th mutation of a kind, leaving the player without a helmet) and every other number must
// be the one of the report without the failure.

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

const has = existsSync("tests/fixtures/F6/user.txt");
const xml = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F6/${side}.txt`, "utf8"));
const NOTE = "Path of Building failed on this change";
type Report = CompareReport & {
	failedChanges?: { id: string; error: string }[];
};

/** The F6 report on an engine with these faults. */
async function faultyReport(faults: string): Promise<Report> {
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

describe.skipIf(!has)("a change the engine fails on (R-08-recover)", () => {
	afterAll(shutdownReportHost);

	// F6 removes four of the player's skill groups, so `socketGroupToggle` runs four times for DPS and again for EHP, which
	// is read in the player's other weapon set. The first group fails in the DPS pass, so its EHP is never asked for and
	// the sixth toggle is the third group's, in the EHP pass.
	test("[R-08-recover] costs that change only, and nothing is measured on the build it broke", async () => {
		const clean: Report = await fixtureReport("F6", "pinnacle-boss");
		const removed = clean.units.filter(
			(u) => u.kind === "skill-group" && u.measuredBy === "loop",
		);
		expect(removed).toHaveLength(4);
		const lost = new Set<ClassifiedUnit | undefined>([removed[0], removed[2]]);
		const broken = await faultyReport(
			"socketGroupToggle:1:undo,socketGroupToggle:6:measure",
		);
		const expected = clean.units.map((u): ClassifiedUnit => {
			if (u.measuredBy !== "loop" || !lost.has(u)) return u;
			const { dpsPct: _d, ehpPct: _e, outsideMetric: _o, ...rest } = u;
			return {
				...rest,
				measuredBy: "none",
				reason: "other",
				note: NOTE,
			} as ClassifiedUnit;
		});
		expect(broken.units).toEqual(expected);
		expect(broken.failedChanges).toEqual([
			{
				id: expect.stringMatching(/^group-disable:\d+$/),
				error: expect.stringMatching(
					/^bridge\.lua:\d+: loopMeasure restore mismatch for [^\\/]+$/,
				),
			},
			{
				id: expect.stringMatching(/^group-disable:\d+$/),
				error: expect.stringMatching(
					/^_fault-bridge\.lua:\d+: injected failure$/,
				),
			},
		]);
		expect(clean.failedChanges).toBeUndefined();
		const { failedChanges: _, ...rest } = broken;
		expect({ ...rest, units: [] }).toEqual({ ...clean, units: [] });
	}, 400_000);

	// PoB catches an error in its frame and keeps the old numbers, so without a check the change reads as 0.0 %.
	test("[R-08-recover] a crash inside PoB's calculation is a failed change, not 0.0 %", async () => {
		const clean: Report = await fixtureReport("F6", "pinnacle-boss");
		const chayula = (r: Report) =>
			r.units.find(
				(u) => u.kind === "skill-group" && u.name === "Hand of Chayula",
			);
		expect(chayula(clean)).toMatchObject({ op: "remove", measuredBy: "loop" });
		const broken = await faultyReport("socketGroupToggle:1:crash");
		expect(chayula(broken)).toMatchObject({ measuredBy: "none", note: NOTE });
		expect(broken.failedChanges).toEqual([
			{
				id: expect.stringMatching(/^group-disable:\d+$/),
				error: expect.stringMatching(
					/^_fault-bridge\.lua:\d+: injected crash$/,
				),
			},
		]);
		const others = (r: Report) => r.units.filter((u) => u !== chayula(r));
		expect(others(broken)).toEqual(others(clean));
	}, 400_000);

	test("[R-08-recover] a build that comes back different stops the report", async () => {
		await expect(faultyReport("socketGroupToggle:1:stuck")).rejects.toThrow(
			/restore mismatch for \w+ after loading the build again/,
		);
	}, 240_000);
});

describe.skipIf(!has)("a call that times out (R-08-recover, R-06)", () => {
	test("[R-06-dead-engine] a change lost before the engine lost the build is still an unknown token", async () => {
		const host = new EngineHost();
		try {
			const load = (side: "guide" | "user") =>
				host.call<{ buildId: number }>("load", { xml: xml(side) });
			const ehp = (buildId: number) =>
				host.call("calc", { buildId, keys: ["TotalEHP"] });
			const change = (buildId: number) =>
				host.call<{ token: number }>("mutate", {
					buildId,
					kind: "socketGroupToggle",
					group: 1,
					enabled: false,
				});
			const badLoad = () =>
				expect(
					host.call("load", { xml: "<PathOfBuilding2><Build" }),
				).rejects.toThrow();
			const { buildId } = await load("user");
			const { token: lost } = await change(buildId);
			await ehp((await load("guide")).buildId);
			await ehp(buildId); // loaded again, without the change
			await badLoad();
			await expect(
				host.call("restore", { buildId, token: lost }),
			).rejects.toThrow(`unknown token ${lost}`);
			// The same with a change of the latest load: that one is undone by the next load.
			const { token } = await change(buildId);
			await badLoad();
			await host.call("restore", { buildId, token });
			await expect(host.call("restore", { buildId, token })).rejects.toThrow(
				`unknown token ${token}`,
			);
		} finally {
			await host.shutdown();
		}
	}, 120_000);

	test.each(["weaponSetEhp", "comparePower", "loopMeasure"])(
		"[R-06-dead-engine] in %s: the report stops with that error, and the engine works again",
		async (slow) => {
			const host = new EngineHost();
			try {
				const limits = host as unknown as { callTimeoutMs: number };
				const usual = limits.callTimeoutMs;
				const call = host.call.bind(host);
				vi.spyOn(host, "call").mockImplementation(async (method, params) => {
					if (method === slow) limits.callTimeoutMs = 1;
					try {
						return await call(method, params);
					} finally {
						limits.callTimeoutMs = usual;
					}
				});
				const pid = host.pid;
				const err = await compareReport(host, xml("guide"), xml("user"), {
					preset: "pinnacle-boss",
				}).catch((e: unknown) => e);
				expect(err).toMatchObject({
					code: ENGINE_TIMEOUT,
					message: expect.stringContaining(`${slow} timed out after 1 ms`),
				});
				// Undoing the open changes neither starts a new engine nor loads the build.
				expect(host.pid).toBe(pid);
				const { buildId } = await call<{ buildId: number }>("load", {
					xml: xml("user"),
				});
				expect(host.pid).not.toBe(pid);
				await call("calc", { buildId, keys: ["TotalEHP"] });
			} finally {
				vi.restoreAllMocks();
				await host.shutdown();
			}
		},
		240_000,
	);
});
