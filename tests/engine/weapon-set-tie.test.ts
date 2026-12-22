import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { equipSynthetic, replaceChecked } from "./_synthetic-weapons.ts";

// R-08-swap rule 1 under R-07b (spec/R-08-swap.md, spec/R-07.md): when the main skills decide a mapping tie,
// the slotset pairs their sets, not the guide's saved active one. Guide: the F4 user with the F4 guide's
// staff in the swap set and nothing in set 1, main skill bound to set 2, saved with set 1 active.

/** Percentage points, as tests/engine/loop-items.test.ts. */
const TOL = 0.01;
const xmlOf = (side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8"));
const USER = xmlOf("user");

function guideStaff(): string {
	const xml = xmlOf("guide");
	const id = /<Slot itemId="(\d+)" itemPbURL="" name="Weapon 1"\/>/.exec(
		xml,
	)?.[1];
	const text = new RegExp(`<Item id="${id}">([\\s\\S]*?)</Item>`).exec(
		xml,
	)?.[1];
	if (!text?.includes("Staff")) throw new Error("F4 guide staff not found");
	return text.trim();
}
const empty = (xml: string, slot: string) =>
	replaceChecked(
		xml,
		new RegExp(`(<Slot itemId=")\\d+(" itemPbURL="" name="${slot}"/>)`),
		"$10$2",
	);

describe("swap-set plan on a mapping tie (R-07b, R-08-swap)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});
	async function dps(xml: string): Promise<number> {
		const { buildId } = await host.call<{ buildId: number }>("load", { xml });
		const { output } = await host.call<{ output: { TotalDPS: number } }>(
			"calc",
			{ buildId, keys: ["TotalDPS"] },
		);
		return output.TotalDPS;
	}

	test("[R-08-swap] a tie decided by main skill measures the guide's main-skill set on the user's", async () => {
		const staff = guideStaff();
		const weapons = empty(
			empty(equipSynthetic(USER, [["Weapon 1 Swap", staff]]), "Weapon 1"),
			"Weapon 2 Swap",
		);
		const guide = replaceChecked(
			weapons,
			/set1="true" set2="true"( set3="\w+">(?:(?!<\/Skill>)[\s\S])*?skillId="ThrashingVinesPlayer")/,
			'set1="false" set2="true"$1',
		);
		const real =
			((await dps(equipSynthetic(USER, [["Weapon 1", staff]]))) /
				(await dps(USER)) -
				1) *
			100;
		expect(real).toBeGreaterThan(50);

		const r = await compareReport(host, guide, USER);
		expect(r.weaponSetMapping).toBe("swapped");
		const weapon = (slot: string) =>
			r.units.find((u) => u.kind === "item" && u.slot === slot);
		const unit = weapon("Weapon 1 Swap");
		expect(unit).toMatchObject({
			measuredBy: "loop",
			setKey: "slotset:Weapon 1 Swap+Weapon 2 Swap",
		});
		expect(unit).not.toHaveProperty("outsideMetric");
		const got = unit?.measuredBy === "loop" ? unit.dpsPct : Number.NaN;
		expect(Math.abs(got - real), `got ${got}, really ${real}`).toBeLessThan(
			TOL,
		);
		// The guide's empty set 1 is its inactive one here.
		expect(weapon("Weapon 1")).toMatchObject({
			measuredBy: "none",
			reason: "swap-slot",
		});
	}, 300_000);
});
