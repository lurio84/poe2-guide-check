import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	addItems,
	edit,
	itemBench,
	pct,
	slots,
	socket,
	TOL,
	xmlOf,
} from "./_item-edits.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// The same charm or jewel in another slot or socket (spec/R-07.md, "Same item in another slot").
// Every pair but F7's is a build against an edited copy of itself, so only charms and jewels differ. Those use
// preset "none": the numbers are PoB's under the saved config. Expected numbers come from PoB: the change is written
// into the user's XML, loaded and calculated (`oracle`).
// The target tests carry the sub-rule tag [R-07-same-item], not the bare ID: they get [R-07] when the fix lands.

const item = (id: number, rarity: string, ...lines: string[]) =>
	`<Item id="${id}">\nRarity: ${rarity}\n${lines.join("\n")}\n</Item>\n`;

// Charms. PoB keeps the larger of two equal charm effects, so energy shield (Dousing) and life (Stone, Thawing) are
// different on purpose: replacing the wrong charm gives another number.
const STONE_LIFE_60 = 951;
const DOUSING_ES_20 = 952;
const DOUSING_ES_35 = 953;
const THAWING_LIFE_150 = 954;
const charm = (id: number, base: string, trigger: string, mod: string) =>
	item(
		id,
		"MAGIC",
		`Lustrous ${base} Charm of the Abundant`,
		"Implicits: 1",
		`Used when you become ${trigger}`,
		mod,
	);
const COLD = 961;
const FROST = 962;
const RED = 963;
const FIRE = 964;
const STORM = 965;
const jewel = (id: number, name: string, base: string, mod: string) =>
	item(id, "RARE", name, base, "Implicits: 0", mod);

// F4 guide: charm limit 2, three charms (8 Stone, 17 Thawing, 15 Silver); jewels without a radius in 29123 (item 1,
// Sapphire) and 38615 (item 3, Diamond), a radius jewel in 60028.
const F4_GUIDE = addItems(
	xmlOf("F4/guide.txt"),
	[
		charm(STONE_LIFE_60, "Stone", "Stunned", "+60 to maximum Life"),
		charm(
			DOUSING_ES_20,
			"Dousing",
			"Ignited",
			"20% increased maximum Energy Shield",
		),
		charm(
			DOUSING_ES_35,
			"Dousing",
			"Ignited",
			"35% increased maximum Energy Shield",
		),
		charm(THAWING_LIFE_150, "Thawing", "Frozen", "+150 to maximum Life"),
		jewel(COLD, "Cold Eye", "Sapphire", "10% increased maximum Energy Shield"),
		jewel(
			FROST,
			"Frost Eye",
			"Sapphire",
			"25% increased maximum Energy Shield",
		),
		jewel(RED, "Red Eye", "Ruby", "4% increased maximum Life"),
		jewel(FIRE, "Fire Eye", "Ruby", "15% increased maximum Life"),
		jewel(STORM, "Storm Eye", "Emerald", "18% increased maximum Energy Shield"),
	].join(""),
);
const jewels = (xml: string, at29123: number | null, at38615: number | null) =>
	socket(socket(xml, 29123, at29123), 38615, at38615);

type PairUnit = Extract<ClassifiedUnit, { kind: "item" | "jewel" }>;
const holds = (fact: PairUnit["user"] | undefined, text: string) =>
	fact?.text.includes(text) ?? false;

const charmUnits = (r: CompareReport): PairUnit[] =>
	r.units.filter(
		(u): u is PairUnit => u.kind === "item" && u.slot.startsWith("Charm"),
	);
const jewelUnits = (r: CompareReport): PairUnit[] =>
	r.units.filter((u): u is PairUnit => u.kind === "jewel");
const jewelsBySocket = (r: CompareReport) =>
	jewelUnits(r).map((u) => [
		u.kind === "jewel" ? u.nodeId : 0,
		u.guide?.name,
		u.user?.name,
	]);
const rowKeys = (r: CompareReport, prefix: string) =>
	r.rows.map((x) => x.key).filter((key) => key.startsWith(prefix));

/** The EHP % the report gives a unit, from the loop or from its one Compare row. */
function ehpOf(r: CompareReport, unit: PairUnit | undefined): number {
	if (unit?.measuredBy === "loop") return unit.ehpPct;
	if (unit?.measuredBy !== "compare")
		throw new Error(`not measured: ${JSON.stringify(unit)}`);
	expect(unit.rowKeys).toHaveLength(1);
	const row = r.rows.find((x) => x.key === unit.rowKeys[0]);
	return row?.ehpPercent ?? Number.NaN;
}

describe("F7 pair as saved", () => {
	afterAll(shutdownReportHost);

	// Guide: charm limit 1, so only its Thawing charm counts. User: limit 3, Stone, Thawing and Dousing.
	test.fails("[R-07-same-item] the guide's Thawing charm is compared with the user's Thawing charm, not the Stone one", async () => {
		const r = await fixtureReport("F7", "pinnacle-boss");
		const unit = charmUnits(r).find((u) =>
			holds(u.guide, "Experimenter's Thawing Charm of the Brewer"),
		);
		expect(unit?.user?.name).toContain("Nascent Hope");
	});
});

describe("the same charm or jewel in another slot", () => {
	let host: EngineHost;
	const { report, oracle } = itemBench(() => host);
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	/** The report's EHP % of `unit` is PoB's for the user's build turned into `changed`. */
	async function expectEhp(
		r: CompareReport,
		unit: PairUnit | undefined,
		user: string,
		changed: string,
	) {
		const expected = pct(
			await oracle(r, user, "ehp"),
			await oracle(r, changed, "ehp"),
		);
		expect(Math.abs(expected)).toBeGreaterThan(0.1);
		expect(Math.abs(ehpOf(r, unit) - expected)).toBeLessThan(TOL);
	}

	describe("identical items", () => {
		const guide = F4_GUIDE;
		const user = jewels(slots(F4_GUIDE, { "Charm 1": 17, "Charm 2": 8 }), 3, 1);

		test.fails("[R-07-same-item] two jewels without a radius exchanged give no unit and no row", async () => {
			const r = await report(guide, user, "none");
			expect(await oracle(r, user, "ehp")).toBe(await oracle(r, guide, "ehp"));
			expect(await oracle(r, user, "dps")).toBe(await oracle(r, guide, "dps"));
			expect(jewelUnits(r)).toEqual([]);
			expect(rowKeys(r, "jewel:")).toEqual([]);
		});

		test.fails("[R-07-same-item] two counted charms exchanged give no unit and no row", async () => {
			const r = await report(guide, user, "none");
			expect(charmUnits(r)).toEqual([]);
			expect(rowKeys(r, "slot:Charm")).toEqual([]);
		});
	});

	describe("what is left is paired by base type, then by slot order", () => {
		const user = jewels(
			slots(F4_GUIDE, { "Charm 1": STONE_LIFE_60, "Charm 2": DOUSING_ES_20 }),
			COLD,
			RED,
		);
		const guide = jewels(
			slots(F4_GUIDE, {
				"Charm 1": DOUSING_ES_35,
				"Charm 2": THAWING_LIFE_150,
			}),
			FIRE,
			FROST,
		);

		test.fails("[R-07-same-item] charms: each one is measured against the charm it is paired with", async () => {
			const r = await report(guide, user, "none");
			const units = charmUnits(r);
			expect(units).toHaveLength(2);
			const dousing = units.find((u) => holds(u.guide, "35% increased"));
			const thawing = units.find((u) => holds(u.guide, "+150 to maximum"));
			await expectEhp(
				r,
				dousing,
				user,
				slots(user, { "Charm 2": DOUSING_ES_35 }),
			);
			await expectEhp(
				r,
				thawing,
				user,
				slots(user, { "Charm 1": THAWING_LIFE_150 }),
			);
			expect(holds(dousing?.user, "20% increased")).toBe(true);
			expect(holds(thawing?.user, "+60 to maximum")).toBe(true);
		});

		test.fails("[R-07-same-item] jewels: each one is measured against the jewel it is paired with", async () => {
			const r = await report(guide, user, "none");
			const units = jewelUnits(r);
			expect(units).toHaveLength(2);
			const fire = units.find((u) => u.guide?.name === "Fire Eye");
			const frost = units.find((u) => u.guide?.name === "Frost Eye");
			await expectEhp(r, fire, user, jewels(user, COLD, FIRE));
			await expectEhp(r, frost, user, jewels(user, FROST, RED));
			expect(fire?.user?.name).toBe("Red Eye");
			expect(frost?.user?.name).toBe("Cold Eye");
		});
	});

	describe("with nothing left to replace, the item is an addition", () => {
		const user = jewels(
			slots(F4_GUIDE, { "Charm 1": STONE_LIFE_60, "Charm 2": 0, "Charm 3": 0 }),
			COLD,
			null,
		);
		const guide = jewels(
			slots(F4_GUIDE, {
				"Charm 1": DOUSING_ES_35,
				"Charm 2": STONE_LIFE_60,
				"Charm 3": 0,
			}),
			STORM,
			COLD,
		);

		test.fails("[R-07-same-item] charm: added in the free slot, the shared charm stays", async () => {
			const r = await report(guide, user, "none");
			const units = charmUnits(r);
			expect(units).toHaveLength(1);
			expect(units[0]?.user ?? null).toBeNull();
			await expectEhp(
				r,
				units[0],
				user,
				slots(user, { "Charm 2": DOUSING_ES_35 }),
			);
		});

		test.fails("[R-07-same-item] jewel: added in the free socket, the shared jewel stays", async () => {
			const r = await report(guide, user, "none");
			const units = jewelUnits(r);
			expect(units).toHaveLength(1);
			expect(units[0]?.user ?? null).toBeNull();
			await expectEhp(r, units[0], user, jewels(user, COLD, STORM));
		});
	});

	describe("where the position changes what PoB counts", () => {
		test("[R-07] control: a charm past the limit on one side only is still a difference, with its number", async () => {
			// F6 guide: charm limit 2, three charms: 28 Stone, 1 Thawing, 41 Dousing.
			const f6 = xmlOf("F6/guide.txt");
			const order = (a: number, b: number, c: number) =>
				slots(f6, { "Charm 1": a, "Charm 2": b, "Charm 3": c });
			const guide = order(28, 1, 41);
			const user = order(41, 1, 28);
			const r = await report(guide, user, "none");
			const stone = charmUnits(r).find((u) =>
				holds(u.guide, "Experimenter's Stone Charm"),
			);
			expect(holds(stone?.user, "Dousing Charm")).toBe(true);
			await expectEhp(r, stone, user, guide);
		});

		// F7 guide: The Adorned (corrupted rares in normal sockets count more), Voices' sinister sockets, charm limit 1.
		const f7 = slots(socket(xmlOf("F7/guide.txt"), 23960, null), {
			"Charm 1": 20,
			"Charm 2": 15,
			"Charm 3": 19,
		});
		const f7Guide = socket(socket(f7, 48768, 9), 26178, 5);
		const f7User = slots(socket(socket(f7, 48768, 5), 26178, 9), {
			"Charm 2": 19,
			"Charm 3": 15,
		});

		test("[R-07] control: jewels exchanged between a normal and a sinister socket are still a difference", async () => {
			const r = await report(f7Guide, f7User, "none");
			expect(await oracle(r, f7User, "dps")).not.toBe(
				await oracle(r, f7Guide, "dps"),
			);
			expect(jewelsBySocket(r)).toEqual([
				[26178, "Kraken Glimmer", "Vivid Splinter"],
				[48768, "Vivid Splinter", "Kraken Glimmer"],
			]);
		});

		test.fails("[R-07-same-item] charms past the limit on both sides exchanged give no unit and no row", async () => {
			const r = await report(f7Guide, f7User, "none");
			expect(charmUnits(r)).toEqual([]);
			expect(rowKeys(r, "slot:Charm")).toEqual([]);
		});

		test("[R-07] control: jewels exchanged between a normal socket and the Lich's phylactery are still a difference", async () => {
			// F4 guide as a Lich (17788 = Crystalline Phylactery) with two normal sockets, one holding The Adorned.
			const nodes =
				"54447,44871,56216,9485,60685,1826,39037,11672,40783,15358,10320,14548,3443,55180,28544,4739,22419,18407,47555,53697,3041,19240,46358,30979,44733,57373,38300,39716,31326,25970,59,2516,2877,2995,8611,17788,20772,23352,23710,26085,28431,33141,33570,36696,39241,51142,58751,58932,62797";
			const f7Items = xmlOf("F7/guide.txt");
			const from = (id: number, as: number) =>
				(
					new RegExp(`<Item id="${id}">[\\s\\S]*?</Item>`).exec(f7Items)?.[0] ??
					""
				).replace(`id="${id}"`, `id="${as}"`);
			let lich = addItems(F4_GUIDE, from(3, 971) + from(5, 972) + from(9, 973));
			for (const [a, b] of [
				[/ascendClassId="\d+"/, 'ascendClassId="3"'],
				[/ascendancyInternalId="[^"]*"/, 'ascendancyInternalId="Witch3"'],
				[/ classId="\d+"/, ' classId="1"'],
				[/classInternalId="\d+"/, 'classInternalId="1"'],
				['className="Druid"', 'className="Witch"'],
				['ascendClassName="Oracle"', 'ascendClassName="Lich"'],
				[/(?<=<Spec [^>]*nodes=")[^"]*/, nodes],
				[/<WeaponSet1 nodes="[^"]*"\/>/, ""],
				[/<WeaponSet2 nodes="[^"]*"\/>/, ""],
				[/<Sockets>[\s\S]*?<\/Sockets>/, "<Sockets></Sockets>"],
			] as const)
				lich = edit(lich, a, b);
			lich = socket(lich, 25970, 971);
			const guide = socket(socket(lich, 17788, 972), 28544, 973);
			const user = socket(socket(lich, 17788, 973), 28544, 972);
			const r = await report(guide, user, "none");
			expect(await oracle(r, user, "dps")).not.toBe(
				await oracle(r, guide, "dps"),
			);
			expect(jewelsBySocket(r)).toEqual([
				[17788, "Kraken Glimmer", "Vivid Splinter"],
				[28544, "Vivid Splinter", "Kraken Glimmer"],
			]);
		});
	});
});
