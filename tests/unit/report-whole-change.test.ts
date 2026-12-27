import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import {
	headlinesOf,
	reportFactsOf,
	summarize,
} from "../../src/mcp/summary.ts";
import { rowDisplayFlags } from "../../src/report/render.ts";
import { rowVerdictText } from "../../src/report/row-verdict.ts";
import { field, remarks, render } from "../engine/_cards.ts";

// R-11-whole-change (spec/R-11.md): one ring alone is a loss, both together a gain. F7's figures by default.

type Pct = readonly [dps: number, ehp: number];
type Need = { needs: object[] };
const STR: Need = {
	needs: [{ what: "Str", need: 85, have: 60, piece: "support gems" }],
};

const row = (key: string, [dpsPercent, ehpPercent]: Pct, more = {}): Row => ({
	key,
	category: "Item",
	name: `${key} row`,
	dps: 0,
	dpsPercent,
	ehp: 0,
	ehpPercent,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
	...more,
});

const item = (name: string) => ({
	name,
	rarity: "RARE",
	text: `Rarity: RARE\n${name}\nBreach Ring\nImplicits: 0`,
});

const ring = (slot: string, user: string, guide: string, whole: object) => ({
	kind: "item",
	slot,
	user: item(user),
	guide: item(guide),
	sameName: false,
	measuredBy: "loop",
	setKey: "slotset:Ring 1+Ring 2",
	rowKeys: ["slot:Ring 1", "slot:Ring 2"],
	...whole,
});

const report = (rows: Row[], units: object[]) =>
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
	}) as unknown as CompareReport;

const rings = (
	one: Pct,
	two: Pct,
	[dpsPct, ehpPct]: Pct,
	{
		more = [],
		need = {},
		oneNeeds = {},
	}: { more?: Row[]; need?: object; oneNeeds?: object } = {},
) => {
	const whole = { dpsPct, ehpPct, ...need };
	return report(
		[row("slot:Ring 1", one, oneNeeds), row("slot:Ring 2", two), ...more],
		[
			ring("Ring 1", "Andvarius", "Apocalypse Twirl", whole),
			ring("Ring 2", "Hate Band", "Kalandra's Touch", whole),
		],
	);
};

const KEY =
	"loop:item set in Ring 1, Ring 2: Andvarius -> Apocalypse Twirl, Hate Band -> Kalandra's Touch";
const keys = (list: readonly { key: string }[] | undefined) =>
	(list ?? []).map((e) => e.key);
const F7 = [
	[18.5, 0],
	[0, -48.6],
	[36.9, -10.9],
] as const;

describe("a ring that is a loss alone and a gain with the other (R-11-whole-change)", () => {
	test("[R-11] both rings are one card; neither ring has one, and both stay ranked with what to do instead", () => {
		const { full, md, card } = render(rings(...F7));
		expect(keys(full.topDifferences)).toEqual([KEY]);
		expect(keys(full.keepYours)).toEqual([]);
		expect(keys(full.rankedDifferences)).toEqual([
			"slot:Ring 2",
			KEY,
			"slot:Ring 1",
		]);
		const both = card(KEY);
		expect(both.md[0]).toBe("Both rings (Ring 1 + Ring 2)");
		expect(field(both, "Guide")).toBe("Apocalypse Twirl, Kalandra's Touch");
		expect(field(both, "You")).toBe("Andvarius, Hate Band");
		expect(field(both, "On your build")).toBe("DPS +36.9 %, EHP -10.9 %");
		expect(field(both, "Verdict")).toBe(
			"adopt the guide's version (trade-off: you lose 10.9 % EHP)",
		);
		const flag =
			"change both rings together instead (DPS +36.9 %, EHP -10.9 %)";
		expect(md).toContain(
			`| \`slot:Ring 2\` | slot:Ring 2 row | Item | +0.0 % | -48.6 % | ${flag} |`,
		);
		expect(md).toContain(
			`| \`slot:Ring 1\` | slot:Ring 1 row | Item | +18.5 % | +0.0 % | both rings together gain more (DPS +36.9 %, EHP -10.9 %) |`,
		);
		expect(md).toContain(
			"| loop | Both rings: Andvarius -> Apocalypse Twirl, Hate Band -> Kalandra's Touch | item | +36.9 % | -10.9 % |",
		);
		expect(md).not.toContain("this advice is only for");
	});

	test("[R-11] the panel of each ring says the same", () => {
		const { page } = render(rings(...F7));
		expect(
			page.split('"Do this instead: change both rings together"'),
		).toHaveLength(2);
		// Ring 1 is a gain alone too: "instead" next to its Adopt would contradict it.
		expect(
			page.split('"Better still: change both rings together"'),
		).toHaveLength(2);
		expect(page).not.toContain("this advice is only for");
	});

	test("[R-11] it competes like any other: three bigger gains leave it in Ranked differences only", () => {
		const more = ["Belt", "Boots", "Gloves"].map((s) =>
			row(`slot:${s}`, [50, 0]),
		);
		const { full } = render(rings(...F7, { more }));
		expect(keys(full.topDifferences)).toEqual(keys(more));
		expect(keys(full.keepYours)).toEqual([]);
		expect(keys(full.rankedDifferences)).toContain(KEY);
	});

	test("[R-11] one the player cannot make yet waits below the cards, and the ring they can change keeps its card", () => {
		const { full, md } = render(rings(...F7, { need: STR }));
		expect(keys(full.topDifferences)[0]).toBe("slot:Ring 1");
		expect(keys(full.keepYours)).toEqual([]);
		const more = ["Belt", "Boots"].map((s) => row(`slot:${s}`, [20, 0]));
		const three = render(rings(...F7, { need: STR, more }));
		expect(keys(three.full.topDifferences)).not.toContain(KEY);
		expect(three.md).toContain("Not shown above: Both rings: Andvarius");
		expect(md).toContain("you would be 25 Str short");
	});

	test("[R-11] when both need the same, only both rings wait", () => {
		const { full } = render(rings(...F7, { need: STR, oneNeeds: STR }));
		expect(keys(full.topDifferences)).toEqual([KEY]);
	});

	test("[R-11] a ring that alone gains more than both keeps its card, and the reader is told so", () => {
		const { full, md } = render(rings([15.4, 0], [-20.5, -13.5], [4.3, 0]));
		expect(keys(full.topDifferences)).toEqual(["slot:Ring 1"]);
		expect(keys(full.keepYours)).toEqual([]);
		const flags = (key: string) => {
			const e = full.rankedDifferences.find((x) => x.key === key);
			return e ? rowDisplayFlags(e, full.rankedDifferences) : [];
		};
		expect(flags("slot:Ring 2")).toEqual([
			"changing Ring 1 alone gains more than both rings together",
		]);
		expect(flags(KEY)).toContain("changing Ring 1 alone gains more");
		expect(flags("slot:Ring 1")).toEqual([]);
		expect(md).not.toContain("instead");
	});

	test("[R-11-whole-change] on a tie of the bigger number, as printed, the other one decides; a full tie goes to the one ring", () => {
		const outcome = (one: Pct, whole: Pct) => {
			const { full } = render(rings(one, [-20, 0], whole));
			const flags = full.rankedDifferences.find(
				(e) => e.key === "slot:Ring 2",
			)?.flags;
			return [keys(full.topDifferences), flags?.join()];
		};
		expect(outcome([-0.14, 4.33], [-1.93, 4.28])).toEqual([
			["slot:Ring 1"],
			"changing Ring 1 alone does better than both rings together",
		]);
		expect(outcome([0.01, 4.3], [0.04, 4.3])).toEqual([
			["slot:Ring 1"],
			"changing Ring 1 alone gains as much as both rings together",
		]);
		expect(outcome([-1.93, 4.3], [-0.14, 4.3])).toEqual([
			[KEY],
			"change both rings together instead (DPS -0.1 %, EHP +4.3 %)",
		]);
	});

	test("[R-12] the MCP summary: the change is in `top` with its numbers, and the rings carry the flag", () => {
		const { full } = render(rings(...F7));
		const s = JSON.parse(
			summarize(rings(...F7), "r.json", {
				headlines: headlinesOf(full),
				...reportFactsOf(full),
			}),
		);
		expect(s.top).toEqual([KEY]);
		expect(s.keepYours).toEqual([]);
		expect(s.loopRows).toMatchObject([
			{ key: KEY, dpsPct: 36.9, ehpPct: -10.9, verdict: "adopt" },
		]);
		expect(
			Object.fromEntries(
				s.rows.map((r: { key: string; flags: string[] }) => [r.key, r.flags]),
			),
		).toEqual({
			"slot:Ring 1": [
				"both rings together gain more (DPS +36.9 %, EHP -10.9 %)",
			],
			"slot:Ring 2": [
				"change both rings together instead (DPS +36.9 %, EHP -10.9 %)",
			],
		});
	});

	const rowOf = (out: ReturnType<typeof render>, key: string) => {
		const e = out.full.rankedDifferences.find((x) => x.key === key);
		return {
			flags: e?.flags,
			panel: e?.instead,
			verdict: e && rowVerdictText(e),
		};
	};

	test("[R-11] when both rings depend on the fight, each ring says so", () => {
		const compare = rings(...F7);
		Object.assign(compare, {
			cardChecks: [
				{
					source: "loop",
					key: KEY,
					conditions: [
						{
							option: "conditionEnemyChilled",
							label: "Is the enemy Chilled?",
							on: false,
							dpsPercent: -12,
						},
					],
				},
			],
		});
		const out = render(compare);
		expect(out.card(KEY).entry.verdict).toBe("depends");
		expect(rowOf(out, "slot:Ring 1")).toEqual({
			flags: [
				"both rings together gain more, but that depends on the fight (DPS +36.9 %, EHP -10.9 %)",
			],
			panel:
				"Better still, but it depends on the fight: change both rings together",
			verdict: "Adopt",
		});
		expect(rowOf(out, "slot:Ring 2")).toEqual({
			flags: [
				"change both rings together instead, but that depends on the fight (DPS +36.9 %, EHP -10.9 %)",
			],
			panel:
				"Do this instead, but it depends on the fight: change both rings together",
			verdict: "Not alone (change both rings, but it depends on the fight)",
		});
	});

	test("[R-11] a ring that shows more than both, but cannot be used yet, is not told that both gain more", () => {
		const out = render(
			rings([40, 0], [0, -48.6], [36.9, -10.9], { oneNeeds: STR }),
		);
		expect(keys(out.full.topDifferences)).toEqual([KEY]);
		expect(rowOf(out, "slot:Ring 1").flags).toEqual([
			"you would be 25 Str short (support gems need 85)",
			"both rings together: DPS +36.9 %, EHP -10.9 %",
		]);
		expect(rowOf(out, "slot:Ring 1").panel).toBeUndefined();
	});
});

describe("both rings in every other case stay folded (R-11g)", () => {
	const folded = (...pcts: readonly [Pct, Pct, Pct]) => {
		const { full, md } = render(rings(...pcts));
		expect(keys(full.rankedDifferences)).not.toContain(KEY);
		expect(md).toContain("loop: item set in Ring 1, Ring 2");
		return full;
	};

	test("[R-11g] both losses, and both rings a loss too", () => {
		const full = folded([-8.7, -61.9], [0.4, -22.7], [-4.2, -58.2]);
		expect(keys(full.keepYours)).toHaveLength(2);
	});

	test("[R-11g] every ring a gain, with both rings a gain or a loss", () => {
		folded([10, 0], [5, 0], [15, 0]);
		folded([10, 0], [5, 0], [-2, 0]);
	});
});

describe("a support swap (R-11-whole-change)", () => {
	const gem = (name: string) => ({
		skillId: name,
		name,
		support: true,
		enabled: true,
		level: 1,
		corruptLevel: 0,
		quality: 0,
	});
	const support = (op: "add" | "remove", name: string, dpsPct: number) => ({
		kind: "support",
		op,
		groupKey: "CometPlayer",
		groupOccurrence: 1,
		gemKey: name,
		name,
		occurrence: 1,
		guide: op === "add" ? gem(name) : null,
		user: op === "remove" ? gem(name) : null,
		measuredBy: "loop",
		dpsPct,
		ehpPct: 0,
		setKey: "gem-set-swap:2",
		rowKeys: ["support:3:Heft", "support:3:Rage"],
	});
	const swap = (heft: number, rage: number, whole: number) =>
		render(
			report(
				[row("support:3:Heft", [heft, 0]), row("support:3:Rage", [rage, 0])],
				[
					support("remove", "Scattershot", whole),
					support("add", "Heft", whole),
					support("add", "Rage", whole),
				],
			),
		);
	const flagsOf = (out: ReturnType<typeof swap>, key: string) =>
		out.full.rankedDifferences.find((e) => e.key === key)?.flags;

	test("[R-11] a gem that is a loss alone and a gain in the swap is no card of yours", () => {
		const out = swap(-3.9, 2, 6.2);
		expect(keys(out.full.keepYours)).toEqual([]);
		expect(out.full.topDifferences).toHaveLength(1);
		expect(out.full.topDifferences[0]?.dpsPercent).toBe(6.2);
		expect(flagsOf(out, "support:3:Heft")).toEqual([
			"make the whole support swap instead (DPS +6.2 %, EHP +0.0 %)",
		]);
		expect(flagsOf(out, "support:3:Rage")).toEqual([
			"the whole support swap gains more (DPS +6.2 %, EHP +0.0 %)",
		]);
	});

	test("[R-11] when another gem alone gains more than the swap, that gem has the card", () => {
		const out = swap(-3.9, 10.5, 6.2);
		expect(keys(out.full.keepYours)).toEqual([]);
		expect(keys(out.full.topDifferences)).toEqual(["support:3:Rage"]);
		expect(flagsOf(out, "support:3:Heft")).toEqual([
			"adding Rage alone gains more than the whole support swap",
		]);
	});

	test("[R-11-card] a gain alone that the swap turns into a loss keeps its card and its limit", () => {
		const out = swap(20, 1, -5);
		expect(remarks(out.card("support:3:Heft")).join("\n")).toContain(
			"Careful: this advice is only for adding Heft alone; if you make the whole support swap, keep yours",
		);
	});
});

// A jewel that opens sockets (Voices) and the jewels for them: alone they share one place, together they all fit.

const REPLACES = { nodeId: 3, points: 0, replaces: "Fulgent Glisten" };
const SET_KEY =
	"loop:jewel set in sockets 1, 2, 3: +Glyph Prism, +Bramble Glisten, Fulgent Glisten -> Voices";

/** Glyph Prism (socket 1), Bramble Glisten (2) and Voices (3) in the set; Prism of Belief (4) is not. */
const jewels = (
	[glyph, bramble, voices]: readonly [Pct, Pct, Pct],
	[dpsPct, ehpPct]: Pct,
) => {
	const member = (nodeId: number, guide: string, user?: string) => ({
		kind: "jewel",
		nodeId,
		user: user ? item(user) : null,
		guide: item(guide),
		sameName: false,
		measuredBy: "loop",
		setKey: "jewelset:3",
		dpsPct,
		ehpPct,
	});
	const jewelRow = (nodeId: number, name: string, pct: Pct, place?: object) =>
		row(`jewel:${nodeId}`, pct, {
			name: `${name}, Sapphire, Socket`,
			...(place ? { place } : {}),
		});
	return report(
		[
			jewelRow(1, "Glyph Prism", glyph, REPLACES),
			jewelRow(2, "Bramble Glisten", bramble, REPLACES),
			jewelRow(3, "Voices", voices),
			jewelRow(4, "Prism of Belief", [1, 0], REPLACES),
		],
		[
			member(1, "Glyph Prism"),
			member(2, "Bramble Glisten"),
			member(3, "Voices", "Fulgent Glisten"),
			{
				kind: "jewel",
				nodeId: 4,
				user: null,
				guide: item("Prism of Belief"),
				sameName: false,
				measuredBy: "compare",
				rowKeys: ["jewel:4"],
				place: REPLACES,
			},
		],
	);
};

type PanelRow = {
	id: string;
	items: {
		user: { slot: string; only?: string; item: { name: string } | null }[];
	};
};

/** The Verdict and Flags columns of the jewel rows, by socket. */
const cells = (md: string): Record<string, (string | undefined)[]> =>
	Object.fromEntries(
		md
			.split("\n")
			.filter((l) => l.startsWith("| `jewel:"))
			.map((l) => l.slice(0, -2).split(" | "))
			.map((c) => [c[0]?.slice(9, -1), [c.at(-1), c.at(-2)]]),
	);
const FOUR = "Only one fits (4 jewels for one socket)";

describe("a jewel set (R-11-whole-change)", () => {
	const SET = [5, 4] as const;
	const F = "(DPS +5.0 %, EHP +4.0 %)";

	test("[R-11-whole-change] each jewel of an adopted set points to it, none says Only one fits or Keep yours", () => {
		const out = render(
			jewels(
				[
					[2, 0],
					[3, 0],
					[-4, 0],
				],
				SET,
			),
		);
		expect(cells(out.md)).toEqual({
			1: ["Adopt", `the whole jewel set gains more ${F}`],
			2: ["Adopt", `the whole jewel set gains more ${F}`],
			3: [
				"Not alone (use the whole jewel set)",
				`use the whole jewel set instead ${F}`,
			],
			// Not in the set: today's words.
			4: [FOUR, ""],
		});
		expect(keys(out.full.keepYours)).toEqual([]);
		expect(keys(out.full.topDifferences)).toEqual([SET_KEY, "jewel:4"]);
		expect(
			out.page.split('"Better still: use the whole jewel set"'),
		).toHaveLength(3);
		expect(out.page).toContain('"Do this instead: use the whole jewel set"');
		expect(out.page).toContain(
			'"Whole jewel set: DPS +5.0 %, EHP +4.0 %","Do this instead',
		);
	});

	test("[R-11-whole-change] so does a set of gains only: Only one fits denies it too", () => {
		const { md } = render(
			jewels(
				[
					[2, 0],
					[3, 0],
					[1, 0],
				],
				SET,
			),
		);
		expect(Object.values(cells(md)).map((c) => c[0])).toEqual([
			"Adopt",
			"Adopt",
			"Adopt",
			FOUR,
		]);
	});

	test("[R-11-whole-change] the panel of a jewel shows the one it replaces, not an empty socket", () => {
		const { page } = render(
			jewels(
				[
					[2, 0],
					[3, 0],
					[-4, 0],
				],
				SET,
			),
		);
		const data =
			/<script type="application\/json"[^>]*>(\{"storageKey".*?)<\/script>/s.exec(
				page,
			);
		const rows = (JSON.parse(data?.[1] ?? "{}") as { rows: PanelRow[] }).rows;
		const yours = (id: string) =>
			rows
				.find((r) => r.id === id)
				?.items.user.map((i) => [i.slot, i.only ?? i.item?.name ?? null]);
		for (const id of ["compare|jewel:1", "compare|jewel:2"])
			expect(yours(id)).toEqual([["Jewel socket 3", "Fulgent Glisten"]]);
		// In the set each has a socket of its own, so nothing goes from theirs.
		expect(yours(`loop|${SET_KEY}`)).toEqual([
			["Jewel socket 1", null],
			["Jewel socket 2", null],
			["Jewel socket 3", "Fulgent Glisten"],
		]);
	});

	test("[R-11-whole-change] a set that is no gain changes nothing", () => {
		const out = render(
			jewels(
				[
					[2, 0],
					[3, 0],
					[-4, 0],
				],
				[-5, 0],
			),
		);
		expect(cells(out.md)).toEqual({
			1: [FOUR, ""],
			2: [FOUR, ""],
			3: ["Keep yours", ""],
			4: [FOUR, ""],
		});
		expect(out.page).not.toContain("Whole jewel set");
	});

	test("[R-11-whole-change] a jewel that alone gains more than the set keeps its card and its words", () => {
		const out = render(
			jewels(
				[
					[9, 0],
					[3, 0],
					[-4, 0],
				],
				SET,
			),
		);
		expect(cells(out.md)).toEqual({
			1: [FOUR, ""],
			2: [FOUR, ""],
			3: [
				"Keep yours",
				"using Glyph Prism alone gains more than the whole jewel set",
			],
			4: [FOUR, ""],
		});
		expect(keys(out.full.topDifferences)).toEqual([
			"jewel:1",
			"jewel:2",
			"jewel:4",
		]);
	});
});
