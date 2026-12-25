import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { parseBuildFile } from "../../src/input/build-file.ts";
import {
	hold,
	mainInSet1,
	rare,
	realGain,
	rowOf,
	xmlOf,
} from "./_weapon-pairs.ts";

// R-08-granted item 7 (spec/R-08-granted.md): a `.build` file does not list the skill that every item of a base
// grants, so the rebuilt item gets it from PoB's base.

const F4 = mainInSet1(xmlOf("F4", "user"));
const ASCENDANCY = "Druid1";

let host: EngineHost;
beforeAll(() => {
	host = new EngineHost();
});
afterAll(async () => {
	await host.shutdown();
});

const rebuild = (weapon: string, swapWeapon?: string) =>
	host.call<{ xml: string; assumed: string[] }>("fromBuildFile", {
		build: parseBuildFile(
			JSON.stringify({
				name: "t",
				ascendancy: ASCENDANCY,
				passives: [],
				skills: [],
				inventory_slots: [weapon, swapWeapon].flatMap((text, i) =>
					text === undefined
						? []
						: [
								{
									inventory_id: `Weapon${i + 1}`,
									slot_x: 0,
									slot_y: 0,
									additional_text: text,
								},
							],
				),
			}),
		),
	});

describe("the skill a base grants, in a .build guide (R-08-granted item 7)", () => {
	test("[R-08-granted] a rebuilt rare or magic item has it, at level 20", async () => {
		const r = await rebuild("Chiming Staff\n1. 40% increased Spell Damage");
		expect(r.xml).toMatch(
			/Implicits: 1\s+Grants Skill: Level 20 Sigil of Power\s+40% increased Spell Damage/,
		);
		expect(r.assumed.join("\n")).toContain("the skill their base grants");
		const magic = await rebuild(
			"Chiming Staff of the Whelpling\n1. +10 to maximum Mana",
		);
		expect(magic.xml).toMatch(
			/Implicits: 1\s+Grants Skill: Level 20 Sigil of Power\s+\+10 to maximum Mana/,
		);
	}, 60_000);

	test("[R-08-granted] control: the file's own skill line wins, and a base without one gets none", async () => {
		const own = await rebuild(
			"Chiming Staff\n1. Grants Skill: Level 12 Sigil of Power\n2. 40% increased Spell Damage",
		);
		expect(own.xml.match(/Grants Skill:.*/g)).toEqual([
			"Grants Skill: Level 12 Sigil of Power",
		]);
		const mace = await rebuild("Slim Mace\n1. +30 to Strength");
		expect(mace.xml).toMatch(/Slim Mace[\s\S]*?Implicits: 0/);
		expect(mace.xml).not.toContain("Grants Skill:");
	}, 60_000);

	test("[R-08-granted] a staff of the player's own base keeps its skill in the row", async () => {
		const staff = (level: number, mod: string) =>
			rare(
				"Test Staff",
				"Chiming Staff\nQuality: 20",
				`Grants Skill: Level ${level} Sigil of Power`,
				mod,
			);
		const user = hold(F4, staff(18, "20% increased Spell Damage"), null);
		const { xml } = await rebuild(
			"Chiming Staff\n1. 40% increased Spell Damage",
		);
		const r = await compareReport(host, xml, user, {
			guideSource: "build-file",
		});
		const real = await realGain(
			host,
			r.dpsStat,
			user,
			hold(F4, staff(20, "40% increased Spell Damage"), null),
		);
		expect(real.dps).toBeGreaterThan(0);
		expect(rowOf(r, "Weapon 1")?.dpsPercent).toBeCloseTo(real.dps, 2);
	}, 120_000);

	test("[R-08-granted] that skill does not change which weapon sets are compared", async () => {
		// The player's staff and the guide's swap staff share a base: their Sigil must not pull set 1 to set 2.
		const user = hold(
			F4,
			rare(
				"Test Staff",
				"Chiming Staff\nQuality: 20",
				"Grants Skill: Level 18 Sigil of Power",
				"20% increased Spell Damage",
			),
			null,
		);
		const { xml } = await rebuild(
			"Ashen Staff\n1. 40% increased Spell Damage",
			"Chiming Staff\n1. 10% increased Cast Speed",
		);
		const r = await compareReport(host, xml, user, {
			guideSource: "build-file",
		});
		expect(r.weaponSetMapping).toBe("identity");
		expect(rowOf(r, "Weapon 1")).toBeDefined();
		// The Sigil's own weapon set is not in the file either, so it is not a difference to settle.
		expect(
			r.units
				.filter((u) => u.kind === "weapon-set-group")
				.map((u) => "reason" in u && u.reason),
		).toEqual(["partial-guide"]);
	}, 120_000);
});
