import { join } from "node:path";
import { describe, expect, test, vi } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildRankedDifferences } from "../../src/report/render.ts";
import { compare, rare, rowOf, unitOf, wear, xmlOf } from "./_weapon-pairs.ts";

// R-08-granted item 8 (spec/R-08-granted.md): PoB catches an error in its own calculation and leaves the old numbers in
// place, so a real swap it fails on read as "no change". `_crash-bridge.lua` makes it fail on one item.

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

const USER = xmlOf("F7", "user");
/** The same name on both, because the rows of the skill they grant say which item it comes with. */
const gloves = (mark: string) =>
	rare(
		"Test Gloves",
		"Riveted Mitts",
		mark,
		"Grants Skill: Level 18 Sigil of Power",
		"+80 to maximum Life",
	);
/** The F7 guide with these gloves: every other difference of the pair stays. */
const guideWith = (mark: string) =>
	wear(xmlOf("F7", "guide"), "Gloves", gloves(mark));

async function reportOn(path: string | undefined, guide: string) {
	bridge.path = path;
	const host = new EngineHost();
	bridge.path = undefined;
	try {
		return await compare(host, guide, USER);
	} finally {
		await host.shutdown();
	}
}

describe("a real item swap PoB fails on (R-08-granted item 8)", () => {
	test("[R-08-granted] it has no number and says why, and every other row is as without it", async () => {
		const clean = await reportOn(undefined, guideWith("Test Fine"));
		expect(rowOf(clean, "Gloves")?.zero).toBe(false);
		const broken = await reportOn(
			join(import.meta.dirname, "_crash-bridge.lua"),
			guideWith("Test Crash"),
		);
		expect(rowOf(broken, "Gloves")).toBeUndefined();
		expect(unitOf(broken, "Gloves")).toMatchObject({
			measuredBy: "none",
			reason: "other",
			note: "Path of Building failed on this change",
		});
		expect(
			buildRankedDifferences(broken).filter((e) => /Gloves/.test(e.key)),
		).toEqual([]);
		const others = (r: CompareReport) => [
			r.rows.filter((x) => x.key !== "slot:Gloves"),
			r.units.filter((u) => !(u.kind === "item" && u.slot === "Gloves")),
		];
		expect(others(broken)).toEqual(others(clean));
	}, 240_000);
});
