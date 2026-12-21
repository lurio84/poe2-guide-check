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

	for (const pair of ["F4"]) {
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
			for (const kind of ["tree", "ascendancy", "weapon-set-node", "support"]) {
				expect(units(d, kind), kind).toEqual([]);
			}
			// PoB2's BuildExportPoE2.lua writes a meta-gem group (Cast on Critical + Bone Cage) as
			// its triggered skill only (one id per .build skill entry); every other group matches.
			expect(
				(
					units(d, "skill-group") as unknown as { op: string; key: string }[]
				).map(({ op, key }) => ({ op, key })),
			).toEqual([
				{ op: "remove", key: "BoneCagePlayer" },
				{ op: "add", key: "MetaCastOnCritPlayer" },
			]);
		}, 120_000);
	}

	// F7's guide allocates 7 nodes (7302, 11838, 13738, 16256, 33093, 37806, 43633) that only its jewels
	// connect (the guide has Voices and From Nothing); jewels are not in a .build. Maintainer
	// 2026-12-12: rebuild without them and list them as not measured (R-32a rule 3 amended).
	// Probed 2026-12-21 at the current pin (was F1 guide, 0.5 tree: 17150, 32976 dropped).
	const JEWEL_ONLY = [7302, 11838, 13738, 16256, 33093, 37806, 43633];
	test("[R-32] F7 guide: nodes only a jewel connects are dropped and listed as unallocated", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F7/guide.txt"),
		});
		const loaded = await host.call<{ tree: { nodes: { id: number }[] } }>(
			"facts",
			{},
		);
		expect(loaded.tree.nodes.map((n) => n.id)).toEqual(
			expect.arrayContaining(JEWEL_ONLY),
		);
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		const rebuilt = await host.call<{
			xml: string;
			assumed: string[];
			unallocated: { id: number; stringId: string }[];
		}>("fromBuildFile", {
			build: parseBuildFile(out.json),
			treeVersion: "1_0",
		});
		expect(rebuilt.unallocated.map((n) => n.id).sort((a, b) => a - b)).toEqual(
			JEWEL_ONLY,
		);
		for (const n of rebuilt.unallocated) expect(n.stringId).not.toBe("");
		expect(rebuilt.assumed.join("\n")).toContain("7302");
		const again = await host.call<Loaded>("load", { xml: rebuilt.xml });
		const d = await diffBuilds(host, orig.buildId, again.buildId);
		const tree = (d.units as unknown as { kind: string; nodes?: number[] }[])
			.filter((u) => u.kind === "tree")
			.flatMap((u) => u.nodes ?? [])
			.sort((a, b) => a - b);
		expect(tree).toEqual(JEWEL_ONLY);
		expect(units(d, "ascendancy")).toEqual([]);
		expect(units(d, "weapon-set-node")).toEqual([]);
	}, 120_000);

	// A wrong class still refuses (here through the foreign start-node check; the node-count
	// threshold has its own test in build-file-unallocated.test.ts).
	test("[R-32] a file whose ascendancy belongs to another class is still refused", async () => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf("F4/guide.txt"),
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

	test("[R-32] an unknown active gem id is refused, naming the id (an unknown support is skipped, R-32e)", async () => {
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
