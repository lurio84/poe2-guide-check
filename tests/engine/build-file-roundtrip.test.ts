import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { type BuildDiff, diffBuilds } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";

// R-32a (spec/R-32.md): a GGG `.build` file becomes a PoB build engine-side.
// Ground truth: PoB's own exporter (`BuildExportPoE2.lua`) writes a `.build` from a fixture guide;
// rebuilding it must give back the same passive tree, ascendancy, weapon-set nodes and skill groups.
// Target tests written before the implementation: `test.fails` until the implementer removes `.fails`.
// assumed: BuildExportPoE2.lua runs headless in the bridge (no GUI state needed).
// assumed: the fixture guides' skill groups are all socketed gems the exporter writes (no item-granted
// skills); if one is item-granted, stop and report instead of loosening the assertion.

const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
type Loaded = { buildId: number };
type Loose = { kind: string };
const units = (d: BuildDiff, kind: string) =>
	(d.units as unknown as Loose[]).filter((u) => u.kind === kind);

describe("R-32a .build round trip through PoB's exporter", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	for (const pair of ["F2"]) {
		test(`[R-32] ${pair} guide: export to .build, rebuild, same tree, ascendancy, weapon-set nodes and skill groups`, async () => {
			const orig = await host.call<Loaded>("load", {
				xml: xmlOf(`${pair}/guide.txt`),
			});
			const out = await host.call<{ json: string }>("exportBuildFile", {
				buildId: orig.buildId,
			});
			const parsed = parseBuildFile(out.json);
			const rebuilt = await host.call<{ xml: string; assumed: string[] }>(
				"fromBuildFile",
				{ build: parsed },
			);
			expect(rebuilt.assumed.length).toBeGreaterThan(0);
			const again = await host.call<Loaded>("load", { xml: rebuilt.xml });
			const d = await diffBuilds(host, orig.buildId, again.buildId);
			for (const kind of [
				"tree",
				"ascendancy",
				"weapon-set-node",
				"skill-group",
				"support",
			]) {
				expect(units(d, kind), kind).toEqual([]);
			}
		}, 120_000);
	}

	// F1's guide allocates 3 nodes (17150, 20397, 32976) that only its From Nothing jewel connects;
	// jewels are not in a .build. Maintainer 2026-12-12: rebuild without them and list them as not
	// measured (R-32a rule 3 amended). Target test: `test.fails` without the [R-32] prefix until it
	// passes (R-32 already passes); the implementer removes `.fails` and adds "[R-32] " back.
	test.fails("F1 guide: nodes only a jewel connects are dropped and listed as unallocated", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F1/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const rebuilt = await host.call<{
			xml: string;
			assumed: string[];
			unallocated: { id: number; stringId: string }[];
		}>("fromBuildFile", { build: parseBuildFile(out.json) });
		expect(rebuilt.unallocated.map((n) => n.id).sort((a, b) => a - b)).toEqual([
			17150, 20397, 32976,
		]);
		for (const n of rebuilt.unallocated) expect(n.stringId).not.toBe("");
		expect(rebuilt.assumed.join("\n")).toContain("17150");
		const again = await host.call<Loaded>("load", { xml: rebuilt.xml });
		const d = await diffBuilds(host, orig.buildId, again.buildId);
		const tree = (d.units as unknown as { kind: string; nodeId?: number }[])
			.filter((u) => u.kind === "tree")
			.map((u) => u.nodeId)
			.sort((a, b) => (a ?? 0) - (b ?? 0));
		expect(tree).toEqual([17150, 20397, 32976]);
		expect(units(d, "ascendancy")).toEqual([]);
		expect(units(d, "weapon-set-node")).toEqual([]);
	}, 120_000);

	// Many unconnectable nodes still refuse (the weapon-set trap or a wrong class looks like this):
	// the F2 export with its ascendancy swapped to another class leaves most of the tree unconnected.
	test("[R-32] a file with many unconnectable nodes is still refused", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F2/guide.txt"),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const raw = JSON.parse(out.json) as { ascendancy: string };
		raw.ascendancy = raw.ascendancy.startsWith("Mercenary")
			? "Witch1"
			: "Mercenary3";
		await expect(
			host.call("fromBuildFile", {
				build: parseBuildFile(JSON.stringify(raw)),
			}),
		).rejects.toThrow();
	}, 120_000);

	test("[R-32] an unknown passive id is refused, naming the id", async () => {
		const build = parseBuildFile(
			JSON.stringify({
				name: "t",
				ascendancy: "Mercenary3",
				passives: [{ id: "no_such_node_r32" }],
				skills: [],
				inventory_slots: [],
			}),
		);
		await expect(host.call("fromBuildFile", { build })).rejects.toThrow(
			/no_such_node_r32/,
		);
	});

	test("[R-32] an unknown gem id is refused, naming the id", async () => {
		const build = parseBuildFile(
			JSON.stringify({
				name: "t",
				ascendancy: "Mercenary3",
				passives: [],
				skills: [
					{
						id: "Metadata/Items/Gem/NoSuchGemR32",
						support_skills: [],
					},
				],
				inventory_slots: [],
			}),
		);
		await expect(host.call("fromBuildFile", { build })).rejects.toThrow(
			/NoSuchGemR32/,
		);
	});
});
