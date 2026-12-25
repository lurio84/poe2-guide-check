import { describe, expect, test } from "vitest";
import {
	type BuilderRow,
	type Candidate,
	compareRows,
	keyRows,
	mergeRows,
	pickDpsStat,
} from "../../src/compare/rows.ts";
import type { EngineHost } from "../../src/engine/host.ts";

// R-17 slice 1 regression tests for the review fixes (fake builder and candidate data).

const cand = (
	category: string,
	key: string,
	name: string,
	evaluated = true,
): Candidate => ({ category, key, name, evaluated });
const brow = (
	category: string,
	name: string,
	impact: number,
	o: Partial<BuilderRow> = {},
): BuilderRow => ({
	category,
	name,
	impact,
	impactPercent: impact / 10,
	...o,
});

/** Engine stand-in: answers compareCandidates and comparePower per stat. */
function fakeEngine(
	candidates: unknown,
	sidebar: unknown,
	results: Record<string, unknown>,
): EngineHost {
	return {
		call: async (method: string, p: { stat?: string }) => {
			if (method === "compareCandidates") return { candidates, sidebar };
			if (method === "comparePower")
				return { stat: p.stat, results: results[p.stat ?? ""] };
			throw new Error(`unexpected ${method}`);
		},
	} as unknown as EngineHost;
}

describe("compare rows edge cases (R-17 slice 1)", () => {
	test("[R-17] a stat with no builder rows encoded as {} gives zero rows, not a crash", async () => {
		const cands = [
			cand("Item", "slot:Gloves", "G, Gloves"),
			cand("Config", "config:x", "X  (No -> Yes)"),
		];
		const engine = fakeEngine(cands, ["TotalDPS", "TotalEHP"], {
			TotalDPS: {},
			TotalEHP: [brow("Item", "G, Gloves", 5, { slotName: "Gloves" })],
		});
		const { dpsStat, rows } = await compareRows(engine, "<xml/>");
		expect(dpsStat).toBe("TotalDPS");
		expect(rows.map((r) => [r.key, r.dps, r.ehp, r.zero])).toEqual([
			["slot:Gloves", 0, 5, false],
			["config:x", 0, 0, true],
		]);
	});

	test("[R-17] a config var listed twice keys both rows (var, var#2)", () => {
		const cands = [
			cand("Config", "config:v", "Label A  (No -> Yes)"),
			cand("Config", "config:v#2", "Label B  (No -> Yes)"),
		];
		const keyed = keyRows(
			[
				brow("Config", "Label A  (No -> Yes)", 3),
				brow("Config", "Label B  (No -> Yes)", 3),
			],
			cands,
		);
		expect(keyed.map((r) => r.key)).toEqual(["config:v", "config:v#2"]);
	});

	test("[R-17] a skipped same-name candidate never takes a row", () => {
		const cands = [
			cand("Item", "jewel:1", "J, Socket", false),
			cand("Item", "jewel:2", "J, Socket"),
		];
		const [r] = keyRows([brow("Item", "J, Socket", 7)], cands);
		expect(r?.key).toBe("jewel:2");
		expect(r?.ambiguousKeys).toBeUndefined();
	});

	test("[R-17] same-name candidates: all rows present pair in order, fewer rows are ambiguous", () => {
		const cands = [
			cand("Support gem", "support:1:S", "S"),
			cand("Support gem", "support:1:S#2", "S"),
			cand("Tree", "node:5", "N"),
		];
		const both = keyRows(
			[brow("Support gem", "S", 1), brow("Support gem", "S", 2)],
			cands,
		);
		expect(both.map((r) => [r.key, r.impact])).toEqual([
			["support:1:S", 1],
			["support:1:S#2", 2],
		]);

		const one = keyRows([brow("Support gem", "S", 9)], cands, "dps");
		expect(one[0]?.ambiguousKeys).toEqual(["support:1:S", "support:1:S#2"]);
		const rows = mergeRows("TotalDPS", cands, { dps: one, ehp: [] });
		const by = new Map(rows.map((r) => [r.key, r]));
		// Attributed to neither candidate; both flagged, neither called zero.
		for (const k of ["support:1:S", "support:1:S#2"])
			expect(by.get(k)).toMatchObject({ dps: 0, zero: false, ambiguous: true });
		expect(by.get("node:5")).toMatchObject({ zero: true });
		const amb = rows.filter((r) => r.ambiguousKeys);
		expect(amb).toHaveLength(1);
		expect(amb[0]).toMatchObject({
			dps: 9,
			ehp: 0,
			ambiguousKeys: ["support:1:S", "support:1:S#2"],
		});
	});

	test("[R-17] more same-name rows than candidates, or no candidate, throws", () => {
		const cands = [cand("Skill gem", "group:1", "A")];
		expect(() =>
			keyRows([brow("Skill gem", "A", 1), brow("Skill gem", "A", 2)], cands),
		).toThrow(/2 builder rows for 1 candidates/);
		expect(() => keyRows([brow("Skill gem", "B", 1)], cands)).toThrow(
			/unknown row key/,
		);
	});

	test("[R-17] dps stat follows the sidebar priority", () => {
		expect(pickDpsStat(["TotalDPS", "FullDPS"])).toBe("FullDPS");
		expect(pickDpsStat(["TotalEHP", "CombinedDPS", "TotalDPS"])).toBe(
			"CombinedDPS",
		);
		expect(pickDpsStat(["TotalEHP"])).toBe("none");
	});

	test("[R-17x] the stat both builds can use needs a DPS line at measuring time, unless a line was skipped", async () => {
		const stat = async (sidebar: string[], lineSkipped: boolean) =>
			(
				await compareRows(
					fakeEngine([], sidebar, { CombinedDPS: {}, TotalEHP: {} }),
					"<xml/>",
					...([undefined, undefined, undefined, undefined, undefined] as const),
					{ stat: "CombinedDPS", lineSkipped },
				)
			).dpsStat;
		expect(await stat(["TotalDPS", "TotalEHP"], false)).toBe("CombinedDPS");
		expect(await stat(["PoisonDPS", "TotalEHP"], false)).toBe("CombinedDPS");
		expect(await stat(["TotalEHP"], false)).toBe("none");
		expect(await stat(["TotalEHP"], true)).toBe("CombinedDPS");
	});
});
