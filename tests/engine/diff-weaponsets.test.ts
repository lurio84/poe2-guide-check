import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { type BuildDiff, diffBuilds } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-07 weapon sets through the engine. Expected values come from the engine probes
// %TEMP%/r07-weaponset-probe.json and %TEMP%/r07-config-probe/ws.mts (2026-11-29), not from the XML.
// Contract: contracts/R-07-weaponsets.md.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
type Loaded = { buildId: number };
type Loose = {
	kind: string;
	nodeId?: number;
	key?: string | null;
	slot?: string;
	userSlot?: string;
	guide?: unknown;
	user?: unknown;
};
const units = (d: BuildDiff, kind: string) =>
	(d.units as unknown as Loose[]).filter((u) => u.kind === kind);
const mapping = (d: BuildDiff) =>
	(d as { weaponSetMapping?: string }).weaponSetMapping;

const F2_NODES = [
	535, 2113, 4346, 4519, 4536, 6891, 9444, 11598, 13419, 13724, 16705, 17548,
	20677, 29959, 34621, 37514, 38541, 44516, 52399, 56265, 59694, 61601,
];

describe("weapon sets through the engine (R-07)", () => {
	let host: EngineHost;
	const diffPair = async (pair: string) => {
		const g = await host.call<Loaded>("load", {
			xml: xmlOf(`${pair}/guide.txt`),
		});
		const u = await host.call<Loaded>("load", {
			xml: xmlOf(`${pair}/user.txt`),
		});
		return diffBuilds(host, g.buildId, u.buildId);
	};
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-07] facts: groups carry set1/set2; F1 user's bow attack is bound to set 2 only", async () => {
		const d = await diffPair("F1");
		const groups = d.user.skills.groups;
		for (const g of groups) {
			expect(typeof g.set1).toBe("boolean");
			expect(typeof g.set2).toBe("boolean");
		}
		const bow = groups.find((g) =>
			g.gems.some((x) => x.skillId === "MeleeBowPlayer"),
		);
		expect(bow).toMatchObject({ set1: false, set2: true });
	});

	test("[R-07] F1: sets are mirrored (swapped); 5 node units, no group units", async () => {
		const d = await diffPair("F1");
		expect(mapping(d)).toBe("swapped");
		expect(units(d, "weapon-set-node").map((u) => u.nodeId)).toEqual([
			12890, 26432, 32976, 42118, 44605,
		]);
		expect(units(d, "weapon-set-group")).toEqual([]);
	});

	test("[R-07] F1: weapon items compare across the swap and name the user's own slot", async () => {
		const d = await diffPair("F1");
		const w = units(d, "item").filter((u) => u.slot?.startsWith("Weapon"));
		expect(w.map((u) => [u.slot, u.userSlot])).toEqual([
			["Weapon 1 Swap", "Weapon 1"],
			["Weapon 1", "Weapon 1 Swap"],
			["Weapon 2", "Weapon 2 Swap"],
		]);
	});

	test("[R-07] F2: identity (tie); 22 shared nodes guide both-sets vs user set 1; 3 group units", async () => {
		const d = await diffPair("F2");
		expect(mapping(d)).toBe("identity");
		const n = units(d, "weapon-set-node");
		expect(n.map((u) => u.nodeId)).toEqual(F2_NODES);
		for (const u of n) expect(u).toMatchObject({ guide: 0, user: 1 });
		// assumed: the overlap pairing of contracts/R-07-skills.md pairs these groups as the probe's occurrence pairing did.
		const g = units(d, "weapon-set-group");
		expect(g.map((u) => u.key).sort()).toEqual([
			"ChargedStaffPlayer",
			"FallingThunderPlayer",
			"ShatteringPalmPlayer",
		]);
		for (const u of g)
			expect(u).toMatchObject({
				guide: { set1: true, set2: true },
				user: { set1: true, set2: false },
			});
	});

	test("[R-07] F3: identity, no weapon-set units", async () => {
		const d = await diffPair("F3");
		expect(mapping(d)).toBe("identity");
		expect(units(d, "weapon-set-node")).toEqual([]);
		expect(units(d, "weapon-set-group")).toEqual([]);
	});

	test("[R-07] a build against itself: identity and no weapon-set units", async () => {
		const a = await host.call<Loaded>("load", { xml: xmlOf("F1/user.txt") });
		const b = await host.call<Loaded>("load", { xml: xmlOf("F1/user.txt") });
		const d = await diffBuilds(host, a.buildId, b.buildId);
		expect(mapping(d)).toBe("identity");
		expect([
			...units(d, "weapon-set-node"),
			...units(d, "weapon-set-group"),
		]).toEqual([]);
	});
});
