import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";

// R-32f rules 2-4 (spec/R-32.md) beyond the maintainer's round trip.
// Rule 4 baseline: sha256 of fromBuildFile's XML for F4's exported guide, taken at da0cbf1
// (before R-32f touched lua/build-file.lua), re-taken at PoB2 fe64d19 where only PoB's unique templates
// moved the XML (#2726 Variant -> Version lines, #2854 mod tags). A two-set file must rebuild byte-identically.
// PoB's exporter writes inventory_slots in `pairs` order (varies per run), so the test sorts them first.
const F4_XML_SHA256 =
	"be7c20ae9623aaa140efb85ee1fd3a8b3358a788b8850d5586a0f2cf1c55260b";

type Loaded = { buildId: number };
type Rebuilt = { xml: string; assumed: string[] };
type RawPassive = { id: string; weapon_set?: number };
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

describe("R-32f third weapon set: rules 2-4", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	const exportOf = async (pair: string) => {
		const orig = await host.call<Loaded>("load", {
			xml: xmlOf(`${pair}/guide.txt`),
		});
		const out = await host.call<{ json: string }>("exportBuildFile", {
			buildId: orig.buildId,
		});
		return out.json;
	};

	test("[R-32f] rule 4: F4's two-set export rebuilds to the same XML as before R-32f", async () => {
		const json = await exportOf("F4");
		const raw = JSON.parse(json) as {
			passives: RawPassive[];
			inventory_slots: { inventory_id: string; slot_x: number }[];
		};
		expect(raw.passives.some((p) => p.weapon_set === 3)).toBe(false);
		const key = (s: { inventory_id: string; slot_x: number }) =>
			`${s.inventory_id}:${s.slot_x}`;
		raw.inventory_slots.sort((a, b) => (key(a) < key(b) ? -1 : 1));
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: parseBuildFile(JSON.stringify(raw)),
		});
		const sha = createHash("sha256").update(r.xml).digest("hex");
		expect(sha).toBe(F4_XML_SHA256);
	}, 180_000);

	test("[R-32f] rule 2: a node in sets 1 and 3 is a base node, named in assumed", async () => {
		const raw = JSON.parse(await exportOf("F5")) as { passives: RawPassive[] };
		const inSet1 = raw.passives.find((p) => p.weapon_set === 1);
		if (!inSet1) throw new Error("F5's export has no set-1 passive");
		raw.passives.push({ id: inSet1.id, weapon_set: 3 });
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: parseBuildFile(JSON.stringify(raw)),
		});
		expect(r.xml).toMatch(/<WeaponSet3 nodes="[^"]+"/);
		const named = r.assumed.find((a) => a.includes(inSet1.id));
		expect(named).toMatch(/two or more weapon sets/);
	}, 180_000);

	test("[R-32f] rule 4: F5's set-3 weapon (Weapon3) loads into PoB's Weapon 1 Set 3 with no Items change", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: parseBuildFile(await exportOf("F5")),
		});
		expect(r.xml).toMatch(/<Slot name="Weapon 1 Set 3" itemId="\d+"/);
		await host.call<Loaded>("load", { xml: r.xml });
		const facts = await host.call<{
			items: { slots: { slot: string; item: unknown }[] };
		}>("facts", {});
		const set3 = facts.items.slots.find((x) => x.slot === "Weapon 1 Set 3");
		expect(set3?.item).toBeTruthy();
	}, 180_000);

	const synthetic = (over: Record<string, unknown>) =>
		parseBuildFile(
			JSON.stringify({
				name: "t",
				ascendancy: "Mercenary3",
				passives: [],
				skills: [],
				inventory_slots: [],
				...over,
			}),
		);

	test("[R-32f] rule 3: set-3 passives without Manifold Master are refused, naming the third weapon set", async () => {
		await expect(
			host.call("fromBuildFile", {
				build: synthetic({
					passives: [{ id: "projectiles18", weapon_set: 3 }],
				}),
			}),
		).rejects.toThrow(/third weapon set/);
	}, 60_000);

	test("[R-32f] rule 3: a set-3 weapon without Manifold Master is refused, naming the third weapon set", async () => {
		await expect(
			host.call("fromBuildFile", {
				build: synthetic({
					inventory_slots: [
						{
							inventory_id: "Weapon3",
							slot_x: 0,
							slot_y: 0,
							additional_text:
								"Ashen Staff\n1. +1 to Level of all Spell Skills",
						},
					],
				}),
			}),
		).rejects.toThrow(/third weapon set.*Weapon3/);
	}, 60_000);
});
