import { describe, expect, test } from "vitest";
import {
	countCharmsOnce,
	tickedByCharm,
	withoutWorthless,
} from "../../src/compare/charm-places.ts";
import { classifyUnits } from "../../src/compare/classify.ts";
import { withoutReplacedRows } from "../../src/compare/loop-recovery.ts";
import { applyPartialGuide } from "../../src/compare/partial-guide.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	LoopResult,
	Row,
} from "../../src/compare/types.ts";
import type { ItemUnit } from "../../src/diff/items.ts";
import type { BuildFacts, ItemFact } from "../../src/diff/types.ts";
import { userFlagsFor } from "../../src/diff/weaponsets.ts";
import {
	headlinesOf,
	reportFactsOf,
	summarize,
} from "../../src/mcp/summary.ts";
import { failedChangesWarning } from "../../src/report/failed-changes.ts";
import { remarks, render } from "../engine/_cards.ts";

// R-08-charm-place (spec/R-08-usable.md) without the engine: which slot a left-over charm gets and what the report
// says. Which slots it is tried in: tests/unit/placement.test.ts; the numbers: tests/engine/charm-places.test.ts.

const FAILED = "Path of Building failed on this change";
const charm = (name: string, rarity = "MAGIC"): ItemFact => ({
	name,
	rarity,
	text: `Rarity: ${rarity}\n${name}\nCharm`,
});
const WORN = ["Stone One", "Ruby Two", "Topaz Three"].map((name, i) => ({
	slot: `Charm ${i + 1}`,
	item: charm(name),
}));

const leftOver = (slot: string, name: string, tryIn: string[]): ItemUnit => ({
	kind: "item",
	slot,
	user: null,
	guide: charm(name),
	sameName: false,
	unplaced: "no-free-charm-slot",
	tryIn,
});
const paired = (slot: string, name: string): ItemUnit => ({
	kind: "item",
	slot,
	user: WORN.find((w) => w.slot === slot)?.item ?? null,
	guide: charm(name),
	sameName: false,
});
const row = (key: string, name: string, dps: number, ehp = 0): Row => ({
	key,
	category: "Item",
	name,
	dps,
	dpsPercent: dps,
	ehp,
	ehpPercent: ehp,
	perPoint: null,
	ehpPerPoint: null,
	zero: dps === 0 && ehp === 0,
});
const result = (id: string, dpsPct: number, ehpPct = 0): LoopResult => ({
	id,
	dpsPct,
	ehpPct,
});
const inSlot = (n: number, of = "Charm 4") => `charm:${of} in Charm ${n}`;

function classify(
	units: ItemUnit[],
	loopResults?: LoopResult[],
	failed: string[] = [],
	rows: Row[] = [],
	tickedByCharm: [slot: string, keys: string[]][] = [],
) {
	return classifyUnits({
		units,
		rows,
		weaponSetMapping: "identity",
		userFlags: userFlagsFor("identity", false),
		guideGroups: [],
		userSlots: WORN,
		...(loopResults ? { loopResults } : {}),
		failedLoops: new Set(failed),
		tickedByCharm: new Map(tickedByCharm),
	});
}
const THREE = leftOver("Charm 4", "Gold Four", [
	"Charm 1",
	"Charm 2",
	"Charm 3",
]);

describe("a charm with no slot left (R-08-charm-place)", () => {
	test("[R-08-charm-place] it is tried once in place of each charm that counts", () => {
		const { units, loopRequests } = classify([THREE]);
		expect(loopRequests).toEqual(
			[1, 2, 3].map((n) => ({
				id: inSlot(n),
				kind: "item",
				slot: `Charm ${n}`,
				guideText: THREE.guide?.text,
			})),
		);
		expect(units[0]).toMatchObject({ slot: "Charm 4", measuredBy: "none" });
		expect(units[0]).not.toHaveProperty("tryIn");
	});

	test("[R-08-charm-place] the slot with the best DPS % + EHP % gives its number, and both are from that slot", () => {
		const { units, unitRequests } = classify(
			[THREE],
			[
				result(inSlot(1), 9, -8),
				result(inSlot(2), 3, 2),
				result(inSlot(3), -1, 5),
			],
		);
		expect(units).toEqual([
			{
				kind: "item",
				slot: "Charm 2",
				guideSlot: "Charm 4",
				user: WORN[1]?.item,
				guide: THREE.guide,
				sameName: false,
				place: { slot: "Charm 2", replaces: "Ruby Two" },
				measuredBy: "loop",
				dpsPct: 3,
				ehpPct: 2,
			},
		]);
		expect(unitRequests).toEqual([inSlot(2)]);
	});

	test("[R-08-charm-place] a loss in every slot is measured in the slot where it is smallest; a tie goes to the first", () => {
		const at = (...dps: number[]) => {
			const { units } = classify(
				[THREE],
				dps.map((d, i) => result(inSlot(i + 1), d)).reverse(),
			);
			const [u] = units;
			return u?.kind === "item" && u.measuredBy === "loop"
				? [u.slot, u.dpsPct]
				: undefined;
		};
		expect(at(-5, -2, -9)).toEqual(["Charm 2", -2]);
		expect(at(-2, -2, -2)).toEqual(["Charm 1", -2]);
		// An infinite DPS is no number to choose by (R-17t).
		expect(at(Number.NaN, 1, 0)).toEqual(["Charm 2", 1]);
	});

	test("[R-08-charm-place] the guide's own slot is named only when it is another one", () => {
		const own = leftOver("Charm 1", "Stone One", ["Charm 1"]);
		const { units } = classify([own], [result(inSlot(1, "Charm 1"), 1)]);
		expect(units[0]).toMatchObject({ slot: "Charm 1", sameName: true });
		expect(units[0]).not.toHaveProperty("guideSlot");
	});

	test("[R-08-charm-place] a try the engine failed on is left out alone; with none left the charm is not measured", () => {
		const lost = (n: number) => ({ id: inSlot(n), error: "x.lua:1: y" });
		const one = classify(
			[THREE],
			[result(inSlot(1), 1), result(inSlot(3), 2)],
			[inSlot(2)],
		).units;
		expect(one[0]).toMatchObject({ slot: "Charm 3", dpsPct: 2 });
		const marked = countCharmsOnce([lost(2)], one);
		expect(marked).toEqual([{ ...lost(2), oneTry: true }]);
		expect(failedChangesWarning(marked)).toBeUndefined();

		const none = classify(
			[THREE],
			[],
			[1, 2, 3].map((n) => inSlot(n)),
		).units;
		expect(none[0]).toMatchObject({
			slot: "Charm 4",
			unplaced: "no-free-charm-slot",
			measuredBy: "none",
			note: FAILED,
		});
		const all = countCharmsOnce([lost(1), lost(2), lost(3)], none);
		expect(all.map((f) => f.oneTry ?? false)).toEqual([false, true, true]);
		expect(failedChangesWarning(all)).toMatch(/^1 change could not/);
		// The guide's slot of the charm is not the player's: the row of the charm paired there stays.
		const rows = [row("slot:Charm 4", "Other", 5)];
		expect(withoutReplacedRows(rows, none)).toEqual(rows);
	});

	test("[R-08-charm-place] the charm that alone gives a condition the profile ticks goes only when there is no other", () => {
		const two: [string, string[]] = ["Charm 2", ["buffOnslaught"]];
		const place = (results: LoopResult[], failed: string[] = []) =>
			classify([THREE], results, failed, [], [two]).units[0];
		const all = [1, 2, 3].map((n) =>
			result(inSlot(n), [-6, 9, -4][n - 1] ?? 0),
		);
		// Charm 2 has the best number, which leaves out the Onslaught the player loses there.
		expect(place(all)).toMatchObject({ slot: "Charm 3", dpsPct: -4 });
		expect(place(all)).not.toHaveProperty("place.loses");
		const lost = [inSlot(1), inSlot(3)];
		expect(place([result(inSlot(2), 9)], lost)).toMatchObject({
			slot: "Charm 2",
			dpsPct: 9,
			place: { slot: "Charm 2", replaces: "Ruby Two", loses: two[1] },
		});
	});

	test("[R-08-charm-place] only a unique charm is read again without it, with a guide charm in its slot", async () => {
		const made: unknown[] = [];
		const mutations = {
			during: async <T>(m: unknown, fn: () => Promise<T>) => {
				made.push(m);
				return fn();
			},
			redo: async () => {},
		};
		const worn = (slot: string) =>
			slot === "Charm 1" ? charm("Magic One") : charm("Axe", "UNIQUE");
		const found = await tickedByCharm(
			[paired("Charm 1", "Silver Two"), THREE],
			worn,
			{ buffOnslaught: true, enemyIsBoss: "Pinnacle", multiplierRage: 30 },
			async () => ({ enemyIsBoss: "Pinnacle", multiplierRage: 25 }),
			mutations,
		);
		const text = charm("Gold Four").text;
		expect(made).toEqual(
			["Charm 2", "Charm 3"].map((slot) => ({ kind: "itemEquip", slot, text })),
		);
		// Rage is still there without it, only less.
		expect([...found]).toEqual([
			["Charm 2", ["buffOnslaught"]],
			["Charm 3", ["buffOnslaught"]],
		]);
		expect(
			await tickedByCharm(
				[paired("Charm 1", "X")],
				worn,
				{},
				async () => ({}),
				mutations,
			),
		).toEqual(new Map());
	});

	test("[R-08-charm-place] a condition the report measures at 0.0 % for DPS and EHP does not hold its charm", () => {
		const KEY = "buffOnslaught";
		const held = (
			rows: Row[],
			guide: Record<string, boolean | number> = {},
			{ stat = "CombinedDPS" as const, keys = [KEY] } = {} as {
				stat?: "CombinedDPS" | "none";
				keys?: string[];
			},
		) =>
			withoutWorthless(new Map([["Charm 2", keys]]), rows, guide, stat).has(
				"Charm 2",
			);
		const measured = (dps: number, ehp = 0) =>
			row(`config:${KEY}`, "Onslaught", dps, ehp);
		expect(held([measured(0)])).toBe(false);
		expect(held([measured(-0.04, 0.04)])).toBe(false);
		expect(held([measured(-0.06)])).toBe(true);
		expect(held([measured(0, -0.3)])).toBe(true);
		// Nothing measures the player without it: no row, a guide that has it too, a report without DPS, an unsure row.
		expect(held([])).toBe(true);
		expect(held([measured(0)], { [KEY]: 10 })).toBe(true);
		expect(held([measured(0)], {}, { stat: "none" })).toBe(true);
		expect(held([{ ...measured(0), ambiguous: true }])).toBe(true);
		// A charm that gives two is held by the one that counts, and one that could not be checked stays held.
		const other = row("config:multiplierRage", "Rage", -3);
		const two = { keys: [KEY, "multiplierRage"] };
		expect(held([measured(0), other], {}, two)).toBe(true);
		expect(held([measured(0)], {}, { keys: [] })).toBe(true);
	});

	test("[R-08-charm-place] the paired charm of the slot keeps its row, number and place", () => {
		const rows = [row("slot:Charm 2", "Silver Two, Charm 2", 4, 1)];
		const pair = paired("Charm 2", "Silver Two");
		const alone = classify([pair], [], [], rows);
		const both = classify([pair, THREE], [result(inSlot(2), 9)], [], rows);
		expect(both.units[0]).toEqual(alone.units[0]);
		expect(both.unmappedRows).toEqual(alone.unmappedRows);
	});

	test("[R-08-charm-place] in a .build guide it is judged by its own item, not by the one paired in that slot", () => {
		const facts = (item: ItemFact) =>
			({
				items: { slots: [{ slot: "Charm 2", item }], jewels: [] },
				skills: { groups: [] },
				tree: { nodes: [] },
			}) as unknown as BuildFacts;
		const partial = (guide: ItemFact, inThatSlot: ItemFact) => {
			const { units } = classify([{ ...THREE, guide }], [result(inSlot(2), 9)]);
			return applyPartialGuide({
				weaponSetMapping: "identity",
				units,
				rows: [],
				guideXml: "<PathOfBuilding2/>",
				guideFacts: facts(inThatSlot),
				userFacts: facts(charm("Ruby Two")),
			}).units[0];
		};
		const unique = charm("For Utopia", "UNIQUE");
		expect(partial(charm("Gold Four"), unique)).toMatchObject({
			measuredBy: "loop",
			dpsPct: 9,
			ehpNotMeasured: true,
		});
		const unmeasured = partial(unique, charm("Gold Four"));
		expect(unmeasured).toMatchObject({ reason: "partial-guide" });
		expect(unmeasured).not.toHaveProperty("place");
	});
});

describe("the report of a charm in place of another (R-08-charm-place)", () => {
	const report = (
		units: ClassifiedUnit[],
		rows: Row[],
		more: Partial<CompareReport> = {},
	) =>
		({
			basis: {
				config: "each build's own active set",
				preset: "pinnacle-boss",
				configSetId: { guide: "1", user: "1" },
			},
			dpsStat: "CombinedDPS",
			weaponSetMapping: "identity",
			mainSkill: {
				guide: { group: 1, gem: "X", CombinedDPS: 2, FullDPS: 0, TotalDPS: 2 },
				user: { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 },
			},
			dpsComparable: true,
			config: [],
			units,
			rows,
			unmappedRows: [],
			...more,
		}) as unknown as CompareReport;
	const KEY = "loop:item (Charm 2 / guide Charm 4): Ruby Two -> Gold Four";
	const NAME = "Gold Four, Charm 2 (guide: Charm 4) (replaces Ruby Two)";
	const placed = (dps: number, unit = THREE, n = 2): ClassifiedUnit =>
		classify([unit], [result(inSlot(n, unit.slot), dps)])
			.units[0] as ClassifiedUnit;

	test("[R-08-charm-place] its row, card and Checklist line say which charm it replaces", () => {
		const out = render(report([placed(9)], []));
		const card = out.card(KEY);
		expect(card.entry.name).toBe(NAME);
		expect(card.entry.detail).toMatchObject({
			label: "Charm 2 / guide Charm 4 (replaces Ruby Two)",
			guide: ["Gold Four"],
			user: ["Ruby Two"],
		});
		expect(out.md).toContain(
			"- item (Charm 2 / guide Charm 4): Ruby Two -> Gold Four — loop (DPS +9.0 %, EHP +0.0 %); replaces Ruby Two",
		);
		expect(out.page).not.toContain("all your charm slots are in use");
	});

	test("[R-08-charm-place] one that changes nothing is in the list of differences at 0 %, by the same name", () => {
		const { md, full } = render(report([placed(0)], []));
		expect(full.rankedDifferences).toEqual([]);
		expect(md).toContain(`- Items and jewels (1): ${NAME}`);
	});

	test("[R-08-charm-place] with no other place the report says which condition the number leaves out", () => {
		const said = (dps: number, guideHas: boolean, worth: number) => {
			const { units } = classify(
				[THREE],
				[result(inSlot(2), dps)],
				[],
				[],
				[["Charm 2", ["buffOnslaught"]]],
			);
			const on = {
				values: { buffOnslaught: true },
				rows: [
					{
						key: "buffOnslaught",
						class: 1,
						status: "enabled",
						source: "Onslaught from The Fall of the Axe",
					},
				],
			};
			const rows = guideHas
				? []
				: [
						{
							...row("config:buffOnslaught", "Do you have Onslaught?", worth),
							category: "Config",
						},
					];
			const out = render(
				report(units, rows, {
					realisticConfig: {
						guide: guideHas ? on : { values: {}, rows: [] },
						user: on,
						inBoth: [],
					} as unknown as CompareReport["realisticConfig"],
				}),
			);
			return dps === 0
				? out.md.includes(
						`${NAME} (without Onslaught, which you get from yours)`,
					)
				: remarks(out.card(KEY)).filter((l) => l.startsWith("Not counted"));
		};
		const NOT = "Not counted: Onslaught, which you get from yours";
		// The guide has it too: no row says what it is worth.
		expect(said(9, true, 0)).toEqual([NOT]);
		expect(said(0, true, 0)).toBe(true);
		// A row of its own says it.
		expect(said(9, false, -8)).toEqual([
			`${NOT}; see "Conditions and PoB settings"`,
		]);
		expect(said(0, false, -8)).toBe(true);
		// It is worth nothing to the player's skill.
		expect(said(9, false, 0)).toEqual([]);
		expect(said(0, false, 0)).toBe(false);
	});

	test("[R-11-path] of two charms measured in the same slot, the lower card says that only one fits", () => {
		const same = (of: string) =>
			`Same slot: the card of ${of} uses it too, so only one of the two fits there.`;
		const pair = (dps: number) => {
			const rows = [row("slot:Charm 2", "Silver Two, Charm 2", dps)];
			const { units } = classify(
				[paired("Charm 2", "Silver Two")],
				[],
				[],
				rows,
			);
			return { units, rows };
		};
		const said = (units: ClassifiedUnit[], rows: Row[], keys: string[]) => {
			const out = render(report(units, rows));
			return keys.map((k) =>
				remarks(out.card(k)).filter((l) => l.startsWith("Same ")),
			);
		};
		const PAIR = "slot:Charm 2";
		// A paired charm above a left-over one, and below it.
		const low = pair(5);
		expect(said([...low.units, placed(9)], low.rows, [KEY, PAIR])).toEqual([
			[],
			[same("Gold Four")],
		]);
		const high = pair(12);
		expect(said([...high.units, placed(9)], high.rows, [PAIR, KEY])).toEqual([
			[],
			[same("Silver Two")],
		]);
		// Two left-over ones; a loss, and another slot, say nothing.
		const five = leftOver("Charm 5", "Iron Five", ["Charm 2", "Charm 3"]);
		const FIVE = "loop:item (Charm 2 / guide Charm 5): Ruby Two -> Iron Five";
		expect(said([placed(9), placed(4, five)], [], [KEY, FIVE])).toEqual([
			[],
			[same("Gold Four")],
		]);
		expect(said([placed(9), placed(-4, five)], [], [KEY, FIVE])).toEqual([
			[],
			[],
		]);
		expect(
			said(
				[placed(9), placed(4, five, 3)],
				[],
				[KEY, "loop:item (Charm 3 / guide Charm 5): Topaz Three -> Iron Five"],
			),
		).toEqual([[], []]);
	});

	test("[R-08-charm-place] the card of the charm paired in that slot shows only its own two items", () => {
		const rows = [row("slot:Charm 2", "Silver Two, Charm 2", 5)];
		const { units } = classify([paired("Charm 2", "Silver Two")], [], [], rows);
		const { detail } = render(report([...units, placed(9)], rows)).card(
			"slot:Charm 2",
		).entry;
		expect(detail).toMatchObject({
			label: "Charm 2",
			guide: ["Silver Two"],
			user: ["Ruby Two"],
		});
	});

	test("[R-08-charm-place] the MCP summary names the player's slot, the guide's and the row", () => {
		const compare = report([placed(9)], []);
		const { full } = render(compare);
		const s = JSON.parse(
			summarize(compare, "r.md", {
				headlines: headlinesOf(full),
				...reportFactsOf(full),
			}),
		);
		expect(s.units).toEqual([
			expect.objectContaining({
				slot: "Charm 2",
				guideSlot: "Charm 4",
				guide: expect.objectContaining({ name: "Gold Four" }),
				user: expect.objectContaining({ name: "Ruby Two" }),
				dpsPct: 9,
			}),
		]);
		expect(s.loopRows).toEqual([expect.objectContaining({ name: NAME })]);
	});
});
