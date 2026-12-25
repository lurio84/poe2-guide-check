import { describe, expect, test } from "vitest";
import { GIVES_WAY } from "../../src/mcp/give-way.ts";
import {
	type DroppedCounts,
	SUMMARY_BUDGET,
	type SummarizableReport,
	type SummarizableUnit,
	type SummarizeOptions,
	summarize,
} from "../../src/mcp/summary.ts";

// R-12-budget (spec/R-12.md): a summary never fails for its size; what goes first is a fixed order.

const mainSkill = {
	group: 1,
	gem: "Spark",
	CombinedDPS: 1,
	FullDPS: 0,
	TotalDPS: 1,
};
const row = (key: string, dpsPercent: number, over = {}) => ({
	key,
	category: "Support gem",
	name: `Name of ${key}`,
	dps: 1,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: dpsPercent === 0,
	...over,
});
const NAMED = ["support:top", "support:mine", "support:check"];
/** Alternating signs, so that the size of a change and its place in `rows` differ. */
const ROWS = Array.from({ length: 30 }, (_, i) =>
	row(`support:${i}`, (i + 1) * (i % 2 ? 1 : -1), { flags: ["kept"] }),
);
/** Passives without a name that nobody measured. */
const UNNAMED = 12;
const units: SummarizableUnit[] = [
	...Array.from({ length: UNNAMED }, () => ({
		kind: "tree",
		op: "add",
		target: null,
		measuredBy: "none" as const,
	})),
	{ kind: "ascendancy", op: "add", name: "Climax", measuredBy: "none" },
	{ kind: "gem-level", name: "Spark", measuredBy: "loop", dpsPct: 0.1 },
	{ kind: "support", name: "Zenith", measuredBy: "loop", dpsPct: 2 },
	{ kind: "support", name: "Nadir", measuredBy: "loop", dpsPct: -9 },
	...Array.from({ length: 6 }, (_, i) => ({
		kind: "attribute",
		op: "add",
		name: `Stat ${i}`,
		measuredBy: "none" as const,
	})),
];
const report: SummarizableReport = {
	basis: {
		config: "each build's own active set",
		preset: "none",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: { guide: mainSkill, user: mainSkill },
	dpsComparable: true,
	config: Array.from({ length: 5 }, (_, i) => ({
		key: `option${i}`,
		label: `Option ${i}`,
		guide: true,
		user: false,
		setBy: "guide" as const,
		same: false,
	})),
	units,
	rows: [
		...NAMED.map((k) => row(k, 0.1)),
		...ROWS,
		...Array.from({ length: 9 }, (_, i) => row(`node:${i}`, 0)),
	],
	unmappedRows: ["odd:1", "odd:2"],
};
const said = (key: string, source: "compare" | "loop" = "compare") => ({
	source,
	key,
	name: `Name of ${key}`,
	dpsPercent: 1,
	ehpPercent: 0,
	flags: [`flag of ${key}`],
	condition: { verdict: `condition of ${key}` },
	uncounted: `not counted in ${key}`,
	unitIndexes: [13],
});
const options: SummarizeOptions = {
	mdPath: "/tmp/r.md",
	htmlPath: "/tmp/r.html",
	notice: "notice",
	limitsNote: "limits",
	versionWarnings: ["version"],
	headlines: {
		top: ["loop:spark", NAMED[0] as string],
		keepYours: [NAMED[1] as string],
		configChecks: [NAMED[2] as string],
	},
	spiritWarnings: [`Your Spirit is over. ${"x".repeat(100)}`],
	ranked: [
		said("loop:spark", "loop"),
		...[...NAMED, ...ROWS.map((r) => r.key)].map((k) => said(k)),
	],
};
type Summary = {
	rows: { key: string; flags?: string[]; condition?: string }[];
	units: { id: string }[];
	unnamedPassives?: object[];
	loopRows?: { key: string }[];
	itemMods?: object;
	dropped: DroppedCounts & Record<string, number>;
};
const at = (budget: number, over: Partial<SummarizeOptions> = {}) => {
	const text = summarize(report, "/tmp/r.json", {
		...options,
		...over,
		budget,
	});
	return { text, out: JSON.parse(text) as Summary };
};
const whole = at(1e6);
const countsOf = (dropped: DroppedCounts) =>
	Object.keys(dropped).filter((k) => k !== "itemModSlots");

describe("[R-12] a summary over the budget", () => {
	test("[R-12] at any budget it fits, and what is left out follows the order", () => {
		const order = [...new Set(GIVES_WAY.map((s) => s.count))];
		const seen = new Set<string>();
		let before = 0;
		for (let budget = whole.text.length; budget > 0; budget -= 40) {
			const { text, out } = at(budget);
			if (out.dropped.allButTheReport) break;
			expect(text.length).toBeLessThanOrEqual(budget);
			const names = countsOf(out.dropped);
			for (const name of names) seen.add(name);
			// dropped lists the steps in the order they were used
			expect(names).toEqual(
				[...names].sort(
					(a, b) => order.indexOf(a as never) - order.indexOf(b as never),
				),
			);
			expect(names.length).toBeGreaterThanOrEqual(before);
			before = names.length;
		}
		expect([...seen]).toEqual(
			order.filter(
				(n) =>
					![
						"rowGrantedBy",
						"unrankedRows",
						"unrecognised",
						"partialGuide",
					].includes(n),
			),
		);
	});

	test("[R-12] the report's flags go first, from the smallest change, and never from a headline row", () => {
		let budget = whole.text.length;
		while (!at(budget).out.dropped.rowFlags) budget -= 20;
		const { out } = at(budget - 60);
		expect(countsOf(out.dropped)).toEqual(["rowFlags"]);
		const lost = out.rows
			.filter((r) => r.flags?.join() === "kept")
			.map((r) => r.key);
		expect(lost).toHaveLength(out.dropped.rowFlags ?? 0);
		expect(new Set(lost)).toEqual(
			new Set(ROWS.slice(0, lost.length).map((r) => r.key)),
		);
		// the comparison's own flags are not the report's to lose
		for (const r of out.rows.filter((x) => lost.includes(x.key)))
			expect(r.flags).toEqual(["kept"]);
	});

	test("[R-12] what a headline names is the last to go, and nothing goes uncounted", () => {
		let budget = whole.text.length;
		while (!at(budget).out.dropped.loopRows) budget -= 20;
		const { out } = at(budget + 20);
		expect(out.dropped.loopRows).toBeUndefined();
		expect(out.rows.map((r) => r.key).sort()).toEqual([...NAMED].sort());
		for (const r of out.rows) expect(r.condition).toBe(`condition of ${r.key}`);
		expect(out.loopRows?.map((r) => r.key)).toEqual(["loop:spark"]);
		expect(out.units.map((u) => u.id)).toEqual(["gem-level:Spark"]);
		expect(out.dropped).toMatchObject({
			rows: ROWS.length,
			units: units.length - UNNAMED - 1,
			zeroRows: 9,
			config: 5,
		});
	});

	test("[R-12] a passive nobody measured and that has no name is a count, and the count stays", () => {
		const names = (n: number) => {
			let budget = whole.text.length;
			while ((at(budget).out.dropped.units ?? 0) < n) budget -= 10;
			const { units: left, unnamedPassives } = at(budget).out;
			expect(unnamedPassives).toEqual([{ op: "add", passives: UNNAMED }]);
			return left.map((u) => u.id);
		};
		expect(whole.out.units).toHaveLength(units.length - UNNAMED);
		expect(names(1)).not.toContain("attribute:Stat 5");
		expect(names(1)).toContain("ascendancy:Climax");
		expect(names(1).filter((id) => id.startsWith("tree:"))).toEqual([]);
		// then the measured ones, the smallest change first
		expect(names(8)).not.toContain("support:Zenith");
		expect(names(8)).toContain("support:Nadir");
	});

	test("[R-12] with no room at all it still says where the report is", () => {
		const { out } = at(10);
		expect(out).toEqual({
			dpsStat: "CombinedDPS",
			path: "/tmp/r.json",
			mdPath: "/tmp/r.md",
			htmlPath: "/tmp/r.html",
			notice: "notice",
			limitsNote: "limits",
			dropped: expect.objectContaining({ allButTheReport: true }),
		});
	});

	test("[R-12] thousands of long flags do not push the numbers out", () => {
		const { text, out } = at(SUMMARY_BUDGET, {
			ranked: (options.ranked ?? []).map((e) => ({
				...e,
				flags: Array.from({ length: 40 }, (_, i) => `${i} ${"x".repeat(300)}`),
			})),
			headlines: { top: [], keepYours: [], configChecks: [] },
		});
		expect(text.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
		expect(countsOf(out.dropped)).toEqual(["rowFlags"]);
		expect(out.rows).toHaveLength(ROWS.length + NAMED.length);
	});
});

describe("[R-12] item slots and the shorter forms of the units", () => {
	/** An item in `slot` with four mods on the guide's side only. */
	const item = (slot: string, mod = `to ${slot}`): SummarizableUnit => ({
		kind: "item",
		slot,
		measuredBy: "compare",
		rowKeys: [`item:${slot}`],
		guide: {
			name: `Guide ${slot}`,
			text: [
				"Rarity: RARE",
				`Guide ${slot}`,
				"Iron Circlet",
				...[10, 20, 30, 40].map((n) => `+${n} ${mod}`),
			].join("\n"),
		},
		user: null,
	});
	const notMeasured = Array.from({ length: 5 }, (_, i) => ({
		kind: "attribute",
		op: "add",
		name: `Stat ${i}`,
		measuredBy: "none" as const,
		reason: "other",
		note: "not evaluated",
	}));
	type Compact = Record<string, unknown> & { id: string; measuredBy?: string };
	type WithSlots = { units: Compact[]; itemMods: object; dropped: object };
	const summaryOf = (items: SummarizableUnit[], budget: number) => {
		const text = summarize(
			{ ...report, units: [...items, ...notMeasured] },
			"/tmp/r.json",
			{ budget },
		);
		return { text, out: JSON.parse(text) as WithSlots };
	};
	/** A unit with what its shorter form leaves out put back, as spec/R-12.md part 5 says to read it. */
	const inFull = (unit: Compact): Compact => {
		const [kind, name] = unit.id.split(":") as [string, string];
		return {
			kind,
			...(kind === "item" ? { rowKeys: [unit.id] } : { name }),
			...(unit.measuredBy === undefined
				? { reason: "other", note: "not evaluated" }
				: {}),
			...unit,
		};
	};

	test("[R-12] the units are shortened before a slot is dropped, and nothing in them is lost", () => {
		const items = ["Helmet", "Gloves", "Boots"].map((slot) => item(slot));
		const full = summaryOf(items, 1e6);
		const { text, out } = summaryOf(items, full.text.length - 1);
		expect(text.length).toBeLessThan(full.text.length);
		expect(out.units).not.toEqual(full.out.units);
		expect(out.itemMods).toEqual(full.out.itemMods);
		expect(Object.keys(out.itemMods)).toHaveLength(3);
		expect(out.dropped).toEqual({ itemModSlots: 0 });
		expect(out.units.map(inFull)).toEqual(full.out.units);
	});

	test("[R-12] the units stay whole when shortening them leaves no room for one more slot", () => {
		const items = [item("Helmet", "x".repeat(220))];
		const full = summaryOf(items, 1e6);
		const { out } = summaryOf(items, full.text.length - 800);
		expect(out.itemMods).toEqual({});
		expect(out.dropped).toEqual({ itemModSlots: 1 });
		expect(out.units).toEqual(full.out.units);
	});
});
