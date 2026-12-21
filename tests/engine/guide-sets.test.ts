import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
	type CompareReportOptions,
	compareReport,
} from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { multisetXml } from "./_multiset.ts";

// R-19 target tests. The module does not exist yet: a variable path keeps typecheck green.
const modPath = "../../src/guide-sets.ts";
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

// Synthetic multi-set guide built from F4 (tests/engine/_multiset.ts; was the 0.5 multiset-gemling fixture).
const multiset = multisetXml;
const all5 = { tree: "5", skills: "5", items: "5", config: "5" };
const opts = (o: Record<string, unknown>) => o as CompareReportOptions;
const basisOf = (r: unknown) => (r as { basis: Record<string, unknown> }).basis;

describe("R-19 guide set selection (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-19] a selection gives the same report as the rewritten guide XML, and differs from the default", async () => {
		const { applyGuideSets } = await import(modPath);
		const selected = await compareReport(
			host,
			multiset,
			multiset,
			opts({ guideSets: all5 }),
		);
		const rewritten = await compareReport(
			host,
			applyGuideSets(multiset, all5),
			multiset,
		);
		const byDefault = await compareReport(host, multiset, multiset);
		expect(JSON.stringify(selected)).toBe(JSON.stringify(rewritten));
		expect(JSON.stringify(selected)).not.toBe(JSON.stringify(byDefault));
		const gs = basisOf(selected).guideSets as {
			used: Record<string, string>;
			available: Record<string, { id: string; title: string }[]>;
		};
		expect(gs.used).toEqual(all5);
		for (const kind of ["tree", "skills", "items", "config"])
			expect(gs.available[kind]?.map((s) => s.title).sort()).toEqual([
				"Act1",
				"Act2",
				"Act3",
				"Act4",
				"Act5",
			]);
		// Default report on a multi-set guide still names the sets it compared (fixture's active ids).
		expect(
			(basisOf(byDefault).guideSets as { used: Record<string, string> }).used,
		).toEqual({ tree: "3", skills: "4", items: "4", config: "4" });
	}, 900_000);

	test("[R-19] an invalid selection is refused before any load", async () => {
		await expect(
			compareReport(
				host,
				multiset,
				multiset,
				opts({ guideSets: { items: "9" } }),
			),
		).rejects.toThrow(/item set/i);
		// Stays unchanged on single-set guides: F4 has no guideSets in its basis (probed 2026-12-21; was F1).
		const f4 = await compareReport(
			host,
			xmlOf("F4/guide.txt"),
			xmlOf("F4/user.txt"),
		);
		expect("guideSets" in basisOf(f4)).toBe(false);
	}, 900_000);
});
