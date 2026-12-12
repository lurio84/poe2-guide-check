import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";

// R-32a rule 3 exception (spec/R-32.md): at most max(3, 5 % of the file's distinct passives) nodes PoB
// cannot allocate are dropped and listed in `unallocated`; more still refuse.
// armour37, area_attacks30, attributes100_ and cold_penetration10 are not reachable from the Mercenary
// start alone (probed 2026-12-12, PoB2 pin); projectiles18 is.

type Rebuilt = {
	xml: string;
	assumed: string[];
	unallocated: { id: number; stringId: string }[];
};
const file = (passives: { id: string; weapon_set?: number }[]) =>
	parseBuildFile(
		JSON.stringify({
			name: "t",
			ascendancy: "Mercenary3",
			passives,
			skills: [],
			inventory_slots: [],
		}),
	);
const specNodes = (xml: string) =>
	(xml.match(/<Spec [^>]*nodes="([^"]*)"/)?.[1] ?? "").split(",");

describe("R-32a unallocatable passives", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-32] up to 3 unconnectable nodes are dropped, listed and named in assumed", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file([
				{ id: "armour37" },
				{ id: "area_attacks30" },
				{ id: "attributes100_" },
				{ id: "projectiles18" },
			]),
		});
		expect(r.unallocated).toEqual([
			{ id: 17150, stringId: "armour37" },
			{ id: 20397, stringId: "area_attacks30" },
			{ id: 32976, stringId: "attributes100_" },
		]);
		const nodes = specNodes(r.xml);
		for (const id of ["17150", "20397", "32976"])
			expect(nodes).not.toContain(id);
		expect(nodes).toContain("59915");
		const line = r.assumed.find((a) => a.includes("17150 (armour37)"));
		expect(line).toBeDefined();
		expect(line).toContain("32976 (attributes100_)");
	}, 60_000);

	test("[R-32] a dropped weapon-set node leaves its weapon set too", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file([
				{ id: "armour37", weapon_set: 1 },
				{ id: "projectiles18", weapon_set: 1 },
			]),
		});
		expect(r.unallocated).toEqual([{ id: 17150, stringId: "armour37" }]);
		expect(r.xml).toMatch(/<WeaponSet1 nodes="59915"\/>/);
	}, 60_000);

	test("[R-32] a file with nothing to drop returns an empty unallocated list", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file([{ id: "projectiles18" }]),
		});
		expect(r.unallocated).toEqual([]);
		expect(r.assumed.some((a) => a.includes("cannot allocate"))).toBe(false);
	}, 60_000);

	test("[R-32] more unconnectable nodes than the threshold are refused, naming each", async () => {
		await expect(
			host.call("fromBuildFile", {
				build: file([
					{ id: "armour37" },
					{ id: "area_attacks30" },
					{ id: "attributes100_" },
					{ id: "cold_penetration10" },
				]),
			}),
		).rejects.toThrow(/17150 \(armour37\).*55250 \(cold_penetration10\)/);
	}, 60_000);
});
