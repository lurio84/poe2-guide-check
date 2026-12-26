import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { render } from "../engine/_cards.ts";

// R-11-placed-jewel (spec/R-11.md): a guide jewel measured in place of one of the player's reads as that swap.

type Place = { nodeId: number; points: number; replaces?: string };

const item = (name: string) => ({
	name,
	rarity: "UNIQUE",
	text: `Rarity: UNIQUE\n${name}\nDiamond`,
});

const jewel = (
	nodeId: number,
	guide: string | null,
	more: { user?: string; place?: Place } = {},
) => ({
	measured: guide !== null,
	unit: {
		kind: "jewel",
		nodeId,
		user: more.user ? item(more.user) : null,
		guide: guide ? item(guide) : null,
		sameName: false,
		...(guide
			? { measuredBy: "compare", rowKeys: [`jewel:${nodeId}`] }
			: { measuredBy: "none", reason: "other", note: "not evaluated" }),
		...(more.place ? { place: more.place } : {}),
	} as unknown as ClassifiedUnit,
	row: {
		key: `jewel:${nodeId}`,
		category: "Item",
		name: `${guide}, Diamond, Socket`,
		dps: 5,
		dpsPercent: 5,
		ehp: 0,
		ehpPercent: 0,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
		...(more.place ? { place: more.place } : {}),
	},
});

const report = (jewels: readonly ReturnType<typeof jewel>[]) =>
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
		units: jewels.map((j) => j.unit),
		rows: jewels.filter((j) => j.measured).map((j) => j.row),
		unmappedRows: [],
	}) as unknown as CompareReport;

/** The Checklist's jewel lines, without their figures. */
const lines = (...jewels: ReturnType<typeof jewel>[]) =>
	render(report(jewels))
		.md.split("\n")
		.filter((l) => l.startsWith("- jewel"))
		.map((l) => l.replace(/ — .*?EHP \+0\.0 %| — not measured .*?\)/, ""));

const well = (nodeId = 7): Place => ({
	nodeId,
	points: 0,
	replaces: "Heart of the Well",
});
const tried = (socket: number) =>
	`; you don't have the guide's socket ${socket}, so it was tried in place of that jewel`;

/** A jewel measured in a swap of several: only its own row says whose place it took alone. */
const swapped = (nodeId: number, name: string) => {
	const j = jewel(nodeId, name, { place: well() });
	Object.assign(j.unit, {
		place: undefined,
		rowKeys: undefined,
		measuredBy: "loop",
		dpsPct: 1,
		ehpPct: 0,
		setKey: "jewelset:2",
	});
	return j;
};

/** The Verdict column of the jewel rows, by socket. */
const verdicts = (...jewels: ReturnType<typeof jewel>[]) =>
	Object.fromEntries(
		render(report(jewels))
			.md.split("\n")
			.filter((l) => l.startsWith("| `jewel:"))
			.map((l) => l.split(" | "))
			.map((c) => [c[0]?.slice(9, -1), c.at(-1)?.replace(" |", "")]),
	);

describe("the row of a jewel that shares its place (R-11-row-verdict)", () => {
	const loss = (j: ReturnType<typeof jewel>) => {
		j.row.dpsPercent = -5;
		return j;
	};

	test("[R-11-row-verdict] several gains for one socket: none says Adopt alone, and all count", () => {
		expect(
			verdicts(
				jewel(1, "Prism of Belief", { place: well() }),
				jewel(2, "Voices", { place: well() }),
				loss(jewel(3, "Megalomaniac", { place: well() })),
				jewel(4, "Gale Wisdom"),
			),
		).toEqual({
			1: "Only one fits (3 jewels for one socket)",
			2: "Only one fits (3 jewels for one socket)",
			3: "Keep yours",
			4: "Adopt",
		});
	});

	test("[R-11-row-verdict] one that is also part of a swap of several counts, by its row's place", () => {
		const inSet = swapped(2, "Voices");
		const three = "Only one fits (3 jewels for one socket)";
		expect(
			verdicts(
				jewel(1, "Prism of Belief", { place: well() }),
				inSet,
				jewel(7, "Megalomaniac", { user: "Heart of the Well" }),
			),
		).toEqual({ 1: three, 2: three, 7: three });
	});

	test.each([0, 1])(
		"[R-11-row-verdict] not for an empty or a new socket (%i points): the next jewel can go to another",
		(points) => {
			const place = { nodeId: 9, points };
			expect(
				verdicts(
					jewel(1, "Voices", { place }),
					jewel(2, "Gale Wisdom", { place }),
				),
			).toEqual({ 1: "Adopt", 2: "Adopt" });
		},
	);

	test("[R-11-row-verdict] the only gain for a socket is still Adopt", () => {
		expect(
			verdicts(
				jewel(1, "Prism of Belief", { place: well() }),
				loss(jewel(2, "Voices", { place: well() })),
				jewel(3, "Gale Wisdom", { place: well(9) }),
			),
		).toEqual({ 1: "Adopt", 2: "Keep yours", 3: "Adopt" });
	});
});

describe("the Checklist line of a jewel tried in place of yours (R-11-placed-jewel)", () => {
	test("[R-11] it reads as the swap and says once why it was tried there", () => {
		expect(lines(jewel(15438, "Prism of Belief", { place: well() }))).toEqual([
			`- jewel (socket 15438): Heart of the Well -> Prism of Belief${tried(15438)}`,
		]);
	});

	test("[R-11] a jewel listed under another socket than the guide's own names the one the player lacks", () => {
		// S.pb pair: the guide's own socket, 32763, is the player's too, with a jewel that both builds have.
		const j = jewel(36130, "Prism of Belief", { place: well(32763) });
		Object.assign(j.unit, { guideNodeId: 32763 });
		expect(lines(j)).toEqual([
			`- jewel (socket 36130 / guide socket 32763): Heart of the Well -> Prism of Belief${tried(36130)}`,
		]);
	});

	test("[R-11] a jewel that takes the place of none keeps its line", () => {
		expect(
			lines(
				jewel(1, "Voices", { place: { nodeId: 9, points: 0 } }),
				jewel(2, "Megalomaniac", { place: { nodeId: 8, points: 4 } }),
				jewel(3, "Gale Wisdom"),
			),
		).toEqual([
			"- jewel (socket 1): empty -> Voices; in your empty socket",
			"- jewel (socket 2): empty -> Megalomaniac; 4 points to a new socket",
			"- jewel (socket 3): empty -> Gale Wisdom",
		]);
	});

	test("[R-11] of two lines for one jewel, the first says that only one of them fits there", () => {
		expect(
			lines(
				jewel(1, "Prism of Belief", { place: well() }),
				jewel(2, "Voices", { place: well() }),
			),
		).toEqual([
			`- jewel (socket 1): Heart of the Well -> Prism of Belief${tried(1)}; the line of Voices was tried in place of that same jewel too, and only one of the two fits there`,
			`- jewel (socket 2): Heart of the Well -> Voices${tried(2)}`,
		]);
	});

	test("[R-11] the guide's own jewel for that socket counts; one in another socket, or a socket the guide leaves empty, does not", () => {
		expect(
			lines(
				jewel(1, "Prism of Belief", { place: well() }),
				jewel(2, "Plague Star", { place: well(8) }),
				jewel(7, "Voices", { user: "Heart of the Well" }),
				jewel(3, "Blight Curio", { place: well() }),
				jewel(8, null, { user: "Heart of the Well" }),
			),
		).toEqual([
			`- jewel (socket 1): Heart of the Well -> Prism of Belief${tried(1)}; the lines of Voices and Blight Curio were tried in place of that same jewel too, and only one of the 3 fits there`,
			`- jewel (socket 2): Heart of the Well -> Plague Star${tried(2)}`,
			"- jewel (socket 7): Heart of the Well -> Voices",
			`- jewel (socket 3): Heart of the Well -> Blight Curio${tried(3)}`,
			"- jewel (socket 8): Heart of the Well -> empty",
		]);
	});

	test("[R-11] a first line for the guide's own socket names the jewel: nothing before it says which one", () => {
		expect(
			lines(
				jewel(7, "Voices", { user: "Heart of the Well" }),
				jewel(1, "Prism of Belief", { place: well() }),
			)[0],
		).toBe(
			"- jewel (socket 7): Heart of the Well -> Voices; the line of Prism of Belief was tried in place of Heart of the Well too, and only one of the two fits there",
		);
	});

	test("[R-11] one that is also part of a swap of several counts, by its row's place", () => {
		const first = lines(
			jewel(1, "Prism of Belief", { place: well() }),
			swapped(2, "Voices"),
			jewel(7, "Megalomaniac", { user: "Heart of the Well" }),
		)[0];
		expect(first).toContain(
			"; the lines of Voices and Megalomaniac were tried in place of that same jewel too, and only one of the 3 fits there",
		);
	});

	test("[R-11] the line of a swap of several never says that only one fits: together they all do", () => {
		const both = lines(
			swapped(2, "Voices"),
			jewel(1, "Prism of Belief", { place: well() }),
		);
		expect(both[0]).toMatch(/empty -> Voices/);
		expect(both[0]).not.toContain("fits there");
		expect(both[1]).toContain(
			"; the line of Voices was tried in place of that same jewel too, and only one of the two fits there",
		);
		expect(
			lines(swapped(2, "Voices"), swapped(3, "Megalomaniac")).join(),
		).not.toContain("fits there");
	});

	test("[R-11] a long list names three", () => {
		const names = ["A", "B", "C", "D", "E", "F"];
		expect(
			lines(...names.map((n, i) => jewel(i + 1, n, { place: well(50) })))[0],
		).toContain(
			"; the lines of B, C, D and 2 more were tried in place of that same jewel too, and only one of the 6 fits there",
		);
	});
});

describe("the same jewel in the other outputs (R-11-placed-jewel)", () => {
	const swap = jewel(15438, "Prism of Belief", { place: well() });

	test("[R-11] the HTML shows the player's jewel, not an empty socket", () => {
		const itemsOf = (...jewels: ReturnType<typeof jewel>[]) => {
			const { page } = render(report(jewels));
			const user = /"user":(\[\{"slot":"Jewel socket 7".*?\])\}/.exec(page);
			return user?.[1] ?? "";
		};
		const known = itemsOf(
			swap,
			jewel(7, "Voices", { user: "Heart of the Well" }),
		);
		expect(known).toContain('"name":"Heart of the Well"');
		// A jewel both builds have in that socket is no difference: the report has its name only.
		expect(itemsOf(swap)).toBe(
			'[{"slot":"Jewel socket 7","item":null,"only":"Heart of the Well"}]',
		);
	});

	test("[R-12] the MCP summary names the jewel it replaces instead of an empty side", () => {
		const { units } = JSON.parse(summarize(report([swap]), "r.json")) as {
			units: Record<string, unknown>[];
		};
		expect(units[0]).toMatchObject({ replaces: "Heart of the Well" });
		expect(units[0]).not.toHaveProperty("user");
	});
});
