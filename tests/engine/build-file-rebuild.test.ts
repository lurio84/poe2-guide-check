import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";

// R-32a rules 2-3 (spec/R-32.md) on synthetic files: items, refusals, `assumed`.

type Rebuilt = { xml: string; assumed: string[] };
const file = (over: Record<string, unknown>) =>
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
const slot = (inventory_id: string, additional_text: string, slot_x = 0) => ({
	inventory_id,
	slot_x,
	slot_y: 0,
	additional_text,
});

describe("R-32a fromBuildFile on synthetic files", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-32] rebuilds game-format rares, PoB-markup rares and uniques by title into their slots", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					slot("Weapon1", "Ashen Staff\n1. +1 to Level of all Spell Skills"),
					slot(
						"Ring1",
						"<rgb(255, 255, 119)>{<b>{Doom Loop\nIron Ring}}\n\n<rgb(136, 136, 255)>{+20 to maximum Life}",
					),
					slot(
						"Belt1",
						"<rgb(175, 96, 37)>{<b>{Headhunter\nHeavy Belt}}\n\n<rgb(136, 136, 255)>{+40 to maximum Life}",
					),
				],
			}),
		});
		expect(r.xml).toMatch(/Ashen Staff/);
		expect(r.xml).toMatch(/\+1 to Level of all Spell Skills/);
		expect(r.xml).toMatch(/Doom Loop\s+Iron Ring/);
		expect(r.xml).not.toMatch(/rgb\(/);
		expect(r.xml).toMatch(/Rarity: UNIQUE\s+Headhunter/);
		expect(r.xml).toMatch(/<Slot name="Weapon 1" itemId="\d+"/);
		expect(r.xml).toMatch(/<Slot name="Ring 1" itemId="\d+"/);
		expect(r.xml).toMatch(/<Slot name="Belt" itemId="\d+"/);
		expect(r.assumed.some((a) => a.includes("Headhunter"))).toBe(true);
		expect(r.assumed.some((a) => a.includes("level 100"))).toBe(true);
	}, 60_000);

	test("[R-32] a unique_name picks the variant its (hint) names, else PoB's default", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					{
						inventory_id: "Ring1",
						slot_x: 0,
						slot_y: 0,
						unique_name: "Blackheart (Pre 0.1.1)",
					},
					{
						inventory_id: "Ring2",
						slot_x: 0,
						slot_y: 0,
						unique_name: "Blackflame (no such variant)",
					},
				],
			}),
		});
		expect(r.xml).toMatch(/Blackheart[^<]*Selected Variant: 1\b/);
		expect(r.xml).toMatch(/<Slot name="Ring 2" itemId="\d+"/);
		expect(r.assumed.some((a) => a.includes("no such variant"))).toBe(true);
	}, 60_000);

	test("[R-32] skips an unreadable item and names it in assumed", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [slot("Helm1", "Not A Base R32\nNor This")],
			}),
		});
		expect(r.xml).not.toMatch(/<Slot name="Helmet"/);
		expect(r.assumed.some((a) => a.includes("Helmet skipped"))).toBe(true);
	}, 60_000);

	test("[R-32] refuses an unknown ascendancy, inventory slot or unique name, naming it", async () => {
		await expect(
			host.call("fromBuildFile", {
				build: file({ ascendancy: "NoSuchAscR32" }),
			}),
		).rejects.toThrow(/NoSuchAscR32/);
		await expect(
			host.call("fromBuildFile", {
				build: file({
					inventory_slots: [slot("NoSuchSlotR32", "Iron Ring")],
				}),
			}),
		).rejects.toThrow(/NoSuchSlotR32/);
		await expect(
			host.call("fromBuildFile", {
				build: file({
					inventory_slots: [
						{
							inventory_id: "Belt1",
							slot_x: 0,
							slot_y: 0,
							unique_name: "No Such Unique R32",
						},
					],
				}),
			}),
		).rejects.toThrow(/No Such Unique R32/);
	});
});
