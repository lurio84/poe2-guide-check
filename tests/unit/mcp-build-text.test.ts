import { describe, expect, test } from "vitest";
import { applyGuideSets } from "../../src/guide-sets.ts";
import {
	cleanBuildText,
	cleanKey,
	TEXT_MAX,
	WARNING_MAX,
} from "../../src/mcp/build-text.ts";
import {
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
