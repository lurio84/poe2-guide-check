import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PRESETS } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09b2a (spec/R-09.md): expected values from the agy engine probe of 2026-12-02 (PoB2 601768b).
type Skill = {
	name: string;
	supports: string[];
	chances: { Blind: number; Daze: number; Impale: number };
	critChance: number;
	speed: number;
};
type Signals = {
	passives: { keystones: string[]; notables: string[] };
	uniques: { name: string; slot: string }[];
	flags: Record<string, boolean>;
	maxima: Record<string, number>;
	skills: Skill[];
};
const file = (f: string, side: string) => `tests/fixtures/${f}/${side}.txt`;
const values = PRESETS["pinnacle-boss"];
const names = (s: Signals) => s.uniques.map((u) => u.name);

describe.skipIf(!["F1", "F2", "F3"].every((f) => existsSync(file(f, "user"))))(
	"config signals b2 (R-09)",
	() => {
		let host: EngineHost;
		beforeAll(() => {
			host = new EngineHost();
		});
		afterAll(async () => {
			await host.shutdown();
		});
		async function signals(f: string, side: string): Promise<Signals> {
			await host.call("load", {
				xml: decodeShareCode(readFileSync(file(f, side), "utf8")),
			});
			return (
				await host.call<{ signals: Signals }>("configSignals", { values })
			).signals;
		}

		test("[R-09] F2 guide: CI full life, charge supports, armour break, no Onslaught from own config", async () => {
			const s = await signals("F2", "guide");
			expect(s.passives.keystones).toContain("Chaos Inoculation");
			expect(s.flags.FullLife).toBe(true);
			// 868135a (1.0 data): Armour Break III lost armour_break_physical_damage_%_dealt_as_armour_break
			// (Data/Skills/sup_str.lua:259-285), so nothing on the F2 guide can Break Armour (was true).
			expect(s.flags.CanArmourBreak).toBe(false);
			// non-circular: the guide's own config grants Onslaught; the neutral baseline must not.
			expect(s.flags.Onslaught).toBe(false);
			expect(s.maxima.WindDancerStacksLimit).toBe(3);
			expect(s.maxima.EnergyShield).toBeGreaterThan(0);
			const palm = s.skills.find((k) => k.name === "Shattering Palm");
			expect(palm?.supports).toEqual(
				expect.arrayContaining(["Ailith's Chimes", "Charge Profusion II"]),
			);
			expect(Math.max(...s.skills.map((k) => k.chances.Daze))).toBeGreaterThan(
				0,
			);
			expect(names(s)).toEqual(expect.arrayContaining(["Mageblood"]));
			// neutral crit, not the 100 % the guide's own config gives (probe: 72.51 at 601768b; 74.52 at
			// 868135a, 1.0 data).
			const ft = s.skills.find((k) => k.name === "Falling Thunder");
			expect(ft?.critChance).toBeCloseTo(74.52, 1);
		}, 600_000);

		test("[R-09] F3 guide: Resonance, low life, Hateforge", async () => {
			const s = await signals("F3", "guide");
			expect(s.passives.keystones).toEqual(
				expect.arrayContaining(["Resonance", "Pain Attunement"]),
			);
			expect(s.flags.LowLife).toBe(true);
			expect(s.flags.FullLife).toBe(false);
			expect(names(s)).toContain("Hateforge");
		}, 600_000);

		test("[R-09] F1 user: Bow Shot supports and blind, Fall of the Axe charm, no exposure", async () => {
			const s = await signals("F1", "user");
			const bow = s.skills.find((k) => k.name === "Bow Shot");
			// 868135a (1.0 data): Armour Break I is now "Armour Break" and Blind II "Blinding Potency"
			// (same skillIds). Blinding Potency only raises Blind effect (no global_chance_to_blind_on_hit_%)
			// and Armour Break no longer breaks armour, so Blind 100 -> 0 and CanArmourBreak true -> false.
			expect(bow?.supports).toEqual(
				expect.arrayContaining(["Armour Break", "Blinding Potency"]),
			);
			expect(bow?.chances.Blind).toBe(0);
			expect(s.flags.CanArmourBreak).toBe(false);
			expect(names(s)).toContain("The Fall of the Axe");
			expect(s.passives.keystones).toContain("Mind Over Matter");
			expect(s.flags.CanApplyColdExposure).toBe(false);
			expect(s.flags.FullLife).toBe(false);
		}, 600_000);

		test("[R-09] notables and uniques carry weaponSet in {0,1,2} and no swap-slot unique has weaponSet 0", async () => {
			type NotableEntry = { name: string; weaponSet: number };
			type UniqueEntry = { name: string; slot: string; weaponSet: number };
			type SignalsWS = Omit<Signals, "passives" | "uniques"> & {
				passives: { keystones: string[]; notables: NotableEntry[] };
				uniques: UniqueEntry[];
			};
			const checkWeaponSets = (s: SignalsWS) => {
				expect(s.passives.notables.length).toBeGreaterThan(0);
				for (const n of s.passives.notables) {
					expect([0, 1, 2]).toContain(n.weaponSet);
				}
				expect(s.uniques.length).toBeGreaterThan(0);
				for (const u of s.uniques) {
					expect([0, 1, 2]).toContain(u.weaponSet);
				}
				for (const u of s.uniques.filter((x) => x.slot.includes("Swap"))) {
					expect(u.weaponSet).not.toBe(0);
					expect(u.weaponSet).toBe(2);
				}
			};
			for (const [f, side] of [
				["F1", "user"],
				["F2", "guide"],
				["F3", "guide"],
			] as const) {
				await host.call("load", {
					xml: decodeShareCode(readFileSync(file(f, side), "utf8")),
				});
				const s = (
					await host.call<{ signals: SignalsWS }>("configSignals", { values })
				).signals;
				checkWeaponSets(s);
				if (f === "F1" && side === "user") {
					expect(
						s.uniques.filter((u) => u.slot.includes("Swap")).length,
					).toBeGreaterThan(0);
					expect(
						s.passives.notables.filter((n) => n.weaponSet !== 0).length,
					).toBeGreaterThan(0);
				}
			}
		}, 600_000);

		test("[R-09] F2 guide omits Ring 3 unique unless PoB applies it and includes item-granted keystones", async () => {
			type UniqueEntry = { name: string; slot: string; weaponSet: number };
			type SignalsWS = Omit<Signals, "passives" | "uniques"> & {
				passives: {
					keystones: string[];
					notables: { name: string; weaponSet: number }[];
				};
				uniques: UniqueEntry[];
			};
			await host.call("load", {
				xml: decodeShareCode(readFileSync(file("F2", "guide"), "utf8")),
			});
			const facts = await host.call<{
				tree: { nodes: Array<{ name: string }> };
				items: {
					slots: Array<{ slot: string; item: { name: string } | null }>;
				};
			}>("facts");
			// CalcSetup.lua:1217: Ring 3 is only applied when AdditionalRingSlot ("The Unseen Hand") is active.
			const hasExtraRingSlot = facts.tree.nodes.some(
				(n) => n.name === "The Unseen Hand",
			);
			const baseSignals = (
				await host.call<{ signals: SignalsWS }>("configSignals", { values })
			).signals;
			if (!hasExtraRingSlot) {
				expect(
					baseSignals.uniques.find((u) => u.slot === "Ring 3"),
				).toBeUndefined();
			}

			// Equip a unique in Ring 3 and Crown of Thorns in Helmet to prove Ring 3 is dropped
			// when PoB does not apply it and item-granted keystones (Pain Attunement) are included.
			const ringTok = await host.call<{ token: number }>("mutate", {
				kind: "itemEquip",
				slot: "Ring 3",
				text: [
					"Rarity: UNIQUE",
					"Dream Fragments",
					"Sapphire Ring",
					"+20% to Cold Resistance",
					"Cannot be Chilled",
				].join("\n"),
			});
			const helmTok = await host.call<{ token: number }>("mutate", {
				kind: "itemEquip",
				slot: "Helmet",
				text: [
					"Rarity: UNIQUE",
					"Crown of Thorns",
					"Twig Circlet",
					"+120 to maximum Energy Shield",
					"Lose 5 Life when you use a Skill",
					"4 to 8 Physical Thorns damage",
					"Pain Attunement",
				].join("\n"),
			});
			try {
				const mutatedFacts = await host.call<{
					items: {
						slots: Array<{ slot: string; item: { name: string } | null }>;
					};
				}>("facts");
				expect(
					mutatedFacts.items.slots.find((s) => s.slot === "Ring 3")?.item?.name,
				).toBe("Dream Fragments");
				const mutatedSignals = (
					await host.call<{ signals: SignalsWS }>("configSignals", { values })
				).signals;
				if (!hasExtraRingSlot) {
					expect(
						mutatedSignals.uniques.find((u) => u.slot === "Ring 3"),
					).toBeUndefined();
				}
				expect(mutatedSignals.passives.keystones).toContain("Pain Attunement");
				expect(
					mutatedSignals.passives.keystones.filter(
						(k) => k === "Pain Attunement",
					),
				).toHaveLength(1);
			} finally {
				await host.call("restore", { token: helmTok.token });
				await host.call("restore", { token: ringTok.token });
			}
		}, 600_000);
	},
);
