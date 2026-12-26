import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { remarks, render } from "./_cards.ts";
import {
	addItems,
	addMod,
	edit,
	itemBench,
	type Preset,
	pct,
	slots,
	TOL,
	xmlOf,
} from "./_item-edits.ts";

// R-08-charm-place (spec/R-08-usable.md): a guide charm the player has no slot left for, in place of each of theirs.
// Expected numbers are PoB's `calc` of the player's XML with the charm written into that slot and loaded fresh.

const bridge = vi.hoisted(() => ({ path: undefined as string | undefined }));
vi.mock("../../src/engine/paths.ts", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("../../src/engine/paths.ts")>();
	return {
		...actual,
		runtimePaths: () => {
			const paths = actual.runtimePaths();
			return bridge.path ? { ...paths, bridge: bridge.path } : paths;
		},
	};
});

// F4 user: belt with 2 charm slots, and two charms without a number: 9 and 4.
const PLAIN = 9;
const PLAIN_TOO = 4;
const [LIFE, STRONG, WEAK, ARMOUR, SLOT, ONSLAUGHT] = [
	902, 903, 904, 905, 906, 907,
];
const MODS: [id: number, name: string, ...mods: string[]][] = [
	[LIFE, "Dousing Charm", "+200 to maximum Life"],
	[STRONG, "Staunching Charm", "60% increased Damage", "+40 to maximum Life"],
	[WEAK, "Antidote Charm", "30% increased Damage"],
	[ARMOUR, "Stone Charm", "200% increased Armour"],
	[SLOT, "Silver Charm", "50% increased Damage", "+1 Charm Slot"],
	[ONSLAUGHT, "Grounding Charm", "You have Onslaught"],
];
// Uniques that alone make the profile tick something for the player, by its config key.
const AXE = 911;
const TICKING: [
	id: number,
	key: string,
	name: string,
	base: string,
	mod: string,
][] = [
	[
		AXE,
		"buffOnslaught",
		"The Fall of the Axe",
		"Silver Charm",
		"Grants Onslaught during effect",
	],
	[
		912,
		"useFrenzyCharges",
		"Valako's Roar",
		"Topaz Charm",
		"Grants a Frenzy Charge on use",
	],
	[
		913,
		"usePowerCharges",
		"Breath of the Mountains",
		"Sapphire Charm",
		"Grants a Power Charge on use",
	],
	[
		914,
		"multiplierRage",
		"Ngamahu's Chosen",
		"Ruby Charm",
		"Grants up to your maximum Rage on use",
	],
];
const F4 = addItems(
	xmlOf("F4/user.txt"),
	MODS.map(
		([id, name, ...mods]) =>
			`<Item id="${id}">\nRarity: MAGIC\n${name}\nImplicits: 1\nUsed when you become Ignited\n${mods.join("\n")}\n</Item>\n`,
	).join("") +
		TICKING.map(
			([id, , name, base, mod]) =>
				`<Item id="${id}">\nRarity: UNIQUE\n${name}\n${base}\nImplicits: 1\nUsed when you become Ignited\n${mod}\n</Item>\n`,
		).join(""),
);
const nameOf = (id: number): string =>
	MODS.find(([of]) => of === id)?.[1] ??
	TICKING.find(([of]) => of === id)?.[2] ??
	{
		[PLAIN]: "Sprouting Golden Charm of the Bottomless",
		[PLAIN_TOO]: "Analyst's Thawing Charm of the Mixologist",
	}[id] ??
	"";

/** The belt with `n` charm slots. */
const limit = (xml: string, n: number) =>
	edit(
		edit(xml, "Charm Slots: 2", `Charm Slots: ${n}`),
		"Has 2 Charm Slots",
		`Has ${n} Charm Slots`,
	);
const SLOTS = ["Charm 1", "Charm 2", "Charm 3", "Charm 4"];
const wear = (xml: string, ids: readonly number[]) =>
	slots(xml, Object.fromEntries(SLOTS.map((s, i) => [s, ids[i] ?? 0])));

type Charm = Extract<ClassifiedUnit, { kind: "item" }>;
const charmUnits = (r: CompareReport) =>
	r.units.filter(
		(u): u is Charm => u.kind === "item" && u.slot.startsWith("Charm"),
	);
const charmRows = (r: CompareReport) =>
	r.rows.filter((x) => x.key.startsWith("slot:Charm"));
const unitOf = (r: CompareReport, charm: number) =>
	charmUnits(r).find((u) => u.guide?.name === nameOf(charm));

describe("a guide charm with no slot left (R-08-charm-place)", () => {
	let host: EngineHost;
	const { report, oracle } = itemBench(() => host);
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	/** PoB's DPS % and EHP % of `charm` in each slot of `worn`, one fresh load per number. */
	async function inEachSlot(
		r: CompareReport,
		xml: string,
		worn: readonly number[],
		charm: number,
	) {
		const read = async (ids: readonly number[]) => ({
			dps: await oracle(r, wear(xml, ids), "dps"),
			ehp: await oracle(r, wear(xml, ids), "ehp"),
		});
		const own = await read(worn);
		const out: { slot: string; worn: number; dps: number; ehp: number }[] = [];
		for (const [i, replaced] of worn.entries()) {
			const now = await read(worn.map((id, k) => (k === i ? charm : id)));
			out.push({
				slot: SLOTS[i] as string,
				worn: replaced,
				dps: pct(own.dps, now.dps),
				ehp: pct(own.ehp, now.ehp),
			});
		}
		return out;
	}

	/** The unit of `charm` has the figures of the slot PoB does best in, and says which charm goes. */
	async function expectBest(
		r: CompareReport,
		xml: string,
		worn: readonly number[],
		charm: number,
	) {
		const tried = await inEachSlot(r, xml, worn, charm);
		const sums = tried.map((t) => t.dps + t.ehp);
		const best = tried[sums.indexOf(Math.max(...sums))];
		const unit = unitOf(r, charm);
		expect(unit).toMatchObject({
			slot: best?.slot,
			measuredBy: "loop",
			user: { name: nameOf(best?.worn ?? 0) },
			place: { slot: best?.slot, replaces: nameOf(best?.worn ?? 0) },
		});
		expect(unit).not.toHaveProperty("unplaced");
		if (unit?.measuredBy !== "loop") throw new Error("not measured");
		expect(Math.abs(unit.dpsPct - (best?.dps ?? 0))).toBeLessThan(TOL);
		expect(Math.abs(unit.ehpPct - (best?.ehp ?? 0))).toBeLessThan(TOL);
		return { tried, best: best as (typeof tried)[number], unit };
	}

	test.each<Preset>(["pinnacle-boss", "none"])(
		"[R-08-charm-place] a gain takes the slot where it does best, and the report says which charm goes (%s)",
		async (preset) => {
			const worn = [WEAK, PLAIN];
			const r = await report(
				wear(limit(F4, 3), [...worn, STRONG]),
				wear(F4, worn),
				preset,
			);
			const { tried, best } = await expectBest(r, F4, worn, STRONG);
			expect(best.slot).toBe("Charm 2");
			expect(best.dps).toBeGreaterThan(5);
			// The first slot has the smaller number: the choice shows.
			expect(tried[0]?.dps).toBeLessThan(best.dps - 1);
			expect(charmRows(r)).toEqual([]);
			const out = render(r);
			const name = `Staunching Charm, Charm 2 (guide: Charm 3) (replaces ${nameOf(PLAIN)})`;
			expect(out.full.rankedDifferences.map((e) => e.name)).toContain(name);
			expect(out.page).not.toContain("all your charm slots are in use");
		},
		180_000,
	);

	test("[R-08-charm-place] a loss in every slot is the smallest one", async () => {
		const worn = [STRONG, LIFE];
		const r = await report(
			wear(limit(F4, 3), [...worn, ARMOUR]),
			wear(F4, worn),
			"none",
		);
		const { tried } = await expectBest(r, F4, worn, ARMOUR);
		for (const t of tried) expect(t.dps + t.ehp).toBeLessThan(-1);
	}, 120_000);

	test("[R-08-charm-place] two charms left over have a number each; of two cards for one slot the lower says so", async () => {
		const worn = [ARMOUR, PLAIN];
		const r = await report(
			wear(limit(F4, 4), [...worn, STRONG, LIFE]),
			wear(F4, worn),
			"none",
		);
		const strong = await expectBest(r, F4, worn, STRONG);
		const life = await expectBest(r, F4, worn, LIFE);
		expect([strong.best.slot, life.best.slot]).toEqual(["Charm 2", "Charm 2"]);
		const out = render(r);
		const cards = [...(out.full.topDifferences ?? [])];
		expect(cards.map((e) => e.detail?.user)).toEqual([
			[nameOf(PLAIN)],
			[nameOf(PLAIN)],
		]);
		const first = cards[0]?.detail?.guide[0];
		expect(
			cards.map((e) =>
				remarks(out.card(e.key)).filter((l) => l.startsWith("Same ")),
			),
		).toEqual([
			[],
			[
				`Same slot: the card of ${first} uses it too, so only one of the two fits there.`,
			],
		]);
	}, 120_000);

	test("[R-08-charm-place] the charms R-07 pairs keep their row, slot and number", async () => {
		const user = wear(F4, [WEAK, PLAIN]);
		const two = await report(wear(F4, [STRONG, LIFE]), user, "none");
		const three = await report(
			wear(limit(F4, 3), [STRONG, LIFE, ARMOUR]),
			user,
			"none",
		);
		expect(charmRows(two)).toHaveLength(2);
		expect(charmRows(three)).toEqual(charmRows(two));
		expect(charmUnits(three).slice(0, 2)).toEqual(charmUnits(two));
		await expectBest(three, F4, [WEAK, PLAIN], ARMOUR);
	}, 120_000);

	test("[R-08-charm-place] a slot only the EHP weapon set has is tried too", async () => {
		// Set 2, where EHP is read, has a third charm slot; DPS is read in set 1.
		const xml = addMod(F4, 2, "+1 Charm Slot");
		const worn = [LIFE, ARMOUR, PLAIN];
		const r = await report(
			wear(limit(F4, 4), [...worn, STRONG]),
			wear(xml, worn),
			"none",
		);
		expect(r.basis.ehpWeaponSet?.user).toMatchObject({ saved: 1, measured: 2 });
		const { tried } = await expectBest(r, xml, worn, STRONG);
		expect(tried[2]).toMatchObject({ slot: "Charm 3", dps: 0 });
		expect(tried[2]?.ehp).toBeGreaterThan(0.1);
		// And it is where one that only gives EHP goes.
		const last = [STRONG, LIFE, PLAIN];
		const ehpOnly = await report(
			wear(limit(F4, 4), [...last, ARMOUR]),
			wear(xml, last),
			"none",
		);
		const { best } = await expectBest(ehpOnly, xml, last, ARMOUR);
		expect(best).toMatchObject({ slot: "Charm 3", dps: 0 });
	}, 180_000);

	test("[R-08-charm-place] what the replaced charm gave is lost, and the charm limit is PoB's", async () => {
		// The belt's bonus needs the Onslaught that only the first charm gives.
		const xml = addMod(F4, 8, "50% increased Damage while you have Onslaught");
		const worn = [ONSLAUGHT, PLAIN];
		const r = await report(
			wear(limit(xml, 3), [...worn, WEAK]),
			wear(xml, worn),
			"none",
		);
		const { tried, best } = await expectBest(r, xml, worn, WEAK);
		expect(tried[0]?.dps).toBeLessThan(-1);
		expect(best.slot).toBe("Charm 2");

		// A "+1 Charm Slot" on the charm itself gives PoB no slot: the player's third charm still does not count.
		const three = [WEAK, PLAIN, LIFE];
		const slot = await report(
			wear(limit(F4, 4), [WEAK, PLAIN, LIFE, SLOT]),
			wear(F4, three),
			"none",
		);
		const { tried: inThree } = await expectBest(slot, F4, three, SLOT);
		expect(inThree[2]).toMatchObject({ dps: 0, ehp: 0 });
	}, 180_000);

	describe("when a charm alone gives what the profile ticks", () => {
		const worn = [AXE, WEAK];
		const NOT = "Onslaught, which you get from yours";

		test("[R-08-charm-place] it goes only when there is no other charm to replace", async () => {
			const r = await report(
				wear(limit(F4, 3), [...worn, ARMOUR]),
				wear(F4, worn),
			);
			expect(r.realisticConfig?.user.values.buffOnslaught).toBe(true);
			const [axe, weak] = await inEachSlot(r, F4, worn, ARMOUR);
			// The number in place of the Axe is the better one only because Onslaught stays ticked.
			expect((axe?.dps ?? 0) + (axe?.ehp ?? 0)).toBeGreaterThan(
				(weak?.dps ?? 0) + (weak?.ehp ?? 0) + 1,
			);
			const { buffOnslaught: _, ...values } =
				r.realisticConfig?.user.values ?? {};
			const without = {
				...r,
				realisticConfig: { user: { values } },
			} as unknown as CompareReport;
			const real = pct(
				await oracle(r, wear(F4, worn), "dps"),
				await oracle(without, wear(F4, [ARMOUR, WEAK]), "dps"),
			);
			expect(real).toBeLessThan((weak?.dps ?? 0) - 1);
			const unit = unitOf(r, ARMOUR);
			expect(unit).toMatchObject({
				slot: "Charm 2",
				place: { slot: "Charm 2", replaces: nameOf(WEAK) },
			});
			expect(unit).not.toHaveProperty("place.loses");
			if (unit?.measuredBy !== "loop") throw new Error("not measured");
			expect(Math.abs(unit.dpsPct - (weak?.dps ?? 0))).toBeLessThan(TOL);
			expect(Math.abs(unit.ehpPct - (weak?.ehp ?? 0))).toBeLessThan(TOL);
		}, 120_000);

		test("[R-08-charm-place] with another source of it the charm is one like the others", async () => {
			const xml = addMod(F4, 8, "You have Onslaught");
			const r = await report(
				wear(limit(xml, 3), [...worn, ARMOUR]),
				wear(xml, worn),
			);
			const { best } = await expectBest(r, xml, worn, ARMOUR);
			expect(best.slot).toBe("Charm 1");
		}, 120_000);

		test("[R-08-charm-place] it is one like the others when that is worth nothing to the player", async () => {
			// Power Charges do nothing for the player's skill, and the guide has none: the report measures them.
			const [BREATH, key] = [913, "usePowerCharges"];
			const xml = addMod(F4, LIFE, "100% increased Damage");
			const theirs = [BREATH, LIFE];
			const r = await report(
				wear(limit(xml, 3), [PLAIN, PLAIN_TOO, STRONG]),
				wear(xml, theirs),
			);
			expect(r.realisticConfig?.user.values[key]).toBe(true);
			expect(r.realisticConfig?.guide.values).not.toHaveProperty(key);
			expect(r.rows.find((x) => x.key === `config:${key}`)).toMatchObject({
				dpsPercent: 0,
				ehpPercent: 0,
			});
			const { tried, unit } = await expectBest(r, xml, theirs, STRONG);
			expect(unit.place).toEqual({ slot: "Charm 1", replaces: nameOf(BREATH) });
			// A gain there, and a loss in the only other place.
			expect((tried[0]?.dps ?? 0) + (tried[0]?.ehp ?? 0)).toBeGreaterThan(1);
			expect((tried[1]?.dps ?? 0) + (tried[1]?.ehp ?? 0)).toBeLessThan(-1);
		}, 120_000);

		test("[R-08-charm-place] with no other the number keeps it, and the report says so", async () => {
			const one = limit(F4, 1);
			const r = await report(wear(F4, [WEAK, ARMOUR]), wear(one, [AXE]));
			const { unit } = await expectBest(r, one, [AXE], ARMOUR);
			expect(unit.place).toEqual({
				slot: "Charm 1",
				replaces: "The Fall of the Axe",
				loses: ["buffOnslaught"],
			});
			const entry = render(r).full.rankedDifferences.find((e) =>
				e.name.startsWith(nameOf(ARMOUR)),
			);
			expect(entry?.uncounted).toBe(NOT);
		}, 120_000);

		test.each(TICKING.map(([id, key, name]) => [key, name, id] as const))(
			"[R-08-charm-place] %s from %s is one of them",
			async (key, _name, id) => {
				const r = await report(
					wear(limit(F4, 3), [id, PLAIN, PLAIN_TOO]),
					wear(F4, [id, PLAIN]),
				);
				expect(r.realisticConfig?.user.values).toHaveProperty(key);
				// A tie at 0 %, which goes to the first slot otherwise.
				expect(unitOf(r, PLAIN_TOO)).toMatchObject({
					slot: "Charm 2",
					dpsPct: 0,
					ehpPct: 0,
				});
			},
			120_000,
		);
	});

	describe("when the engine fails on a try (R-08-recover)", () => {
		const worn = [WEAK, PLAIN];
		const guide = wear(limit(F4, 3), [...worn, STRONG]);
		const user = wear(F4, worn);
		const NOTE = "Path of Building failed on this change";

		async function faultyReport(
			faults: string,
			builds = { guide, user },
		): Promise<CompareReport> {
			bridge.path = join(import.meta.dirname, "_fault-bridge.lua");
			vi.stubEnv("POE2GC_FAULT", faults);
			const faulty = new EngineHost();
			bridge.path = undefined;
			try {
				return await compareReport(faulty, builds.guide, builds.user, {
					preset: "pinnacle-boss",
				});
			} finally {
				vi.unstubAllEnvs();
				await faulty.shutdown();
			}
		}
		const lost = (slot: string) => ({
			id: `charm:Charm 3 in ${slot}`,
			error: expect.stringMatching(
				/^_fault-bridge\.lua:\d+: injected failure$/,
			),
		});
		/** Everything but the charm and the list of failures is the report without them. */
		async function expectRest(broken: CompareReport) {
			const clean = await report(guide, user);
			const rest = ({
				failedChanges: _,
				units,
				cardChecks: __,
				...r
			}: CompareReport) => ({
				...r,
				units: units.filter(
					(u) => !(u.kind === "item" && u.guide?.name === nameOf(STRONG)),
				),
			});
			expect(rest(broken)).toEqual(rest(clean));
		}

		test("[R-08-charm-place] only that slot is left out", async () => {
			const broken = await faultyReport("swap/Charm2/Staunching:1:measure");
			expect(broken.failedChanges).toEqual([
				{ ...lost("Charm 2"), oneTry: true },
			]);
			const [first] = await inEachSlot(broken, F4, worn, STRONG);
			const unit = unitOf(broken, STRONG);
			expect(unit).toMatchObject({ slot: "Charm 1", measuredBy: "loop" });
			if (unit?.measuredBy !== "loop") throw new Error("not measured");
			expect(Math.abs(unit.dpsPct - (first?.dps ?? 0))).toBeLessThan(TOL);
			expect(Math.abs(unit.ehpPct - (first?.ehp ?? 0))).toBeLessThan(TOL);
			// It has a number, so no change is counted as not measured.
			expect(render(broken).md).not.toContain("could not be measured");
			await expectRest(broken);
		}, 180_000);

		test("[R-08-charm-place] a charm that could not be checked for what it alone gives goes last", async () => {
			// Fails on the build without the Axe, and the report goes on with the build as it was.
			const two = {
				guide: wear(limit(F4, 3), [AXE, PLAIN, PLAIN_TOO]),
				user: wear(F4, [AXE, PLAIN]),
			};
			const broken = await faultyReport("itemEquip:1:crash", two);
			const clean = await report(two.guide, two.user);
			expect(unitOf(clean, PLAIN_TOO)).toMatchObject({ slot: "Charm 2" });
			expect(broken).toEqual(clean);
		}, 180_000);

		test("[R-08-charm-place] with every try lost it is one change that is not measured", async () => {
			const broken = await faultyReport(
				"swap/Charm1/Staunching:1:measure,swap/Charm2/Staunching:1:measure",
			);
			expect(unitOf(broken, STRONG)).toMatchObject({
				slot: "Charm 3",
				unplaced: "no-free-charm-slot",
				measuredBy: "none",
				note: NOTE,
			});
			expect(broken.failedChanges).toEqual([
				lost("Charm 1"),
				{ ...lost("Charm 2"), oneTry: true },
			]);
			expect(render(broken).md).toContain("1 change could not be measured");
			await expectRest(broken);
		}, 180_000);
	});
});
