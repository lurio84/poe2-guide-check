import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09a (spec/R-09.md): expected values come from the agy engine probe of 2026-12-02 (PoB2 601768b)
// unless marked assumed. Moved off the 0.5 fixtures F1-F3 on 2026-12-21; values from the engine probe at the
// current pin. No 1.0 fixture can Wither, Bleed or Daze, so those cases append one explicit mod line to the
// build's Amulet in memory (withAmuletLine); the fixtures stay untouched.
type Skill = {
	name: string;
	skillTypes: string[];
	ailments: Record<string, number>;
};
type Signals = {
	mainSkill: { name: string; skillTypes: string[] };
	flags: Record<string, boolean>;
	maxima: Record<string, number>;
	skills: Skill[];
};
const file = (f: string, side: string) => `tests/fixtures/${f}/${side}.txt`;
const values = PRESETS["pinnacle-boss"];
const xmlOf = (f: string, side: string) =>
	decodeShareCode(readFileSync(file(f, side), "utf8"));

function withAmuletLine(xml: string, line: string): string {
	const id =
		/<Slot\b[^>]*\bname="Amulet"[^>]*\bitemId="(\d+)"|<Slot\b[^>]*\bitemId="(\d+)"[^>]*\bname="Amulet"/.exec(
			xml,
		);
	const itemId = id?.[1] ?? id?.[2];
	const open = new RegExp(`<Item\\b[^>]*\\bid="${itemId}"[^>]*>`).exec(xml);
	if (!itemId || !open) throw new Error("no Amulet item");
	const at = xml.indexOf("<", open.index + open[0].length);
	const out = `${xml.slice(0, at).replace(/\s*$/, "")}\n${line}\n${xml.slice(at)}`;
	if (out === xml) throw new Error("amulet line not added");
	return out;
}

describe.skipIf(
	!["F4", "F5", "F6", "F7"].every((f) => existsSync(file(f, "user"))),
)("config signals (R-09)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	async function signals(
		f: string,
		side: string,
		edit: (xml: string) => string = (xml) => xml,
	): Promise<Signals> {
		await host.call("load", { xml: edit(xmlOf(f, side)) });
		return (await host.call<{ signals: Signals }>("configSignals", { values }))
			.signals;
	}
	const skill = (s: Signals, name: string) =>
		s.skills.find((k) => k.name === name);

	test("[R-09] F6 guide: Rend charges, Shattering Palm combo, rage/freeze signals", async () => {
		const s = await signals("F6", "guide");
		expect(s.mainSkill.name).toBe("Rend");
		expect(s.mainSkill.skillTypes).toEqual(
			expect.arrayContaining(["ConsumesCharges", "Strike"]),
		);
		// No 1.0 fixture's main skill is ComboStacking; the F6 guide's Shattering Palm is.
		expect(skill(s, "Shattering Palm")?.skillTypes).toEqual(
			expect.arrayContaining(["ComboStacking", "GeneratesCharges"]),
		);
		expect(s.flags.CanGainRage).toBe(true);
		expect(s.maxima.MaximumRage).toBe(34);
		expect(s.maxima.PowerChargesMax).toBe(3);
		expect(s.maxima.ComboStacksMax).toBe(10);
		expect(skill(s, "Rend")?.ailments.Freeze).toBeGreaterThan(0);
		// No 1.0 fixture saves a ComboStacking main skill: select the F6 guide's Shattering Palm group.
		const facts = await host.call<{
			skills: { groups: Array<{ gems: Array<{ name: string }> }> };
		}>("facts");
		const palmGroup =
			facts.skills.groups.findIndex((g) =>
				g.gems.some((gm) => gm.name === "Shattering Palm"),
			) + 1;
		expect(palmGroup).toBeGreaterThan(0);
		const tok = await host.call<{ token: number }>("mutate", {
			kind: "mainSocketGroup",
			group: palmGroup,
		});
		try {
			const asMain = (
				await host.call<{ signals: Signals }>("configSignals", { values })
			).signals;
			expect(asMain.mainSkill.name).toBe("Shattering Palm");
			expect(asMain.mainSkill.skillTypes).toEqual(
				expect.arrayContaining(["ComboStacking", "GeneratesCharges"]),
			);
		} finally {
			await host.call("restore", { token: tok.token });
		}
	}, 600_000);

	test("[R-09] F6 guide (Wither line) vs user: wither and rage maxima", async () => {
		expect((await signals("F6", "guide")).flags.CanWither).toBe(false);
		// ModParser.lua:4582 "(%d+)% chance to inflict withered for (%d+) seconds on hit" -> Condition:CanWither.
		const g = await signals("F6", "guide", (xml) =>
			withAmuletLine(
				xml,
				"25% chance to inflict Withered for 2 seconds on Hit",
			),
		);
		expect(g.flags.CanWither).toBe(true);
		expect(g.maxima.MaximumRage).toBe(34);
		const u = await signals("F6", "user");
		expect(u.flags.CanWither).toBe(false);
		expect(u.maxima.MaximumRage).toBe(33);
		expect(u.mainSkill.name).toBe("Hollow Focus");
	}, 600_000);

	test("[R-09] F4 user (Bleed line): no rage source, Eternal Screams bleeds, Thrashing Vines main", async () => {
		// ModParser.lua:898 "to inflict bleeding on hit" -> BleedChance.
		const s = await signals("F4", "user", (xml) =>
			withAmuletLine(xml, "25% chance to inflict Bleeding on Hit"),
		);
		expect(s.flags.CanGainRage).toBe(false);
		expect(s.mainSkill.name).toBe("Thrashing Vines");
		expect(skill(s, "Eternal Screams")?.ailments.Bleed).toBeGreaterThan(0);
		expect(s.maxima.FrenzyChargesMax).toBe(3);
	}, 600_000);

	test("[R-09] non-circular: own config and customMods do not change signals; state restored", async () => {
		const clean = await signals("F5", "user");
		const base = (
			await host.call<{ output: Record<string, number> }>("calc", {
				keys: ["CombinedDPS"],
			})
		).output;
		const a = await host.call<{ token: number }>("mutate", {
			kind: "config",
			// F5 user loads with it on; turning it off drops CombinedDPS 315643 -> 49926 (probe 2026-12-21).
			// usePowerCharges moved no DPS on the F5, F6 and F7 builds probed.
			key: "useFrenzyCharges",
			value: false,
		});
		// assumed: PoB still reads the legacy input.customMods string (ConfigTab.lua:1201-1240, probe 2026-12-02).
		const b = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "customMods",
			value: "+3 to Maximum Power Charges", // would raise PowerChargesMax 3 -> 6 if not cleared
		});
		const charges = (
			await host.call<{ output: Record<string, number> }>("calc", {
				keys: ["PowerChargesMax"],
			})
		).output;
		expect(charges.PowerChargesMax, "the customMods line must bite").toBe(6);
		const poisoned = (
			await host.call<{ output: Record<string, number> }>("calc", {
				keys: ["CombinedDPS"],
			})
		).output;
		expect(
			poisoned.CombinedDPS,
			"the poisoning must move DPS or the check proves nothing",
		).not.toBeCloseTo(base.CombinedDPS ?? 0, 0);
		const after = (
			await host.call<{ signals: Signals }>("configSignals", { values })
		).signals;
		expect(after).toEqual(clean);
		const still = (
			await host.call<{ output: Record<string, number> }>("calc", {
				keys: ["CombinedDPS"],
			})
		).output;
		expect(still.CombinedDPS).toBe(poisoned.CombinedDPS);
		const kept = (
			await host.call<{ output: Record<string, number> }>("calc", {
				keys: ["PowerChargesMax"],
			})
		).output;
		expect(
			kept.PowerChargesMax,
			"configSignals restored the poisoned state",
		).toBe(6);
		await host.call("restore", { token: b.token });
		await host.call("restore", { token: a.token });
		const back = (
			await host.call<{ output: Record<string, number> }>("calc", {
				keys: ["CombinedDPS"],
			})
		).output;
		expect(back.CombinedDPS).toBe(base.CombinedDPS);
	}, 600_000);

	test("[R-09] F5 user: Sword Slash weaponSet matches group and Ignite matches PoB main-skill output", async () => {
		await host.call("load", { xml: xmlOf("F5", "user") });
		type SkillWithGroup = Skill & { group: number; weaponSet: number };
		type SignalsWithGroup = Omit<Signals, "skills"> & {
			skills: SkillWithGroup[];
		};
		const facts = await host.call<{
			skills: {
				groups: Array<{
					set1?: boolean;
					set2?: boolean;
					gems: Array<{ name: string }>;
				}>;
			};
		}>("facts");
		const groupIdx =
			facts.skills.groups.findIndex((g) =>
				g.gems.some((gm) => gm.name === "Sword Slash"),
			) + 1;
		expect(groupIdx).toBeGreaterThan(0);
		const group = facts.skills.groups[groupIdx - 1];
		expect(group).toBeDefined();
		const expectedSet = group?.set2 && !group?.set1 ? 2 : 1;

		const s = (
			await host.call<{ signals: SignalsWithGroup }>("configSignals", {
				values,
			})
		).signals;
		const slash = s.skills.find(
			(k) => k.name === "Sword Slash" && k.group === groupIdx,
		);
		expect(slash).toBeDefined();
		expect(slash?.group).toBe(groupIdx);
		expect(slash?.weaponSet).toBe(expectedSet);

		const tok = await host.call<{ token: number }>("mutate", {
			kind: "mainSocketGroup",
			group: groupIdx,
		});
		try {
			const asMain = (
				await host.call<{ signals: SignalsWithGroup }>("configSignals", {
					values,
				})
			).signals;
			expect(asMain.mainSkill.name).toBe("Sword Slash");
			const slashAsMain = asMain.skills.find(
				(k) => k.name === "Sword Slash" && k.group === groupIdx,
			);
			expect(slashAsMain).toBeDefined();
			// The first Sword Slash group is in weapon set 2 only, the saved main Eviscerate in set 1, and it
			// Ignites (0.61 % probed), so the match is neither 0 === 0 nor computed in the main skill's set.
			expect(slash?.weaponSet).toBe(2);
			expect(slash?.ailments.Ignite).toBeGreaterThan(0);
			expect(slash?.ailments.Ignite).toBe(slashAsMain?.ailments.Ignite);
		} finally {
			await host.call("restore", { token: tok.token });
		}
	}, 600_000);

	test("[R-09] configSignals leaves mainEnv CombinedDPS unchanged", async () => {
		await host.call("load", { xml: xmlOf("F4", "user") });
		const before = (
			await host.call<{ output: Record<string, number> }>("calc", {
				keys: ["CombinedDPS"],
			})
		).output;
		expect(before.CombinedDPS).toBeGreaterThan(0);
		await host.call("configSignals", { values });
		const after = (
			await host.call<{ output: Record<string, number> }>("calc", {
				keys: ["CombinedDPS"],
			})
		).output;
		expect(after.CombinedDPS).toBe(before.CombinedDPS);
	}, 600_000);
	// PoB2 868135a gives five SkillType ids a second name (Data/Global.lua:632-636). One name per id
	// let pairs() order (per process) pick it: F3's Ball Lightning, a spell, sometimes came out as
	// "Hit" without "Damage", stopped counting as a hit skill, and the Daze row flipped in CI. Every
	// name is now listed, so no process can drop one. Moved to F7 (2026-12-21): no 1.0 fixture can
	// Daze, so both sides get "10% chance to Daze on Hit" (ModParser.lua:910) and the best hitting
	// skill wins on hit rate; the winners are spells (Spark, Shard of Winter).
	test("[R-09i] F7 (Daze line): aliased skill types are all listed and Daze uptime comes from a spell on each side", async () => {
		const aliases: [string, string][] = [
			["Damage", "Hit"],
			["RequiresShield", "ShieldSkill"],
			["MeleeSingleTarget", "Strike"],
			["Triggers", "TriggersOtherSkill"],
			["Trapped", "TriggeredByTrap"],
		];
		const winner: Record<string, string> = {
			guide: "Spark",
			user: "Shard of Winter",
		};
		for (const side of ["guide", "user"]) {
			const s = await signals("F7", side, (xml) =>
				withAmuletLine(xml, "10% chance to Daze on Hit"),
			);
			const spell = s.skills.find((k) => k.name === winner[side]);
			expect(spell?.skillTypes, side).toEqual(
				expect.arrayContaining(["Damage", "Hit", "Spell"]),
			);
			for (const k of s.skills) {
				for (const [a, b] of aliases) {
					expect(
						k.skillTypes.includes(a),
						`${side} ${k.name}: ${a} vs ${b}`,
					).toBe(k.skillTypes.includes(b));
				}
			}
			const res = evaluateRealisticConfig(
				s as unknown as ConfigSignals,
				"pinnacle-boss",
				{ input: {}, customMods: [] },
			);
			expect(
				res.rows.find((r) => r.key === "conditionEnemyDazed")?.source,
				side,
			).toBe(`Daze uptime 99 % from ${winner[side]}`);
		}
	}, 600_000);
});
