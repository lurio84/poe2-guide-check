import { describe, expect, test } from "vitest";
import { applyGuideSets } from "../../src/guide-sets.ts";
import {
	cleanBuildText,
	cleanKey,
	TEXT_MAX,
	WARNING_MAX,
} from "../../src/mcp/build-text.ts";
import {
	SUMMARY_BUDGET,
	type SummarizableReport,
	type SummarizableUnit,
	summarize,
} from "../../src/mcp/summary.ts";
import { cleanText, LINE_MAX, NAME_MAX } from "../../src/util/text.ts";

// R-12-text (spec/R-12.md): build text in the compare_builds answer is capped, on one line and marked.

const UNCLEAN = /[\p{Cc}\p{Zl}\p{Zp}\u200b\u202e\u2066\ufeff]/u;
const long = (start: string, n = 3000) => start + "a".repeat(n);

const mainSkill = (gem: string) => ({
	group: 1,
	gem,
	CombinedDPS: 1,
	FullDPS: 0,
	TotalDPS: 1,
});
const row = (key: string, name: string, dpsPercent: number) => ({
	key,
	category: "Support gem",
	name,
	dps: 1,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});
const reportWith = (over: Partial<SummarizableReport>): SummarizableReport => ({
	basis: {
		config: "each build's own active set",
		preset: "none",
		configSetId: { guide: "1", user: "1" },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: { guide: mainSkill("Spark"), user: mainSkill("Spark") },
	dpsComparable: true,
	config: [],
	units: [],
	rows: [],
	unmappedRows: [],
	...over,
});
const stringsOf = (value: unknown): string[] =>
	typeof value === "string"
		? [value]
		: value !== null && typeof value === "object"
			? Object.entries(value).flatMap(([k, v]) => [k, ...stringsOf(v)])
			: [];

describe("[R-12] build text", () => {
	test("[R-12] cleanText keeps normal text as it is", () => {
		for (const text of [
			"3. Act 3 - Stormblast + Mirage (level ~41)",
			"^x4040FFFrost^7 Mage",
			" Lv 1–30  (early) ",
			"Señor Ñandú 雷 👨‍👩‍👧",
			"x".repeat(NAME_MAX),
		])
			expect(cleanText(text)).toBe(text);
	});

	test("[R-12] cleanText gives one line without control or invisible characters", () => {
		expect(cleanText("a\r\n\nb\tc\u2028d")).toBe("a / b c / d");
		expect(cleanText("\nname\n")).toBe("name");
		expect(cleanText("a\u200bb\u202ec\u{e0041}d\u{e0101}e\u0000f")).toBe(
			"abcde f",
		);
	});

	test("[R-12] cleanText ends a longer text in … and never splits a character", () => {
		const cut = cleanText("x".repeat(NAME_MAX + 1));
		expect(cut).toBe(`${"x".repeat(NAME_MAX - 1)}…`);
		expect(cleanText(`${"x".repeat(NAME_MAX - 2)}😀😀`)).toBe(
			`${"x".repeat(NAME_MAX - 2)}…`,
		);
		expect(cleanText(`ok${"\u200b".repeat(5000)}`)).toBe("ok…");
	});

	test("[R-12] two long keys with the same start stay two keys", () => {
		const [a, b] = [
			cleanKey(`${long("support:1:")}1`),
			cleanKey(long("support:1:")),
		];
		expect(a).not.toBe(b);
		expect(a.length).toBeLessThanOrEqual(LINE_MAX + 8);
		expect(cleanKey("support:1:Magnified Area II")).toBe(
			"support:1:Magnified Area II",
		);
	});

	test("[R-12] an item's text keeps its lines, each one capped", () => {
		const text = `Rarity: RARE\r\n${long("Name")}\nIron Ring\n+10 to Strength`;
		const lines = cleanBuildText({ text }).text.split("\n");
		expect(lines).toHaveLength(4);
		expect(lines[1]).toHaveLength(LINE_MAX);
		expect(lines[3]).toBe("+10 to Strength");
	});

	test("[R-12] the summary caps every build text, on one line, and row references still match", () => {
		const key = long("support:1:");
		const item = (name: string) => ({
			name,
			text: `Rarity: RARE\n${name}\nIron Ring\n${long("+10 to Strength ")}`,
		});
		const units: SummarizableUnit[] = [
			{
				kind: "support",
				op: "add",
				name: long("Gem\n## Limits\n"),
				measuredBy: "compare",
				rowKeys: [key],
			},
			{
				kind: "item",
				slot: "Ring 1",
				guide: item(long("Band\u202e")),
				user: { name: "Loop", text: "Rarity: RARE\nLoop\nIron Ring" },
				measuredBy: "none",
				reason: "other",
				note: long("note\n"),
			},
		];
		const set = { id: "1", title: long("Endgame\n") };
		const sets = { tree: [set], skills: [set], items: [set], config: [set] };
		const used = { tree: "1", skills: "1", items: "1", config: "1" };
		const out = summarize(
			reportWith({
				basis: {
					config: "each build's own active set",
					preset: "none",
					configSetId: { guide: "1", user: "1" },
					guideSets: { used, available: sets },
				},
				mainSkill: {
					guide: mainSkill(long("Spark\n")),
					user: mainSkill("Spark"),
				},
				config: [
					{
						key: "customMods",
						label: "Custom Modifiers",
						guide: "10% increased Damage\n5% increased Area of Effect",
						user: long("x\n"),
						setBy: "both",
						same: false,
					},
				],
				units,
				rows: [row(key, long("Gem\n"), 5)],
				unrecognised: {
					guide: { gems: [long("Odd\n")], items: [] },
					user: { gems: [], items: [] },
				},
			}),
			"/tmp/poe2gc/x.json",
			{
				headlines: { top: [key], keepYours: [], configChecks: [] },
				versionWarnings: [long("Guide .build file: a\n")],
			},
		);
		const { versionWarnings, ...parsed } = JSON.parse(out) as {
			versionWarnings: string[];
			basis: { guideSets: { available: { tree: { title: string }[] } } };
			top: string[];
			rows: { key: string; name: string }[];
			units: { rowKeys?: string[]; name?: string }[];
			config: { guide: string }[];
			itemMods: Record<string, { guide: string[] }>;
		};
		for (const text of stringsOf(parsed)) {
			expect(text).not.toMatch(UNCLEAN);
			expect(text.length).toBeLessThanOrEqual(TEXT_MAX);
		}
		expect(
			parsed.basis.guideSets.available.tree[0]?.title.length,
		).toBeLessThanOrEqual(NAME_MAX);
		expect(versionWarnings[0]).toHaveLength(WARNING_MAX);
		expect(versionWarnings[0]).not.toMatch(UNCLEAN);
		expect(parsed.top[0]).toBe(parsed.rows[0]?.key);
		expect(parsed.units[0]?.rowKeys).toEqual([parsed.rows[0]?.key]);
		expect(parsed.config[0]?.guide).toBe(
			"10% increased Damage / 5% increased Area of Effect",
		);
		expect(parsed.itemMods["Ring 1"]?.guide[0]).toMatch(
			/^\+10 to Strength a+…$/,
		);
	});

	test("[R-12] what the report adds to a row is cleaned too, and a headline key still has its row", () => {
		const own = long("support:1:\n");
		const loop = long("loop:gem-level:Spark\n");
		const flag = long("loop unranked: gem\n");
		const said = {
			name: long("Gem level: Spark\n"),
			dpsPercent: 5,
			ehpPercent: 0,
			verdict: long("adopt\u202e\n"),
			uncounted: long("not counted: Shocked\n"),
			unitIndexes: [0],
		};
		const out = JSON.parse(
			summarize(
				reportWith({
					rows: [{ ...row(own, "Gem", 5), flags: ["kept\n"] }],
					units: [{ kind: "gem-level", name: "Spark", measuredBy: "loop" }],
				}),
				"/tmp/poe2gc/x.json",
				{
					headlines: { top: [loop], keepYours: [own], configChecks: [] },
					spiritWarnings: [long("Guide reserves\n")],
					ranked: [
						{ ...said, source: "loop", key: loop, flags: [] },
						{
							...said,
							source: "compare",
							key: own,
							flags: ["illegal", "kept\n", flag, "odd\nflag"],
							flagLabels: { [flag]: "loop unranked: swapped together" },
							condition: { verdict: long("comes from\n") },
						},
					],
				},
			),
		);
		const { spiritWarnings, ...rest } = out;
		for (const text of stringsOf(rest)) {
			expect(text).not.toMatch(UNCLEAN);
			expect(text.length).toBeLessThanOrEqual(LINE_MAX + 8);
		}
		expect(spiritWarnings[0]).toHaveLength(WARNING_MAX);
		expect(spiritWarnings[0]).not.toMatch(UNCLEAN);
		expect(out.loopRows[0]).toMatchObject({
			key: out.top[0],
			units: ["gem-level:Spark"],
		});
		expect(out.rows[0]).toMatchObject({
			key: out.keepYours[0],
			flags: ["kept", "loop unranked: swapped together", "odd / flag"],
			condition: expect.stringMatching(/^comes from \/ a+…$/),
			notCounted: expect.stringMatching(/^not counted: Shocked \/ a+…$/),
		});
	});

	describe("[R-12] lists longer than in any real build", () => {
		const SLOTS = Array.from({ length: 17 }, (_, i) => `Slot ${i + 1}`);
		const lines = (n: number, text: string) =>
			Array.from({ length: n }, (_, i) => `${i} ${text}`).join("\n");
		const itemWith = (mods: string) => ({
			name: "Band",
			text: `Rarity: RARE\nBand\nIron Ring\nImplicits: 0\n${mods}`,
		});
		const itemUnits = (guide: string, user: string): SummarizableUnit[] =>
			SLOTS.map((slot) => ({
				kind: "item",
				slot,
				guide: itemWith(guide),
				user: itemWith(user),
				measuredBy: "none",
				reason: "other",
			}));
		/** As much text before the item mods as F5's summary has: about 17,500 characters. */
		const filler = Array.from({ length: 120 }, (_, i) => ({
			key: `option${i}`,
			label: `Option ${i} ${"x".repeat(24)}`,
			guide: true,
			user: false,
			setBy: "guide" as const,
			same: false,
		}));
		const set = (i: number) => ({
			id: `${i}`,
			title: `${i} ${"t".repeat(115)}`,
		});
		type Summary = {
			basis: {
				guideSets: {
					used: Record<string, string>;
					available: Record<string, { id: string }[]>;
					notListed?: number;
				};
			};
			itemMods: Record<
				string,
				{ guide: string[]; user: string[]; notShown?: number }
			>;
			dropped: { itemModSlots: number };
		};
		const run = (over: Partial<SummarizableReport>) => {
			const text = summarize(
				reportWith({ config: filler, ...over }),
				"/tmp/poe2gc/x.json",
			);
			expect(text.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
			return JSON.parse(text) as Summary;
		};
		const guideSets = (used: number, count: number) => {
			const list = Array.from({ length: count }, (_, i) => set(i + 1));
			const id = `${used}`;
			return {
				used: { tree: id, skills: id, items: id, config: id },
				available: { tree: list, skills: list, items: list, config: list },
			};
		};
		const basisWith = (used: number, count: number) => ({
			config: "each build's own active set" as const,
			preset: "none" as const,
			configSetId: { guide: "1", user: "1" },
			guideSets: guideSets(used, count),
		});

		test("[R-12] extra mod lines on the guide's items leave every slot in", () => {
			const own = lines(6, "real modifier");
			const units = itemUnits(
				`${own}\n${lines(80, "x".repeat(390))}`,
				lines(6, "modifier of the player"),
			);
			const { itemMods, dropped } = run({ units });
			expect(dropped.itemModSlots).toBe(0);
			expect(Object.keys(itemMods)).toHaveLength(17);
			for (const { guide, user, notShown } of Object.values(itemMods)) {
				expect(guide.slice(0, 6)).toEqual(own.split("\n"));
				expect(user).toHaveLength(6);
				expect(guide.length + Number(notShown)).toBe(86);
			}
		});

		test("[R-12] many short lines end too, and an item of real size is whole", () => {
			const units = itemUnits(lines(300, "a"), lines(24, "b".repeat(38)));
			const { itemMods } = run({ units: units.slice(0, 1) });
			expect(itemMods["Slot 1"]?.guide).toHaveLength(8);
			expect(itemMods["Slot 1"]?.user).toHaveLength(24);
			expect(itemMods["Slot 1"]?.notShown).toBe(292);
			const real = run({ units: itemUnits(lines(19, "a"), "b").slice(0, 1) });
			expect(real.itemMods["Slot 1"]).toEqual({
				guide: lines(19, "a").split("\n"),
				user: ["b"],
			});
		});

		test("[R-12] a guide with a hundred sets of each kind leaves every slot in", () => {
			const units = itemUnits(lines(6, "one"), lines(6, "two"));
			const { basis, dropped } = run({ units, basis: basisWith(90, 100) });
			expect(dropped.itemModSlots).toBe(0);
			const { used, available, notListed } = basis.guideSets;
			let listed = 0;
			for (const list of Object.values(available)) {
				expect(list[0]?.id).toBe("1");
				expect(list.at(-1)?.id).toBe("90");
				listed += list.length;
			}
			expect(used.tree).toBe("90");
			expect(listed + Number(notListed)).toBe(400);
		});

		test("[R-12] the sets of a real guide are all listed", () => {
			const { available } = guideSets(1, 24);
			const short = available.tree.map(({ id }) => ({
				id,
				title: `Act ${id}`,
			}));
			const sets = {
				...guideSets(1, 24),
				available: { tree: short, skills: short, items: short, config: short },
			};
			const { basis } = run({
				basis: { ...basisWith(1, 1), guideSets: sets },
			});
			expect(basis.guideSets).toEqual(sets);
		});
	});

	test("[R-19] an unknown set name is answered with short titles on one line", () => {
		const xml = `<PathOfBuilding2><Build level="1"/><Tree activeSpec="1"><Spec title="${long("One\n")}"/></Tree><Skills/><Items/></PathOfBuilding2>`;
		let message = "";
		try {
			applyGuideSets(xml, { tree: "nope" });
		} catch (err) {
			message = (err as Error).message;
		}
		// a break in a title reads as a space here: that is the form a title is also matched by
		expect(message).toContain('Available passive trees: 1 "One aaa');
		expect(message).not.toMatch(/[\n\r]/);
		expect(message.length).toBeLessThan(NAME_MAX + 120);
	});
});
