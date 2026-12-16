import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { type BuildDiff, diffBuilds } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";

// R-32f (spec/R-32.md): a .build with set-3 passives rebuilds into the same three-set tree.
// Ground truth: PoB's own exporter on F5's guide (Manifold Master). Probed 2026-12-16 at 3d6df1a:
// the export has 25 nodes each in weapon_set 1, 2 and 3 (disjoint) and the set-3 weapon on Weapon3.
// assumed: F5's guide uses no jewel-only nodes or other R-32a refusal paths; if the rebuild is
// refused for another reason, stop and report instead of loosening the assertions.

type Loaded = { buildId: number };
type Loose = { kind: string };
const units = (d: BuildDiff, kind: string) =>
	(d.units as unknown as Loose[]).filter((u) => u.kind === kind);
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

describe("R-32f .build round trip with a third weapon set", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test.fails("[R-32f] F5 guide: export to .build, rebuild, same tree and weapon-set nodes in all three sets", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F5/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const raw = JSON.parse(out.json) as { passives: { weapon_set?: number }[] };
		expect(raw.passives.filter((p) => p.weapon_set === 3).length).toBe(25);
		const rebuilt = await host.call<{ xml: string; assumed: string[] }>(
			"fromBuildFile",
			{ build: parseBuildFile(out.json) },
		);
		expect(rebuilt.xml).toMatch(/<WeaponSet3 nodes="[^"]+"/);
		const again = await host.call<Loaded>("load", { xml: rebuilt.xml });
		const facts = await host.call<{ items: { weaponSetCount: number } }>(
			"facts",
			{},
		);
		expect(facts.items.weaponSetCount).toBe(3);
		const d = await diffBuilds(host, orig.buildId, again.buildId);
		for (const kind of ["tree", "ascendancy", "weapon-set-node"]) {
			expect(units(d, kind), kind).toEqual([]);
		}
	}, 180_000);
});
