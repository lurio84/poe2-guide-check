import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";
import { newestSupportedTreeVersion } from "../../src/version.ts";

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

	// Review of a2d76f1: PoB2 868135a lists same-named bases in data.itemBasesByName (Two-Stone Ring has
	// three, FourRing13a/b/c, differing only by implicit; Shrine Sceptre's three grant Purity of Fire/Ice/
	// Lightning). A " (...)" suffix is stripped like Data.lua:1198; the choice is fixed with a
	// "Base Type Id:" line and named in assumed, never PoB's silent first candidate.
	test("[R-32] a rare base with a (suffix) or several PoB bases of one name is picked by the stated rule and named in assumed", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					slot(
						"Weapon1",
						"Shrine Sceptre (Purity of Ice)\n1. +10 to maximum Mana",
					),
					slot("Ring1", "Two-Stone Ring\n1. +20 to maximum Life"),
					slot(
						"Ring2",
						"Two-Stone Ring (Unknown Variant)\n1. +21 to maximum Life",
					),
				],
			}),
		});
		const sceptre =
			"Metadata/Items/Weapons/OneHandWeapons/Sceptres/FourSceptre6b";
		expect(r.xml).toContain(`Base Type Id: ${sceptre}`);
		// .build rares carry no implicits (written as "Implicits: 0"), so only the id shows the variant.
		expect(r.xml).not.toContain("Sceptres/FourSceptre6a");
		const notes = r.assumed.join("\n");
		expect(notes).toContain(
			`base 'Shrine Sceptre (Purity of Ice)' matches 4 PoB bases`,
		);
		expect(notes).toContain(
			`${sceptre} was used (its implicit names "Purity of Ice")`,
		);
		// No suffix, and a suffix no implicit carries: PoB's own order, first candidate (all three rings
		// are visible with no level requirement, so the metadata id decides: FourRing13a).
		expect(notes).toContain(
			"base 'Two-Stone Ring' matches 3 PoB bases (Metadata/Items/Rings/FourRing13a, Metadata/Items/Rings/FourRing13b, Metadata/Items/Rings/FourRing13c); Metadata/Items/Rings/FourRing13a was used (PoB's first",
		);
		expect(notes).toContain(
			"base 'Two-Stone Ring (Unknown Variant)' matches 3 PoB bases",
		);
		expect(
			r.xml.match(/Base Type Id: Metadata\/Items\/Rings\/FourRing13a/g),
		).toHaveLength(2);
		expect(r.xml).toMatch(/<Slot name="Ring 2" itemId="\d+"/);
	}, 60_000);

	test("[R-32] a magic item on a shared base name gets the same rule and is named in assumed", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					slot(
						"Ring1",
						"Two-Stone Ring of the Whelpling\n1. +20 to maximum Life",
					),
				],
			}),
		});
		expect(r.xml).toMatch(/Rarity: MAGIC/);
		expect(r.xml).toContain("Base Type Id: Metadata/Items/Rings/FourRing13a");
		expect(r.assumed.join("\n")).toContain(
			"base 'Two-Stone Ring' matches 3 PoB bases (Metadata/Items/Rings/FourRing13a, Metadata/Items/Rings/FourRing13b, Metadata/Items/Rings/FourRing13c); Metadata/Items/Rings/FourRing13a was used (PoB's first",
		);
	}, 60_000);

	test("[R-32] a rare on a Superior base stays rare (the quality prefix is not part of the base name)", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					slot(
						"Ring1",
						"Doom Loop\nSuperior Two-Stone Ring\n1. +20 to maximum Life",
					),
					slot("Ring2", "Superior Iron Ring\n1. +21 to maximum Life"),
				],
			}),
		});
		expect(r.xml).not.toMatch(/Rarity: MAGIC/);
		expect(r.xml).toMatch(/Rarity: RARE\s+Doom Loop\s+Two-Stone Ring/);
		expect(r.xml).toContain("Base Type Id: Metadata/Items/Rings/FourRing13a");
		expect(r.xml).toMatch(/Rarity: RARE\s+Planner Item\s+Iron Ring/);
		expect(r.xml).toMatch(/\+21 to maximum Life/);
	}, 60_000);

	test("[R-32] a magic item's (hint) picks among same-named bases like a rare's suffix", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					slot(
						"Weapon1",
						"Shrine Sceptre (Purity of Ice) of the Whelpling\n1. +10 to maximum Mana",
					),
				],
			}),
		});
		const sceptre =
			"Metadata/Items/Weapons/OneHandWeapons/Sceptres/FourSceptre6b";
		expect(r.xml).toMatch(/Rarity: MAGIC\s+Shrine Sceptre of the Whelpling/);
		expect(r.xml).toContain(`Base Type Id: ${sceptre}`);
		expect(r.xml).not.toContain("Sceptres/FourSceptre6a");
		const notes = r.assumed.join("\n");
		expect(notes).toContain("base 'Shrine Sceptre' matches 4 PoB bases");
		expect(notes).toContain(
			`${sceptre} was used (its implicit names "Purity of Ice")`,
		);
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

	test("[R-32] strips markup before a numbered prefix", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					slot(
						"Ring1",
						"<rgb(255, 255, 119)>{<b>{Doom Loop\nIron Ring}}\n<rgb(136, 136, 255)>{1. +20 to maximum Life}",
					),
				],
			}),
		});
		expect(r.xml).toMatch(/\+20 to maximum Life/);
		expect(r.xml).not.toMatch(/1\. \+20/);
	}, 60_000);

	test("[R-32] a hint must name a variant exactly; a multi-variant unique without one is assumed default", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					{
						inventory_id: "Ring1",
						slot_x: 0,
						slot_y: 0,
						unique_name: "Blackheart (Pre)",
					},
					{
						inventory_id: "Ring2",
						slot_x: 0,
						slot_y: 0,
						unique_name: "Blackflame",
					},
				],
			}),
		});
		expect(r.xml).toMatch(/Blackheart[^<]*Selected Variant: 2\b/);
		expect(
			r.assumed.some((a) => a.includes("Blackheart") && a.includes("'Pre'")),
		).toBe(true);
		expect(
			r.assumed.some(
				(a) => a.includes("Blackflame") && a.includes("default version"),
			),
		).toBe(true);
	}, 60_000);

	// PoB2 #2726 (v0.27.0) lists game versions ("Version:") instead of variants on many uniques;
	// Blackflame is one. A hint names a version the same way it names a variant.
	test("[R-32] a hint can name a unique's version (PoB2 #2726)", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				inventory_slots: [
					{
						inventory_id: "Ring1",
						slot_x: 0,
						slot_y: 0,
						unique_name: "Blackflame (Pre 0.5.0)",
					},
				],
			}),
		});
		expect(r.xml).toMatch(/Blackflame[^<]*Selected Version: 1\b/);
		expect(r.assumed.some((a) => a.includes("Blackflame"))).toBe(false);
	}, 60_000);

	test("[R-32] refuses a non-zero slot_y, naming the slot", async () => {
		await expect(
			host.call("fromBuildFile", {
				build: file({
					inventory_slots: [{ ...slot("Ring1", "Iron Ring"), slot_y: 1 }],
				}),
			}),
		).rejects.toThrow(/Ring1.*slot_y 1|slot_y 1.*Ring1/);
	});

	test("[R-32] refuses another class's start node, naming it", async () => {
		await expect(
			host.call("fromBuildFile", {
				build: file({ passives: [{ id: "six704" }] }),
			}),
		).rejects.toThrow(/44683 \(six704\)/);
	});

	test("[R-32] a node in both weapon sets becomes base and is named in assumed", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				passives: [
					{ id: "projectiles18", weapon_set: 1 },
					{ id: "projectiles18", weapon_set: 2 },
				],
			}),
		});
		expect(r.xml).not.toMatch(/<WeaponSet/);
		expect(r.assumed.some((a) => a.includes("projectiles18"))).toBe(true);
	}, 60_000);

	test("[R-32] skips a default attack and never makes it the main skill", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({
				skills: [
					{ id: "Metadata/Items/Gem/SkillGemPlayerDefaultCrossbow" },
					{ id: "Metadata/Items/Gems/SkillGemFrostbolt" },
				],
			}),
		});
		expect(r.xml).not.toMatch(/SkillGemPlayerDefaultCrossbow/);
		expect(r.xml).toMatch(
			/<SkillSet id="1">\s*<Skill [^>]*>\s*<Gem gemId="Metadata\/Items\/Gems\/SkillGemFrostbolt"/,
		);
		expect(r.assumed.some((a) => a.includes("default attack"))).toBe(true);
	}, 60_000);

	test("[R-32] refuses when granted and socketed copies of a skill cannot be told apart", async () => {
		await expect(
			host.call("fromBuildFile", {
				build: file({
					inventory_slots: [
						{
							inventory_id: "Weapon1",
							slot_x: 0,
							slot_y: 0,
							unique_name: "Atziri's Rule",
						},
					],
					skills: [
						{
							id: "Metadata/Items/Gems/SkillGemMirrorOfRefraction",
							support_skills: ["Metadata/Items/Gems/SupportGemColdMastery"],
						},
						{
							id: "Metadata/Items/Gems/SkillGemMirrorOfRefraction",
							support_skills: ["Metadata/Items/Gems/SupportGemVitality"],
						},
					],
				}),
			}),
		).rejects.toThrow(/Mirror of Refraction/);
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

	test("[R-32] refuses an unknown ascendancy or inventory slot, naming it", async () => {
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
	});
	// R-32e (maintainer ruling 2026-12-13): an unknown unique is skipped, not refused.
	test("[R-32e] an unknown unique name is skipped, named in assumed and listed in skippedSlots", async () => {
		const r = await host.call<Rebuilt & { skippedSlots?: string[] }>(
			"fromBuildFile",
			{
				build: file({
					inventory_slots: [
						{
							inventory_id: "Belt1",
							slot_x: 0,
							slot_y: 0,
							unique_name: "No Such Unique R32",
						},
						slot("Ring1", "Iron Ring\n+20 to maximum Life"),
					],
				}),
			},
		);
		expect(r.xml).not.toMatch(/<Slot name="Belt" itemId="[1-9]/);
		expect(r.xml).toMatch(/<Slot name="Ring 1" itemId="[1-9]\d*"/);
		expect(r.assumed.some((a) => a.includes("No Such Unique R32"))).toBe(true);
		expect(r.skippedSlots).toEqual(["Belt"]);
	});

	// R-32e rule 6 (maintainer ruling 2026-12-14): an unknown support gem is skipped, not refused
	// (Raxx's 1.0 Cheap file: SupportGemPersistenceThree is not in PoB2 v0.26.0's data).
	test("[R-32e] an unknown support gem id is skipped, named in assumed and listed in skippedSupports", async () => {
		const r = await host.call<
			Rebuilt & { skippedSupports?: { skill: string; gameId: string }[] }
		>("fromBuildFile", {
			build: file({
				skills: [
					{
						id: "Metadata/Items/Gems/SkillGemFrostbolt",
						support_skills: [
							"Metadata/Items/Gems/SupportGemNoSuchR32e",
							"Metadata/Items/Gems/SupportGemColdMastery",
						],
					},
				],
			}),
		});
		expect(r.xml).toMatch(/gemId="Metadata\/Items\/Gems\/SkillGemFrostbolt"/);
		expect(r.xml).toMatch(
			/gemId="Metadata\/Items\/Gems\/SupportGemColdMastery"/,
		);
		expect(r.xml).not.toMatch(/NoSuchR32e/);
		expect(
			r.assumed.some(
				(a) => a.includes("SupportGemNoSuchR32e") && a.includes("Frostbolt"),
			),
		).toBe(true);
		expect(r.skippedSupports).toEqual([
			{
				skill: "Frostbolt",
				gameId: "Metadata/Items/Gems/SupportGemNoSuchR32e",
			},
		]);
	}, 60_000);

	// R-32e rule 2: skippedSlots names every skipped item, any reason, in file order.
	test("[R-32e] an item with no text lands in skippedSlots after an unknown unique, in file order", async () => {
		const r = await host.call<Rebuilt & { skippedSlots?: string[] }>(
			"fromBuildFile",
			{
				build: file({
					inventory_slots: [
						{
							inventory_id: "Helm1",
							slot_x: 0,
							slot_y: 0,
							unique_name: "No Such Unique R32e",
						},
						slot("Ring1", "Iron Ring\n+20 to maximum Life"),
						slot("Belt1", ""),
					],
				}),
			},
		);
		expect(r.xml).toMatch(/<Slot name="Ring 1" itemId="[1-9]\d*"/);
		expect(r.assumed).toContain(
			"Helmet skipped: unique 'No Such Unique R32e' is not in Path of Building's data.",
		);
		expect(r.assumed).toContain("Belt skipped: no item text.");
		expect(r.skippedSlots).toEqual(["Helmet", "Belt"]);
		const clean = await host.call<Rebuilt & { skippedSlots?: string[] }>(
			"fromBuildFile",
			{
				build: file({
					inventory_slots: [slot("Ring1", "Iron Ring\n+20 to maximum Life")],
				}),
			},
		);
		expect(clean.skippedSlots).toEqual([]);
	});

	test("[R-32e] a call without treeVersion lands the newest supported version on the rebuilt Spec", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", { build: file({}) });
		const newest = newestSupportedTreeVersion();
		expect(newest).toBeDefined();
		expect(r.xml).toContain(`treeVersion="${newest}"`);
	});

	// R-32e rule 4: an explicit `treeVersion` is used for the rebuilt Spec; an unknown one is refused.
	test("[R-32e] an explicit treeVersion lands on the rebuilt Spec; an unknown one is refused, naming it", async () => {
		const r = await host.call<Rebuilt>("fromBuildFile", {
			build: file({}),
			treeVersion: "0_5",
		});
		expect(r.xml).toMatch(/<Spec [^>]*treeVersion="0_5"/);
		await expect(
			host.call("fromBuildFile", { build: file({}), treeVersion: "9_9" }),
		).rejects.toThrow(/unknown tree version '9_9'/);
	});
});
