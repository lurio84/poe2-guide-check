import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { type BuildDiff, diffBuilds } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-07 weapon sets through the engine. Expected values come from the engine probe on F4-F7
// (tree 1_0) and a synthetic mirrored pair derived from F4/user.txt.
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

const F6_NODES: { nodeId: number; guide: number; user: number }[] = [
	{ nodeId: 1420, guide: 1, user: 0 },
	{ nodeId: 7054, guide: 1, user: 0 },
	{ nodeId: 11252, guide: 0, user: 1 },
	{ nodeId: 11672, guide: 2, user: 0 },
	{ nodeId: 20916, guide: 1, user: 0 },
	{ nodeId: 25070, guide: 0, user: 1 },
	{ nodeId: 25971, guide: 0, user: 2 },
	{ nodeId: 27910, guide: 1, user: 0 },
	{ nodeId: 32545, guide: 1, user: 0 },
	{ nodeId: 34233, guide: 1, user: 0 },
	{ nodeId: 36931, guide: 1, user: 0 },
	{ nodeId: 37691, guide: 1, user: 0 },
	{ nodeId: 38676, guide: 1, user: 0 },
	{ nodeId: 39037, guide: 2, user: 0 },
	{ nodeId: 39911, guide: 0, user: 1 },
	{ nodeId: 46782, guide: 1, user: 0 },
	{ nodeId: 47177, guide: 2, user: 0 },
	{ nodeId: 48736, guide: 2, user: 0 },
	{ nodeId: 50635, guide: 0, user: 2 },
	{ nodeId: 53698, guide: 1, user: 0 },
	{ nodeId: 53938, guide: 1, user: 0 },
	{ nodeId: 56453, guide: 1, user: 0 },
];

/** Mirrors weapon sets 1 and 2 on a two-set build XML (slots + skill group bindings). */
function mirrorWeaponSets(xml: string): string {
	return xml
		.replace(/name="Weapon 1"/g, 'name="__W1__"')
		.replace(/name="Weapon 1 Swap"/g, 'name="Weapon 1"')
		.replace(/name="__W1__"/g, 'name="Weapon 1 Swap"')
		.replace(/name="Weapon 2"/g, 'name="__W2__"')
		.replace(/name="Weapon 2 Swap"/g, 'name="Weapon 2"')
		.replace(/name="__W2__"/g, 'name="Weapon 2 Swap"')
		.replace(
			/slotEnabled="(\w+)" slotEnabled2="(\w+)"/g,
			'slotEnabled="$2" slotEnabled2="$1"',
		);
}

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

	test("[R-07] facts: groups carry set1/set2; F4 user's Mana Drain is bound to set 2 only", async () => {
		const d = await diffPair("F4");
		const groups = d.user.skills.groups;
		for (const g of groups) {
			expect(typeof g.set1).toBe("boolean");
			expect(typeof g.set2).toBe("boolean");
		}
		const drain = groups.find((g) =>
			g.gems.some((x) => x.skillId === "ManaDrainPlayer"),
		);
		expect(drain).toMatchObject({ set1: false, set2: true });
	});

	test("[R-07] synthetic mirrored F4/user: sets are swapped; no node or group units", async () => {
		const userXml = xmlOf("F4/user.txt");
		const guideXml = mirrorWeaponSets(userXml);
		const g = await host.call<Loaded>("load", { xml: guideXml });
		const u = await host.call<Loaded>("load", { xml: userXml });
		const d = await diffBuilds(host, g.buildId, u.buildId);
		expect(mapping(d)).toBe("swapped");
		expect(units(d, "weapon-set-node")).toEqual([]);
		expect(units(d, "weapon-set-group")).toEqual([]);
	});

	test("[R-07] synthetic mirrored F4/user: weapon items compare across the swap and name the user's own slot", async () => {
		const userXml = xmlOf("F4/user.txt");
		let guideXml = mirrorWeaponSets(userXml);
		const w1Id =
			guideXml.match(/<Slot\b[^>]*name="Weapon 1"[^>]*itemId="(\d+)"/)?.[1] ??
			guideXml.match(/<Slot\b[^>]*itemId="(\d+)"[^>]*name="Weapon 1"/)?.[1];
		expect(w1Id).toBeTruthy();
		guideXml = guideXml.replace(
			new RegExp(`(<Item id="${w1Id}"[^>]*>[\\s\\S]*?)(<ModRange|</Item>)`),
			"$1+1 to Maximum Life\n$2",
		);
		const g = await host.call<Loaded>("load", { xml: guideXml });
		const u = await host.call<Loaded>("load", { xml: userXml });
		const d = await diffBuilds(host, g.buildId, u.buildId);
		expect(mapping(d)).toBe("swapped");
		const w = units(d, "item").filter((x) => x.slot?.startsWith("Weapon"));
		expect(w.map((x) => [x.slot, x.userSlot])).toEqual([
			["Weapon 1", "Weapon 1 Swap"],
		]);
	});

	test("[R-07] F6: identity; 22 shared weapon-set-node units", async () => {
		const d = await diffPair("F6");
		expect(mapping(d)).toBe("identity");
		const n = units(d, "weapon-set-node");
		expect(
			n.map((u) => ({ nodeId: u.nodeId, guide: u.guide, user: u.user })),
		).toEqual(F6_NODES);
	});

	test("[R-07] F5: identity; 2 weapon-set-group units", async () => {
		const d = await diffPair("F5");
		expect(mapping(d)).toBe("identity");
		const g = units(d, "weapon-set-group");
		expect(g.map((u) => u.key)).toEqual([
			"MeleeSwordSwordPlayer",
			"MeleeSwordSwordPlayer",
		]);
		expect(g.map((u) => ({ guide: u.guide, user: u.user }))).toEqual([
			{
				guide: { set1: true, set2: false, set3: false },
				user: { set1: false, set2: true, set3: false },
			},
			{
				guide: { set1: false, set2: true, set3: false },
				user: { set1: true, set2: false, set3: false },
			},
		]);
	});

	test("[R-07] F7: identity, no weapon-set units", async () => {
		const d = await diffPair("F7");
		expect(mapping(d)).toBe("identity");
		expect(units(d, "weapon-set-node")).toEqual([]);
		expect(units(d, "weapon-set-group")).toEqual([]);
	});

	test("[R-07] a build against itself: identity and no weapon-set units", async () => {
		const a = await host.call<Loaded>("load", { xml: xmlOf("F4/user.txt") });
		const b = await host.call<Loaded>("load", { xml: xmlOf("F4/user.txt") });
		const d = await diffBuilds(host, a.buildId, b.buildId);
		expect(mapping(d)).toBe("identity");
		expect([
			...units(d, "weapon-set-node"),
			...units(d, "weapon-set-group"),
		]).toEqual([]);
	});
});
