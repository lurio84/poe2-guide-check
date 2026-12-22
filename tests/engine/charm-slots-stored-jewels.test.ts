import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { diffBuilds, readFacts } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	addItems,
	addMod,
	edit,
	itemBench,
	pct,
	slot,
	slots,
	TOL,
	type Totals,
	xmlOf,
} from "./_item-edits.ts";

// Charm slots 4-6 (spec/R-17.md), empty flask/charm slots (spec/R-10.md), charms across a weapon-set flip
// (spec/R-06.md) and jewels stored for a socket the tree does not allocate (spec/R-07.md).
// Every pair is an F4 (or F7) build against an edited copy of itself, so only the edited items differ.
// Every expected number comes from PoB: the change is written into the user's XML, loaded and calculated under
// the realistic config the report used (`oracle`). Preset pinnacle-boss; the jewel reports read no number and use
// "none", which is faster.
// The target tests carry a sub-rule tag ([R-17-charms-4-6], [R-10-empty-slot], [R-06-charm-flip],
// [R-07-stored-jewels]), not the bare ID: they get the bare ID when the fix lands.

// F4 user: belt = item 8 (2 charm slots), body armour = 6, staff (set 1) = 1, wand (set 2) = 2, amulet = 16,
// charms 9 (Golden, no EHP), 4 (Thawing, no EHP), 11 (Amethyst, chaos resistance), life flask = 15.
const GOLDEN = 9;
const THAWING = 4;
const AMETHYST = 11;
const RUBY = 901;
const GUARD = 902;
const UTOPIA = 903;
const NEW_CHARMS = `<Item id="${RUBY}">
Rarity: NORMAL
Ruby Charm
Implicits: 1
Used when you take Fire damage from a Hit
</Item>
<Item id="${GUARD}">
Rarity: MAGIC
Lustrous Dousing Charm of the Abundant
Implicits: 1
Used when you become Ignited
Also grants 308 Guard
</Item>
<Item id="${UTOPIA}">
Rarity: UNIQUE
For Utopia
Stone Charm
Implicits: 1
Used when you become Stunned
Defend with 200% of Armour during effect
</Item>
`;
const F4_USER = addItems(xmlOf("F4/user.txt"), NEW_CHARMS);
const F4_GUIDE = xmlOf("F4/guide.txt");

type Row = { key: string; dpsPercent: number; ehpPercent: number };
type JewelUnit = {
	kind: string;
	nodeId?: number;
	guide?: { name: string } | null;
	user?: { name: string } | null;
};

const rowOf = (r: CompareReport, key: string): Row => {
	const row = (r.rows as unknown as Row[]).find((x) => x.key === key);
	if (!row) throw new Error(`row ${key} missing`);
	return row;
};
const jewelUnits = (units: unknown): JewelUnit[] =>
	(units as JewelUnit[]).filter((u) => u.kind === "jewel");

describe("charm slots and stored jewels", () => {
	let host: EngineHost;
	const { report, load, totals, oracle } = itemBench(() => host);
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	/** Six charm slots, none of them from a weapon: belt 3 + 2, body armour 1. Charms 1-3 filled. */
	const sixSlots = () => {
		const belt = edit(
			edit(F4_USER, "Charm Slots: 2", "Charm Slots: 5"),
			"Has 2 Charm Slots",
			"Has 3 Charm Slots",
		);
		return addMod(addMod(belt, 8, "Has +2 Charm Slots"), 6, "+1 Charm Slot");
	};

	describe("charm slots 4 to 6 (R-17)", () => {
		const extra = { "Charm 4": RUBY, "Charm 5": GUARD, "Charm 6": UTOPIA };

		test.fails("[R-17-charms-4-6] guide charms in slots 4 to 6 finish the report, each measured as equipping it", async () => {
			const user = slots(sixSlots(), {
				"Charm 4": 0,
				"Charm 5": 0,
				"Charm 6": 0,
			});
			const r = await report(slots(user, extra), user);
			const before = await oracle(r, user, "ehp");
			for (const [name, id] of Object.entries(extra)) {
				const expected = pct(
					before,
					await oracle(r, slot(user, name, id), "ehp"),
				);
				expect(expected, name).toBeGreaterThan(0.1);
				const row = rowOf(r, `slot:${name}`);
				expect(Math.abs(row.ehpPercent - expected), name).toBeLessThan(TOL);
			}
		});

		test.fails("[R-17-charms-4-6] charms a build already wears in slots 4 to 6 count in its realistic totals, on both sides", async () => {
			const unticked = slots(sixSlots(), extra, false);
			const r = await report(unticked, unticked);
			const worn = await oracle(r, slots(sixSlots(), extra), "ehp");
			const without = await oracle(r, sixSlots(), "ehp");
			expect(pct(without, worn)).toBeGreaterThan(1);
			for (const side of ["user", "guide"] as const)
				expect(
					(r.profiles?.realistic[side].TotalEHP ?? Number.NaN) / worn,
					side,
				).toBeCloseTo(1, 6);
		});
	});

	describe("empty flask and charm slots of the user (R-10)", () => {
		// The amulet line makes "a flask is active" worth DPS; both builds wear it.
		const base = addMod(
			slots(F4_USER, { "Charm 3": 0, "Flask 2": 0 }, false),
			16,
			"40% increased Spell Damage during any Flask Effect",
		);
		const user = slots(
			slot(base, "Charm 1", GOLDEN),
			{
				"Charm 2": 0,
				"Flask 1": 0,
			},
			false,
		);
		const guide = slots(base, {
			"Charm 1": AMETHYST,
			"Charm 2": RUBY,
			"Flask 1": 15,
		});
		const check = async (name: string, id: number, key: "dps" | "ehp") => {
			const r = await report(guide, user);
			const expected = pct(
				await oracle(r, user, key),
				await oracle(r, slot(user, name, id), key),
			);
			expect(expected).toBeGreaterThan(0.1);
			const row = rowOf(r, `slot:${name}`);
			const got = key === "dps" ? row.dpsPercent : row.ehpPercent;
			expect(Math.abs(got - expected)).toBeLessThan(TOL);
		};

		test.fails("[R-10-empty-slot] guide charm for an empty, unticked user slot is measured as equipped and active", async () => {
			await check("Charm 2", RUBY, "ehp");
		});

		test.fails("[R-10-empty-slot] guide flask for an empty, unticked user slot is measured as equipped and active", async () => {
			await check("Flask 1", 15, "dps");
		});

		test("[R-10] control: a different charm in a filled slot keeps its measured number", async () => {
			await check("Charm 1", AMETHYST, "ehp");
		});
	});

	describe("weapon-set flip with a charm slot from one set's rune (R-06)", () => {
		// Belt 2 slots + "+1 Charm Slot" on one weapon: three charms fit in that weapon's set only.
		const runeOn = (weapon: 1 | 2, third: number) =>
			slots(addMod(F4_USER, weapon, "+1 Charm Slot"), {
				"Charm 1": GOLDEN,
				"Charm 2": THAWING,
				"Charm 3": third,
			});
		const snapshot = async (buildId: number) => {
			const { items, skills } = await readFacts(host, buildId);
			const { output } = await host.call<{ output: Totals }>("calc", {
				buildId,
			});
			return { items, skills, output };
		};
		const expectSame = (
			after: Awaited<ReturnType<typeof snapshot>>,
			before: Awaited<ReturnType<typeof snapshot>>,
		) => {
			expect(after.items).toEqual(before.items);
			expect(after.skills).toEqual(before.skills);
			expect(Object.keys(after.output)).toEqual(Object.keys(before.output));
			for (const [key, value] of Object.entries(before.output))
				expect(
					Math.abs((after.output[key] ?? Number.NaN) - value),
					key,
				).toBeLessThanOrEqual(1e-6 * Math.abs(value));
		};
		const flipAndBack = async (xml: string) => {
			const buildId = await load(xml);
			const before = await snapshot(buildId);
			expect(
				before.items.slots.find((s) => s.slot === "Charm 3")?.item,
			).toBeTruthy();
			const { token } = await host.call<{ token: number }>("mutate", {
				buildId,
				kind: "weaponSet",
				set: 2,
			});
			await host.call("restore", { buildId, token });
			expectSame(await snapshot(buildId), before);
		};

		test.fails("[R-06-charm-flip] rune in the active set: flip and undo keep the third charm", async () => {
			await flipAndBack(runeOn(1, AMETHYST));
		});

		test.fails("[R-06-charm-flip] rune in the other set: flip and undo keep the third charm", async () => {
			await flipAndBack(runeOn(2, AMETHYST));
		});

		test.fails("[R-06-charm-flip] reading EHP per weapon set keeps a third charm that has no EHP", async () => {
			const buildId = await load(runeOn(1, GOLDEN));
			const before = await snapshot(buildId);
			await host.call("weaponSetEhp", { buildId });
			expectSame(await snapshot(buildId), before);
		});

		test.fails("[R-06-charm-flip] the report finishes, with PoB's EHP for the measured set", async () => {
			const xml = runeOn(1, AMETHYST);
			const r = await report(xml, xml);
			const ehp = await oracle(r, xml, "ehp");
			expect(
				(r.profiles?.realistic.user.TotalEHP ?? Number.NaN) / ehp,
			).toBeCloseTo(1, 6);
		});
	});

	describe("jewels stored for a socket the tree does not allocate (R-07)", () => {
		// F4 guide: Soul Wound (item 1) in 29123, Prism of Belief (3) in 38615, a radius jewel (2) in 60028.
		const socket = (itemId: number, nodeId: number) =>
			`<Socket itemId="${itemId}" nodeId="${nodeId}"/>`;
		const store = (xml: string, itemId: number, nodeId: number) =>
			edit(xml, "</Sockets>", `${socket(itemId, nodeId)}</Sockets>`);
		const KEYS = ["TotalDPS", "TotalEHP"];
		const calcOf = async (xml: string) => totals(await load(xml), KEYS);
		const diffOf = async (guide: string, user: string) => {
			const g = await load(guide);
			return diffBuilds(host, g, await load(user));
		};

		test.fails("[R-07-stored-jewels] stored but unallocated jewels on either side give no difference", async () => {
			const guide = store(F4_GUIDE, 1, 61419);
			const user = store(F4_GUIDE, 3, 32671);
			const plain = await calcOf(F4_GUIDE);
			expect(await calcOf(guide)).toEqual(plain);
			expect(await calcOf(user)).toEqual(plain);
			const r = await report(guide, user, "none");
			expect(jewelUnits(r.units)).toEqual([]);
			expect(r.rows.filter((x) => x.key.startsWith("jewel:"))).toEqual([]);
		});

		test.fails("[R-07-stored-jewels] a user jewel left in a de-allocated socket does not count as owned", async () => {
			const user = edit(F4_GUIDE, /(?<=<Spec [^>]*nodes="[^"]*),29123\b/, "");
			expect(await calcOf(user)).toEqual(
				await calcOf(edit(user, socket(1, 29123), "")),
			);
			expect(await calcOf(user)).not.toEqual(await calcOf(F4_GUIDE));
			const r = await report(F4_GUIDE, user, "none");
			const missing = jewelUnits(r.units).filter(
				(u) => u.guide?.name === "Soul Wound",
			);
			expect(missing).toHaveLength(1);
			expect(missing[0]?.user ?? null).toBeNull();
		});

		test("[R-07] control: a socket granted by Voices counts as allocated", async () => {
			const guide = xmlOf("F7/guide.txt");
			const user = edit(guide, /<Socket itemId="\d+" nodeId="23960"\/>/, "");
			const units = jewelUnits((await diffOf(guide, user)).units);
			expect(units.map((u) => [u.nodeId, u.user])).toEqual([[23960, null]]);
		});

		test("[R-07] control: a radius jewel moved to another socket is still a difference", async () => {
			const guide = edit(F4_GUIDE, socket(3, 38615), "");
			const user = edit(guide, socket(2, 60028), socket(2, 38615));
			expect(await calcOf(user)).not.toEqual(await calcOf(guide));
			const units = jewelUnits((await diffOf(guide, user)).units);
			expect(units.map((u) => u.nodeId)).toEqual([38615, 60028]);
		});
	});
});
