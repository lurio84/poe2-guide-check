import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-36 (spec/R-36.md): the temporary off-hand "Any" fallback for PoB2 868135a's default-attack lookup.
// Each case below has no Default Attack group without lua/vendor/default-attack.lua (checked 2026-12-13
// with the install line disabled: F1 and F2 lose theirs, F3 with a buckler loses both spear groups).
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

type Group = {
	source: string | null;
	gems: { skillId: string; support: boolean }[];
};
type Facts = { skills: { groups: Group[] } };

const defaultAttacks = (f: Facts) =>
	f.skills.groups
		.filter((g) => g.source === "Default Attack")
		.map((g) => g.gems[0]?.skillId);

describe("R-36 default-attack fallback", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
		await shutdownReportHost();
	});

	test("[R-36] F1 user (bow): Bow Shot merges with the bow's Default Attack and keeps the player's supports", async () => {
		await host.call("load", { xml: xmlOf("F1/user.txt") });
		const f = await host.call<Facts>("facts", {});
		expect(defaultAttacks(f)).toEqual(["MeleeBowPlayer"]);
		const bow = f.skills.groups.find((g) => g.source === "Default Attack");
		expect(bow?.gems.filter((g) => g.support)).toHaveLength(5);
		// No user-made Bow Shot group is left over.
		expect(
			f.skills.groups.filter(
				(g) => g.source === null && g.gems[0]?.skillId === "MeleeBowPlayer",
			),
		).toEqual([]);
	});

	test("[R-36] F1 report: no spurious Bow Shot skill-group unit or ranked entry", async () => {
		const r = (await fixtureReport("F1", "pinnacle-boss")) as unknown as {
			units: { kind: string; op?: string; name?: string }[];
			rows: { key: string }[];
		};
		expect(
			r.units.filter((u) => u.kind === "skill-group" && u.name === "Bow Shot"),
		).toEqual([]);
		// The guide's bow group is a row again (group 11 at 601768b).
		expect(r.rows.some((x) => x.key === "group:11")).toBe(true);
		const version: VersionCheck = {
			tree: { guide: "0_5", user: "0_5", same: true },
			target: { guide: "0_5", user: "0_5", same: true },
			ok: true,
			warnings: [],
		};
		const ranked = (
			buildFullReport(r as never, version) as unknown as {
				rankedDifferences: { name: string; category: string }[];
			}
		).rankedDifferences;
		expect(ranked.length).toBeGreaterThan(0);
		expect(
			ranked.filter(
				(x) => x.category === "skill-group" && /Bow Shot/.test(x.name),
			),
		).toEqual([]);
	}, 600_000);

	test("[R-36] F2 guide and user (quarterstaff): each gets its Quarterstaff Default Attack", async () => {
		for (const side of ["guide", "user"]) {
			await host.call("load", { xml: xmlOf(`F2/${side}.txt`) });
			const f = await host.call<Facts>("facts", {});
			expect(defaultAttacks(f), side).toEqual(["MeleeQuarterstaffPlayer"]);
		}
	});

	test("[R-36] F3 user's spear with a buckler off hand gets the off-hand spear attack and Spear Throw", async () => {
		const { buildId } = await host.call<{ buildId: number }>("load", {
			xml: xmlOf("F3/user.txt"),
		});
		// Spear with an unarmed-class off hand already works at 868135a (its own "Unarmed" key).
		expect(defaultAttacks(await host.call<Facts>("facts", {}))).toEqual([
			"SpearThrowPlayer",
			"MeleeSpearPlayer",
		]);
		await host.call("mutate", {
			buildId,
			kind: "itemEquip",
			slot: "Weapon 2",
			text: "Rarity: NORMAL\nLeather Buckler",
		});
		expect(defaultAttacks(await host.call<Facts>("facts", {}))).toEqual([
			"MeleeSpearOffHandPlayer",
			"SpearThrowPlayer",
		]);
	});
	// PoB2 868135a classes every non-buckler shield as "Unarmed" (CalcSetup.lua getCharacterMeleeSkillClass),
	// so these combos got the empty-off-hand attack; #2761's spec case is Hardwood Spear + Splintered Tower Shield.
	const shieldCases: [string, string, string[]][] = [
		[
			"Hardwood Spear",
			"Splintered Tower Shield",
			["MeleeSpearOffHandPlayer", "SpearThrowPlayer"],
		],
		[
			"Hardwood Spear",
			"Leather Buckler",
			["MeleeSpearOffHandPlayer", "SpearThrowPlayer"],
		],
		["Hardwood Spear", "", ["MeleeSpearPlayer", "SpearThrowPlayer"]],
		["Shortsword", "Soaring Targe", ["MeleeSwordShieldPlayer"]],
		["Shortsword", "Blazon Crest Shield", ["MeleeSwordShieldPlayer"]],
		["Shortsword", "Splintered Tower Shield", ["MeleeSwordShieldPlayer"]],
		["Shortsword", "Leather Buckler", ["MeleeSwordShieldPlayer"]],
		["Shortsword", "", ["Melee1HSwordPlayer"]],
	];
	for (const [set, suffix] of [
		[1, ""],
		[2, " Swap"],
	] as const) {
		test(`[R-36] weapon set ${set}: each main hand + shield gets the default attack of its off-hand class`, async () => {
			const { buildId } = await host.call<{ buildId: number }>("load", {
				xml: xmlOf("F3/user.txt"),
			});
			const equip = (slot: string, base: string) =>
				host.call("mutate", {
					buildId,
					kind: "itemEquip",
					slot,
					text: base ? `Rarity: NORMAL\n${base}` : null,
				});
			// Only this set's weapons hold a main hand, so every Default Attack comes from it.
			for (const s of [
				"Weapon 1",
				"Weapon 2",
				"Weapon 1 Swap",
				"Weapon 2 Swap",
			]) {
				await equip(s, "");
			}
			for (const [main, off, expected] of shieldCases) {
				await equip(`Weapon 1${suffix}`, main);
				await equip(`Weapon 2${suffix}`, off);
				const got = defaultAttacks(await host.call<Facts>("facts", {}))
					.filter((id) => id !== "MeleeUnarmedPlayer")
					.sort();
				expect(got, `${main} + ${off || "empty"}`).toEqual(
					[...expected].sort(),
				);
			}
		});
	}
});
