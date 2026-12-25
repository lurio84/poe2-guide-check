import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { OVER_GUIDE_LIMIT_NOTE } from "../../src/diff/placement.ts";
import { rawItemText } from "../../src/diff/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import {
	addItems,
	addMod,
	edit,
	itemBench,
	pct,
	slots,
	TOL,
	xmlOf,
} from "./_item-edits.ts";

// spec/R-07.md "Same item in another slot": which charm slots the player has. Expected numbers are PoB's `calc` of the
// user's XML with the charm written into it.
const DOUSING = 902;
// F4 user: belt with 2 charm slots; charm 9 in Charm 1, charm 4 in Charm 2.
const F4 = addItems(
	xmlOf("F4/user.txt"),
	`<Item id="${DOUSING}">\nRarity: MAGIC\nLustrous Dousing Charm of the Abundant\nImplicits: 1\nUsed when you become Ignited\n35% increased maximum Energy Shield\n</Item>\n`,
);
const limit = (xml: string, n: number) =>
	edit(
		edit(xml, "Charm Slots: 2", `Charm Slots: ${n}`),
		"Has 2 Charm Slots",
		`Has ${n} Charm Slot${n === 1 ? "" : "s"}`,
	);
const wear = (xml: string, ...ids: number[]) =>
	slots(xml, {
		"Charm 1": ids[0] ?? 0,
		"Charm 2": ids[1] ?? 0,
		"Charm 3": ids[2] ?? 0,
	});

const charmUnits = (r: CompareReport) =>
	r.units.filter((u) => u.kind === "item" && u.slot.startsWith("Charm"));
const charmRows = (r: CompareReport) =>
	r.rows.filter((x) => x.key.startsWith("slot:Charm"));

describe("charm slots the player has", () => {
	let host: EngineHost;
	const { report, oracle } = itemBench(() => host);
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	/** The report's only charm row is `slot:<slot>`, with PoB's EHP % for `changed`. */
	async function expectOnlyRow(
		r: CompareReport,
		slot: string,
		user: string,
		changed: string,
	) {
		expect(charmRows(r).map((x) => x.key)).toEqual([`slot:${slot}`]);
		const expected = pct(
			await oracle(r, user, "ehp"),
			await oracle(r, changed, "ehp"),
		);
		expect(expected).toBeGreaterThan(0.1);
		expect(
			Math.abs((charmRows(r)[0]?.ehpPercent ?? Number.NaN) - expected),
		).toBeLessThan(TOL);
	}

	test("[R-07] limit 2, both slots in use: the guide's third charm takes the place of one, not a slot PoB does not count", async () => {
		const r = await report(wear(limit(F4, 3), 9, 4, DOUSING), wear(F4, 9, 4));
		expect(charmRows(r)).toEqual([]);
		expect(charmUnits(r)).toMatchObject([
			{
				slot: expect.stringMatching(/^Charm [12]$/),
				guideSlot: "Charm 3",
				measuredBy: "loop",
				place: { replaces: expect.any(String) },
			},
		]);
	});

	test("[R-07] limit 2 with one worn: one charm is added in Charm 2, the next takes the place of the worn one", async () => {
		const user = wear(F4, 9);
		const r = await report(wear(limit(F4, 3), 9, DOUSING, 4), user);
		await expectOnlyRow(r, "Charm 2", user, wear(F4, 9, DOUSING));
		expect(charmUnits(r)).toMatchObject([
			{ slot: "Charm 2", measuredBy: "compare" },
			{ slot: "Charm 1", guideSlot: "Charm 3", measuredBy: "loop" },
		]);
	});

	test("[R-07] limit 1: only Charm 1 is a slot", async () => {
		const one = limit(F4, 1);
		const user = wear(one);
		const r = await report(wear(limit(F4, 3), DOUSING, 4, 9), user);
		await expectOnlyRow(r, "Charm 1", user, wear(one, DOUSING));
	});

	test("[R-07] limit 0: every charm is listed with its own reason", async () => {
		const r = await report(
			wear(F4, 9, DOUSING),
			slots(wear(F4), { Belt: 0 }),
			"none",
		);
		expect(charmRows(r)).toEqual([]);
		const units = charmUnits(r);
		expect(units).toHaveLength(2);
		for (const u of units)
			expect(u).toMatchObject({ note: "you have no charm slots" });
	});

	test("[R-07] a charm past the guide's own limit is measured in the player's free slot, with a note", async () => {
		const three = limit(F4, 3);
		const user = wear(three, 9, 4);
		const r = await report(wear(F4, 9, 4, DOUSING), user);
		await expectOnlyRow(r, "Charm 3", user, wear(three, 9, 4, DOUSING));
		expect(charmRows(r)[0]?.flags).toEqual([OVER_GUIDE_LIMIT_NOTE]);
		expect(
			renderMarkdown(buildFullReport(r, { warnings: [] } as never)),
		).toContain(OVER_GUIDE_LIMIT_NOTE);
	});

	test("[R-07] F6: the guide's third charm, past its limit of 2, is measured against the user's third", async () => {
		const guide = xmlOf("F6/guide.txt");
		const user = xmlOf("F6/user.txt");
		const r = await report(guide, user);
		const row = charmRows(r).find((x) => x.key === "slot:Charm 3");
		const unit = charmUnits(r).find(
			(u) => u.kind === "item" && u.guide && u.slot === "Charm 3",
		);
		expect(unit).toMatchObject({ overGuideLimit: true });
		const text = unit?.kind === "item" && unit.guide;
		const added = addItems(
			user,
			`<Item id="${DOUSING}">\n${text ? rawItemText(text) : ""}\n</Item>\n`,
		);
		const expected = pct(
			await oracle(r, user, "ehp"),
			await oracle(r, slots(added, { "Charm 3": DOUSING }), "ehp"),
		);
		expect(expected).toBeGreaterThan(0.1);
		expect(Math.abs((row?.ehpPercent ?? Number.NaN) - expected)).toBeLessThan(
			TOL,
		);
		expect(row?.flags).toEqual([OVER_GUIDE_LIMIT_NOTE]);
	});

	test.each(["pinnacle-boss", "none"] as const)(
		"[R-07] a charm slot only the EHP weapon set has is one the player has (%s)",
		async (preset) => {
			const xml = addMod(F4, 2, "+1 Charm Slot");
			const user = wear(xml, 9, 4);
			const r = await report(wear(xml, 9, 4, DOUSING), user, preset);
			expect(r.basis.ehpWeaponSet?.user).toMatchObject({
				saved: 1,
				measured: 2,
			});
			await expectOnlyRow(r, "Charm 3", user, wear(xml, 9, 4, DOUSING));
		},
	);
});
