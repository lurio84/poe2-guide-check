import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { parseCliArgs } from "../../src/cli.ts";
import { compareOptionsFor } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { applyGuideSets } from "../../src/guide-sets.ts";
import { parseBuild } from "../../src/parse.ts";
import { guideSetLines } from "../../src/report/render.ts";

const multiset = decodeShareCode(
	readFileSync("tests/fixtures/unit/multiset-gemling.txt", "utf8"),
);

describe("R-19 guide set selection (extra unit cases)", () => {
	test("[R-19] no --guide-* flag leaves guideSets out of the CLI result", () => {
		const r = parseCliArgs(["g.txt", "u.txt"]) as Record<string, unknown>;
		expect(r.kind).toBe("run");
		expect("guideSets" in r).toBe(false);
	});

	test("[R-19] an empty or undefined selection adds no compare option", () => {
		expect(compareOptionsFor("none", undefined)).toBeUndefined();
		expect(compareOptionsFor("none", {})).toBeUndefined();
		expect(compareOptionsFor("none", { tree: undefined })).toBeUndefined();
		expect(compareOptionsFor("mapping", {})).toEqual({ preset: "mapping" });
		expect(compareOptionsFor("none", { items: "2" })).toEqual({
			guideSets: { items: "2" },
		});
		expect(applyGuideSets(multiset, undefined)).toBe(multiset);
	});

	test("[R-19] a self-closing container without the attribute gets it added", () => {
		const xml = multiset
			.replace(/<Config activeConfigSet="[^"]*">/, "<Config>")
			.replace(/<Tree activeSpec="[^"]*">/, "<Tree>");
		const out = applyGuideSets(xml, { config: "Act1", tree: "2" });
		expect(parseBuild(out).active.configSetId).toBe("1");
		expect(parseBuild(out).active.specId).toBe("2");
	});

	test("[R-19] the header block lists every set per kind and marks the compared one", () => {
		const report = {
			basis: {
				guideSets: {
					used: { tree: "2", skills: "1", items: "1", config: "1" },
					available: {
						tree: [
							{ id: "1", title: "Leveling" },
							{ id: "2", title: "Endgame" },
						],
						skills: [{ id: "1", title: "" }],
						items: [{ id: "1", title: "Default" }],
						config: [],
					},
				},
			},
		} as unknown as CompareReport;
		expect(guideSetLines(report)).toEqual([
			'Guide passive trees: 1 "Leveling", 2 "Endgame" (compared)',
			'Guide skill sets: 1 "" (compared)',
			'Guide item sets: 1 "Default" (compared)',
			"Guide config sets: (none)",
		]);
		expect(guideSetLines({ basis: {} } as unknown as CompareReport)).toEqual(
			[],
		);
	});
});
