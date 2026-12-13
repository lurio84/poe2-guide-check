import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { evaluateRealisticConfig } from "../../src/config/evaluate.ts";
import { PRESETS } from "../../src/config/presets.ts";
import type { ConfigSignals } from "../../src/config/signals.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-09a (spec/R-09.md): expected values come from the agy engine probe of 2026-12-02 (PoB2 601768b)
// unless marked assumed.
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

describe.skipIf(!["F1", "F2", "F3"].every((f) => existsSync(file(f, "user"))))(
	"config signals (R-09)",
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
		const skill = (s: Signals, name: string) =>
			s.skills.find((k) => k.name === name);

		test("[R-09] F2 guide: Falling Thunder combo/charges/rage/freeze signals", async () => {
			const s = await signals("F2", "guide");
			expect(s.mainSkill.name).toBe("Falling Thunder");
			expect(s.mainSkill.skillTypes).toEqual(
				expect.arrayContaining(["ComboStacking", "ConsumesCharges"]),
			);
			expect(s.flags.CanGainRage).toBe(true);
			expect(s.maxima.MaximumRage).toBe(30);
			expect(s.maxima.PowerChargesMax).toBe(6);
			expect(s.maxima.ComboStacksMax).toBe(10);
			expect(skill(s, "Falling Thunder")?.ailments.Freeze).toBeGreaterThan(0);
		}, 600_000);

		test("[R-09] F3 guide vs user: wither and rage maxima", async () => {
			const g = await signals("F3", "guide");
			expect(g.flags.CanWither).toBe(true);
			expect(g.maxima.MaximumRage).toBe(63);
			const u = await signals("F3", "user");
			expect(u.flags.CanWither).toBe(false);
			expect(u.maxima.MaximumRage).toBe(62);
			expect(u.mainSkill.name).toBe("Primal Strikes");
		}, 600_000);

		test("[R-09] F1 user: no rage source, Bow Shot bleeds, Frostbolt main", async () => {
			const s = await signals("F1", "user");
			expect(s.flags.CanGainRage).toBe(false);
			expect(s.mainSkill.name).toBe("Frostbolt");
			expect(skill(s, "Bow Shot")?.ailments.Bleed).toBeGreaterThan(0);
			expect(s.maxima.FrenzyChargesMax).toBe(3);
		}, 600_000);

		test("[R-09] non-circular: own config and customMods do not change signals; state restored", async () => {
			const clean = await signals("F2", "user");
			const base = (
				await host.call<{ output: Record<string, number> }>("calc", {
					keys: ["CombinedDPS"],
				})
			).output;
			const a = await host.call<{ token: number }>("mutate", {
				kind: "config",
				key: "usePowerCharges",
				value: false, // F2 user loads with it on (agy, 2026-12-02)
			});
			// assumed: PoB still reads the legacy input.customMods string (ConfigTab.lua:1201-1240, probe 2026-12-02).
			const b = await host.call<{ token: number }>("mutate", {
				kind: "config",
				key: "customMods",
				value: "+3 to Maximum Power Charges", // would raise PowerChargesMax 6 -> 9 if not cleared
			});
			const charges = (
				await host.call<{ output: Record<string, number> }>("calc", {
					keys: ["PowerChargesMax"],
				})
			).output;
			expect(charges.PowerChargesMax, "the customMods line must bite").toBe(9);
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
			).toBe(9);
			await host.call("restore", { token: b.token });
			await host.call("restore", { token: a.token });
			const back = (
				await host.call<{ output: Record<string, number> }>("calc", {
					keys: ["CombinedDPS"],
				})
			).output;
			expect(back.CombinedDPS).toBe(base.CombinedDPS);
		}, 600_000);

		test("[R-09] F1 user: Bow Shot weaponSet matches group and Bleed matches PoB main-skill output", async () => {
			await host.call("load", {
				xml: decodeShareCode(readFileSync(file("F1", "user"), "utf8")),
			});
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
					g.gems.some((gm) => gm.name === "Bow Shot"),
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
			const bow = s.skills.find(
				(k) => k.name === "Bow Shot" && k.group === groupIdx,
			);
			expect(bow).toBeDefined();
			expect(bow?.group).toBe(groupIdx);
			expect(bow?.weaponSet).toBe(expectedSet);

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
				expect(asMain.mainSkill.name).toBe("Bow Shot");
				const bowAsMain = asMain.skills.find(
					(k) => k.name === "Bow Shot" && k.group === groupIdx,
				);
				expect(bowAsMain).toBeDefined();
				expect(bow?.ailments.Bleed).toBe(bowAsMain?.ailments.Bleed);
			} finally {
				await host.call("restore", { token: tok.token });
			}
		}, 600_000);

		test("[R-09] configSignals leaves mainEnv CombinedDPS unchanged", async () => {
			await host.call("load", {
				xml: decodeShareCode(readFileSync(file("F1", "user"), "utf8")),
			});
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
		// "Hit" without "Damage", stopped counting as a hit skill, and the Daze row flipped to Gale Force
		// (guide) / Spear Stab (user) in CI. Every name is now listed, so no process can drop one.
		test("[R-09i] F3: aliased skill types are all listed and Daze uptime comes from Ball Lightning on both sides", async () => {
			const aliases: [string, string][] = [
				["Damage", "Hit"],
				["RequiresShield", "ShieldSkill"],
				["MeleeSingleTarget", "Strike"],
				["Triggers", "TriggersOtherSkill"],
				["Trapped", "TriggeredByTrap"],
			];
			for (const side of ["guide", "user"]) {
				const s = await signals("F3", side);
				const ball = s.skills.find((k) => k.name === "Ball Lightning");
				expect(ball?.skillTypes, side).toEqual(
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
				).toBe("Daze uptime 99 % from Ball Lightning");
			}
		}, 600_000);
	},
);
