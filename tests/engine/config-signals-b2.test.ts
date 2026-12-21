import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09b2a (spec/R-09.md): expected values from the agy engine probe of 2026-12-02 (PoB2 601768b).
// Moved off the 0.5 fixtures F1-F3 on 2026-12-21; values from the engine probe at the current pin.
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

// Witness helper (review 2026-12-13): the F4, F6 and F7 builds cannot Break Armour (F5 can) and no 1.0
// fixture can Blind or Daze, so a flag that stays false could hide a broken reader. Appends one explicit mod
// line to the item in the build's Amulet slot (fixture copy, in memory only; for the F6 guide the first
// Amulet slot is in its active item set 2).
function withAmuletLine(xml: string, line: string): string {
	const id =
		/<Slot\b[^>]*\bname="Amulet"[^>]*\bitemId="(\d+)"|<Slot\b[^>]*\bitemId="(\d+)"[^>]*\bname="Amulet"/.exec(
			xml,
		);
	const itemId = id?.[1] ?? id?.[2];
	const open = new RegExp(`<Item\\b[^>]*\\bid="${itemId}"[^>]*>`).exec(xml);
	if (!itemId || !open) throw new Error("no Amulet item");
	const at = xml.indexOf("<", open.index + open[0].length);
	return `${xml.slice(0, at).replace(/\s*$/, "")}\n${line}\n${xml.slice(at)}`;
}

// Replaces the text of the item saved in `slot` (fixture copy, in memory only).
function withSlotItem(xml: string, slot: string, text: string): string {
	const id = new RegExp(
		`<Slot\\b[^>]*\\bname="${slot}"[^>]*\\bitemId="(\\d+)"|<Slot\\b[^>]*\\bitemId="(\\d+)"[^>]*\\bname="${slot}"`,
	).exec(xml);
	const itemId = id?.[1] ?? id?.[2];
	const open = new RegExp(`<Item\\b[^>]*\\bid="${itemId}"[^>]*>`).exec(xml);
	if (!itemId || itemId === "0" || !open) throw new Error(`no ${slot} item`);
	const from = open.index + open[0].length;
	const to = xml.indexOf("<", from);
	return `${xml.slice(0, from)}\n${text}\n${xml.slice(to)}`;
}

// The F6 guide saves config set 2 (quest inputs only) as active; its Endgame set 5 holds its combat config
// (buffOnslaught, usePowerCharges, windDancerStacks 3).
const endgameConfig = (xml: string) =>
	xml.replace('<Config activeConfigSet="2">', '<Config activeConfigSet="5">');

describe.skipIf(!["F4", "F6", "F7"].every((f) => existsSync(file(f, "user"))))(
	"config signals b2 (R-09)",
	() => {
		let host: EngineHost;
		beforeAll(() => {
			host = new EngineHost();
		});
		afterAll(async () => {
			await host.shutdown();
		});
		const xmlOf = (f: string, side: string) =>
			decodeShareCode(readFileSync(file(f, side), "utf8"));
		async function signals(
			f: string,
			side: string,
			edit: (xml: string) => string = (xml) => xml,
		): Promise<Signals> {
			await host.call("load", { xml: edit(xmlOf(f, side)) });
			return (
				await host.call<{ signals: Signals }>("configSignals", { values })
			).signals;
		}

		test("[R-09] F6 guide: CI full life, charge supports, no armour break, no Onslaught from own config", async () => {
			const orig = xmlOf("F6", "guide");
			const xml = endgameConfig(orig);
			expect(xml).not.toBe(orig);
			// The guide's own Endgame config grants Onslaught: turning buffOnslaught off slows the main skill.
			await host.call("load", { xml });
			const own = (
				await host.call<{ output: Record<string, number> }>("calc", {
					keys: ["Speed"],
				})
			).output;
			const off = await host.call<{ token: number }>("mutate", {
				kind: "config",
				key: "buffOnslaught",
				value: false,
			});
			const noOnslaught = (
				await host.call<{ output: Record<string, number> }>("calc", {
					keys: ["Speed"],
				})
			).output;
			await host.call("restore", { token: off.token });
			expect(own.Speed).toBeGreaterThan(noOnslaught.Speed ?? Number.NaN);
			const s = (
				await host.call<{ signals: Signals }>("configSignals", { values })
			).signals;
			expect(s.passives.keystones).toContain("Chaos Inoculation");
			expect(s.flags.FullLife).toBe(true);
			expect(s.flags.CanArmourBreak).toBe(false);
			// non-circular: the guide's own config grants Onslaught; the neutral baseline must not.
			expect(s.flags.Onslaught).toBe(false);
			expect(s.maxima.WindDancerStacksLimit).toBe(3);
			expect(s.maxima.EnergyShield).toBeGreaterThan(0);
			const palm = s.skills.find((k) => k.name === "Shattering Palm");
			expect(palm?.supports).toEqual(
				expect.arrayContaining(["Ailith's Chimes", "Culmination II"]),
			);
			expect(names(s)).toEqual(expect.arrayContaining(["Shavronne's Satchel"]));
			// neutral crit (probed 17.28 under both the saved and the Endgame config set).
			expect(palm?.critChance).toBeCloseTo(17.28, 1);
			// No 1.0 fixture can Daze: one explicit line (ModParser.lua:910) must show up as a Daze chance.
			const dazed = await signals("F6", "guide", (x) =>
				withAmuletLine(endgameConfig(x), "10% chance to Daze on Hit"),
			);
			expect(
				Math.max(...dazed.skills.map((k) => k.chances.Daze)),
			).toBeGreaterThan(0);
		}, 600_000);

		test("[R-09] F4 guide with Hateforge (LevelReq 50) and Resonance, Pain Attunement, low life lines", async () => {
			// No 1.0 fixture has Hateforge, Resonance, Pain Attunement or low life (F3 had all four): the F4
			// guide's gloves become the F3 guide's Hateforge and its amulet gains the three lines (ModParser.lua:4523).
			const orig = xmlOf("F4", "guide");
			const xml = withAmuletLine(
				withSlotItem(
					orig,
					"Gloves",
					[
						"Rarity: UNIQUE",
						"Hateforge",
						"Moulded Mitts",
						"Armour: 450",
						"LevelReq: 50",
						"Implicits: 0",
						"321% increased Armour",
						"Gain 4 Rage on Hit",
						"Gain a random Charge on reaching Maximum Rage, no more than once every 3.14 seconds",
						"+8 to Maximum Rage",
						"25% increased Attack Speed",
					].join("\n"),
				),
				"Resonance\nPain Attunement\nYou count as on Low Life",
			);
			expect(xml).not.toBe(orig);
			await host.call("load", { xml });
			const s = (
				await host.call<{ signals: Signals }>("configSignals", { values })
			).signals;
			expect(s.passives.keystones).toEqual(
				expect.arrayContaining(["Resonance", "Pain Attunement"]),
			);
			expect(s.flags.LowLife).toBe(true);
			expect(s.flags.FullLife).toBe(false);
			expect(names(s)).toContain("Hateforge");
		}, 600_000);

		test("[R-09] F4 guide: Thrashing Vines supports and no blind, Fall of the Axe charm, no exposure", async () => {
			const s = await signals("F4", "guide");
			const vines = s.skills.find((k) => k.name === "Thrashing Vines");
			expect(vines?.supports).toEqual(
				expect.arrayContaining(["Brutality II", "Concentrated Area"]),
			);
			expect(vines?.chances.Blind).toBe(0);
			expect(s.flags.CanArmourBreak).toBe(false);
			expect(names(s)).toContain("The Fall of the Axe");
			expect(s.passives.keystones).toContain("Wildsurge Incantation");
			expect(s.flags.CanApplyColdExposure).toBe(false);
			expect(s.flags.FullLife).toBe(false);
		}, 600_000);

		test("[R-09] witness: an Armour Break line on the F6 guide's amulet sets CanArmourBreak true", async () => {
			const orig = xmlOf("F6", "guide");
			// ModParser.lua:3407 "break armour equal to (%d+)% of hit damage dealt" -> Condition:CanArmourBreak.
			const xml = withAmuletLine(
				orig,
				"Break Armour equal to 10% of Hit Damage dealt",
			);
			expect(xml).not.toBe(orig);
			await host.call("load", { xml });
			const s = (
				await host.call<{ signals: Signals }>("configSignals", { values })
			).signals;
			expect(s.flags.CanArmourBreak).toBe(true);
		}, 600_000);

		test("[R-09] witness: a Blind line on the F4 guide's amulet gives Thrashing Vines Blind 100 and enables conditionEnemyBlinded", async () => {
			const orig = xmlOf("F4", "guide");
			// ModParser.lua:867 "to blind enemies on hit" -> BlindChance.
			const xml = withAmuletLine(orig, "100% chance to Blind Enemies on Hit");
			expect(xml).not.toBe(orig);
			await host.call("load", { xml });
			const { signals } = await host.call<{ signals: ConfigSignals }>(
				"configSignals",
				{ values },
			);
			const vines = (signals as unknown as Signals).skills.find(
				(k) => k.name === "Thrashing Vines",
			);
			expect(vines?.chances.Blind).toBe(100);
			const res = evaluateRealisticConfig(signals, "pinnacle-boss", {
				input: {},
				customMods: [],
			});
			expect(res.values.conditionEnemyBlinded).toBe(true);
			expect(
				res.rows.find((r) => r.key === "conditionEnemyBlinded")?.source,
			).toMatch(/^Blind uptime 100 % from /);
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
			// F5 is left out: its third weapon set gives weaponSet 3 (R-33b).
			for (const [f, side] of [
				["F6", "user"],
				["F6", "guide"],
				["F7", "guide"],
			] as const) {
				await host.call("load", { xml: xmlOf(f, side) });
				const s = (
					await host.call<{ signals: SignalsWS }>("configSignals", { values })
				).signals;
				checkWeaponSets(s);
				if (f === "F6" && side === "user") {
					expect(
						s.uniques.filter((u) => u.slot.includes("Swap")).length,
					).toBeGreaterThan(0);
					expect(
						s.passives.notables.filter((n) => n.weaponSet !== 0).length,
					).toBeGreaterThan(0);
				}
			}
		}, 600_000);

		test("[R-09] F6 guide omits Ring 3 unique unless PoB applies it and includes item-granted keystones", async () => {
			type UniqueEntry = { name: string; slot: string; weaponSet: number };
			type SignalsWS = Omit<Signals, "passives" | "uniques"> & {
				passives: {
					keystones: string[];
					notables: { name: string; weaponSet: number }[];
				};
				uniques: UniqueEntry[];
			};
			await host.call("load", { xml: xmlOf("F6", "guide") });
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
