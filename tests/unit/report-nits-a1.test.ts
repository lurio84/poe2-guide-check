import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	CompareSpirit,
	Row,
} from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { HTML_CSS as htmlStyle } from "../../src/report/html-style.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const row = (
	key: string,
	dpsPercent: number,
	extra: Partial<Row> = {},
): Row => ({
	key,
	category: "Skill gem",
	name: key,
	dps: 0,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
	...extra,
});

const pair = (g: number, u: number) => ({
	guide: { CombinedDPS: g, TotalDPS: g, FullDPS: 0, TotalEHP: 2000 },
	user: { CombinedDPS: u, TotalDPS: u, FullDPS: 0, TotalEHP: 1000 },
});

function makeCompare(overrides: Partial<CompareReport> = {}): CompareReport {
	const skill = (dps: number) => ({
		group: 1,
		gem: "Ice Shot",
		CombinedDPS: dps,
		FullDPS: 0,
		TotalDPS: dps,
	});
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: { guide: skill(4000), user: skill(1000) },
		dpsComparable: true,
		profiles: {
			guideConfig: pair(4000, 1000),
			realistic: pair(4000, 1000),
			pobDefault: pair(4000, 1000),
		},
		config: [],
		units: [],
		rows: [],
		unmappedRows: [],
		...overrides,
	} as unknown as CompareReport;
}

const supportUnit = (rowKey: string, name: string, groupKey: string) =>
	({
		kind: "support",
		op: "add",
		name,
		groupKey,
		measuredBy: "compare",
		rowKeys: [rowKey],
		guide: { name, enabled: true },
		user: null,
	}) as unknown as ClassifiedUnit;

const topSection = (md: string): string => {
	const start = md.indexOf("### Top differences");
	const end = md.indexOf("\n## ", start + 5);
	return md.slice(start, end < 0 ? undefined : end);
};

describe("[R-11] report-nits A1: dpsStat none wording", () => {
	const spirit: CompareSpirit = {
		guide: {
			total: 100,
			reserved: 130,
			unreserved: -30,
			groups: [{ group: 2, name: "Herald of Ice", reserved: 130 }],
		},
		user: {
			total: 100,
			reserved: 90,
			unreserved: 10,
			groups: [{ group: 2, name: "Herald of Ice", reserved: 90 }],
		},
	};
	const unit = {
		kind: "item",
		slot: "Helmet",
		guide: { name: "G", rarity: "RARE", text: "Rarity: RARE\nG" },
		user: { name: "U", rarity: "RARE", text: "Rarity: RARE\nU" },
		measuredBy: "compare",
		rowKeys: ["slot:Helmet"],
	} as unknown as ClassifiedUnit;
	const none = () =>
		makeCompare({
			dpsStat: "none",
			spirit,
			units: [unit],
			rows: [row("slot:Helmet", 0, { ehpPercent: 8, ehp: 10 })],
		});

	test("the summary says DPS is not measured instead of printing 'DPS stat: none' / 'none: n/a'", () => {
		const full = buildFullReport(none(), okVersion);
		const md = renderMarkdown(full);
		const html = renderHtml(full);
		for (const out of [md, html]) {
			expect(out).not.toContain("DPS stat");
			expect(out).not.toContain("none: n/a");
			expect(out).not.toContain("`none`");
		}
		expect(md).toContain("- **DPS:** not measured");
		expect(md).toMatch(
			/\*\*Guide main skill:\*\* Ice Shot \(group 1, DPS not measured\)/,
		);
		expect(md).toMatch(
			/\*\*User main skill:\*\* Ice Shot \(group 1, DPS not measured\)/,
		);
		expect(html).toContain("DPS not measured");
	});

	test("a measured stat keeps its 'DPS stat' line", () => {
		const md = renderMarkdown(
			buildFullReport(
				makeCompare({ rows: [row("slot:Helmet", 5)] }),
				okVersion,
			),
		);
		expect(md).toContain("- **DPS stat:** `CombinedDPS`");
		expect(md).toContain("CombinedDPS: 4,000");
	});

	test("the Spirit banner stays but only claims EHP may be higher when DPS is not measured", () => {
		const full = buildFullReport(none(), okVersion);
		const md = renderMarkdown(full);
		const html = renderHtml(full);
		const banner =
			/Guide reserves 130 Spirit but has 100 \(30 over\)\.[^\n]*/.exec(md)?.[0];
		expect(banner).toBeDefined();
		expect(banner).toContain("the guide's EHP may be higher than in game");
		expect(banner).not.toMatch(/DPS and EHP/);
		expect(md).toContain(
			"The guide reserves 130 Spirit but has only 100 available (Herald of Ice 130), so only the guide's EHP may be higher than in game (yours are not affected).",
		);
		expect(html).toContain("Guide reserves 130 Spirit but has 100");
		// measured stat: both named, as before
		const measured = renderMarkdown(
			buildFullReport(
				makeCompare({ spirit, rows: [row("slot:Helmet", 5)] }),
				okVersion,
			),
		);
		expect(measured).toContain(
			"the guide's DPS and EHP may be higher than in game",
		);
	});
});

describe("[R-11] report-nits A1: weapon-set labels with three sets", () => {
	test("a node moved to weapon set 3 and a group in set 3 are named, never shown as set 1 / main tree", () => {
		const nodeUnit = {
			kind: "weapon-set-node",
			nodeId: 77,
			name: "Some Node",
			guide: 1,
			user: 3,
			measuredBy: "none",
			rowKeys: [],
		} as unknown as ClassifiedUnit;
		const groupUnit = {
			kind: "weapon-set-group",
			key: "pounce",
			name: "Pounce",
			occurrence: 1,
			guide: { set1: true, set2: true, set3: false },
			user: { set1: false, set2: false, set3: true },
			measuredBy: "none",
			rowKeys: [],
		} as unknown as ClassifiedUnit;
		const md = renderMarkdown(
			buildFullReport(makeCompare({ units: [nodeUnit, groupUnit] }), okVersion),
		);
		expect(md).toContain("yours weapon set 3, guide weapon set 1");
		expect(md).not.toContain("yours main tree");
	});
});

describe("[R-11-top-merge] top 3: illegal rows and same-support duplicates", () => {
	test("rows flagged illegal never take a top-3 card and stay in the ranked table", () => {
		const rows = [
			row("support:1:Added Cold", 35.9, { illegal: true }),
			row("support:2:Fortify", 20),
			row("slot:Belt", 10, { category: "Item" }),
		];
		const full = buildFullReport(makeCompare({ rows }), okVersion);
		expect(full.topDifferences.map((e) => e.key)).toEqual([
			"support:2:Fortify",
			"slot:Belt",
		]);
		expect(full.rankedDifferences.map((e) => e.key)).toContain(
			"support:1:Added Cold",
		);
		const md = renderMarkdown(full);
		expect(topSection(md)).not.toContain("Added Cold");
		expect(md).toContain("| `support:1:Added Cold` |");
		expect(md).toContain("illegal");
	});

	const rows = () => [
		row("support:1:Cold Mastery", 12),
		row("support:2:Cold Mastery", 11),
		row("slot:Belt", 9, { category: "Item" }),
		row("slot:Amulet", 8, { category: "Item" }),
		row("slot:Ring 1", 7, { category: "Item" }),
	];

	const units = () => [
		supportUnit("support:1:Cold Mastery", "Cold Mastery", "frostbolt-1"),
		supportUnit("support:2:Cold Mastery", "Cold Mastery", "ice-shot-2"),
	];

	test("the same support gem in two groups takes one card, the next idea moves up", () => {
		const full = buildFullReport(
			makeCompare({ rows: rows(), units: units() }),
			okVersion,
		);
		expect(full.topDifferences.map((e) => e.key)).toEqual([
			"support:1:Cold Mastery",
			"slot:Belt",
			"slot:Amulet",
		]);
		// both stay ranked, the duplicate points at the card that covers it
		const dup = full.rankedDifferences.find(
			(e) => e.key === "support:2:Cold Mastery",
		);
		expect(dup?.mergedInto).toBe("support:1:Cold Mastery");
		expect(full.topDifferences[0]?.detail?.note).toMatch(/^also in group /);
		const md = renderMarkdown(full);
		const top = topSection(md);
		expect(top).not.toMatch(/\d of \d/);
		expect(top.match(/Support gems in/g)).toHaveLength(1);
		expect(top).toContain("   - Note: also in group ");
		expect(md).toContain("| `support:2:Cold Mastery` |");
	});

	test("Markdown, JSON and HTML agree on the cards", () => {
		const full = buildFullReport(
			makeCompare({ rows: rows(), units: units() }),
			okVersion,
		);
		const json = JSON.parse(JSON.stringify(full)) as typeof full;
		const md = renderMarkdown(full);
		const titles = topSection(md)
			.split("\n")
			.filter((l) => /^\d+\. /.test(l))
			.map((l) => l.replace(/^\d+\. /, ""));
		expect(titles).toEqual(json.topDifferences.map((e) => e.detail?.label));
		const html = renderHtml(full);
		const cards = [
			...html.matchAll(/<article class="top"[^>]*data-key="([^"]*)"/g),
		].map((m) => m[1]);
		expect(cards).toEqual(json.topDifferences.map((e) => e.key));
		expect(html).toContain("also in group");
		// parity: markdown rendered from the JSON copy is identical
		expect(renderMarkdown(json)).toBe(md);
	});

	test("different gems are not merged", () => {
		const full = buildFullReport(
			makeCompare({
				rows: [row("support:1:Cold Mastery", 12), row("support:2:Fortify", 11)],
			}),
			okVersion,
		);
		expect(full.topDifferences).toHaveLength(2);
		expect(full.topDifferences.every((e) => e.detail?.note === undefined)).toBe(
			true,
		);
	});
});

describe("[R-11-html] report-nits A1: names break at word boundaries", () => {
	test("ranked-table names, keys and categories use break-word, not anywhere", () => {
		const css = htmlStyle;
		for (const sel of [".row-name", ".row-key", ".c-cat"]) {
			const rule = new RegExp(`${sel.replace(".", "\\.")}\\{([^}]*)\\}`).exec(
				css,
			)?.[1];
			expect(rule, sel).toBeDefined();
			expect(rule).toContain("overflow-wrap:break-word");
			expect(rule).toContain("word-break:normal");
			expect(rule).not.toContain("anywhere");
		}
	});
});

describe("[R-17p] profiles footnote names the stat profiles and rows share", () => {
	const withStat = (dpsStat: string) =>
		makeCompare({
			dpsStat: dpsStat as never,
			rows: [row("slot:Helmet", 5)],
		});

	test("TotalDPS: the Profiles note names TotalDPS, same text in Markdown and HTML; no separate rows note", () => {
		const full = buildFullReport(withStat("TotalDPS"), okVersion);
		const line = "DPS is Path of Building's TotalDPS and EHP is its TotalEHP.";
		expect(renderMarkdown(full)).toContain(line);
		expect(renderHtml(full)).toContain(line.replace("'", "&#39;"));
		expect(renderMarkdown(full)).not.toContain("Ranked rows use");
		expect(renderHtml(full)).not.toContain("Ranked rows use");
	});

	test("FullDPS names FullDPS; CombinedDPS names CombinedDPS; neither adds a rows note", () => {
		const fullDps = renderMarkdown(
			buildFullReport(withStat("FullDPS"), okVersion),
		);
		expect(fullDps).toContain(
			"DPS is Path of Building's FullDPS and EHP is its TotalEHP.",
		);
		expect(fullDps).not.toContain("Ranked rows use");
		const combined = renderMarkdown(
			buildFullReport(withStat("CombinedDPS"), okVersion),
		);
		expect(combined).toContain(
			"DPS is Path of Building's CombinedDPS and EHP is its TotalEHP.",
		);
		expect(combined).not.toContain("Ranked rows use");
	});
});

describe("[R-11-guide-config] Guide's own settings lists the guide-only conditions", () => {
	const cfg = (
		key: string,
		label: string,
		guide: boolean | null,
		user: boolean | null,
	) => ({
		key,
		label,
		guide,
		user,
		setBy:
			guide !== null && user !== null
				? "both"
				: guide !== null
					? "guide"
					: "user",
		same: guide === user,
	});
	const entries = [
		cfg("conditionEnemyShocked", "Is the enemy Shocked?", true, null),
		cfg("conditionEnemyChilled", "Is the enemy Chilled?", true, false),
		cfg("conditionEnemyIgnited", "Is the enemy Ignited?", true, true),
		cfg("conditionCritRecently", "Crit recently?", false, null),
		cfg("buffOnslaught", "Onslaught", true, null),
	];

	test("lists only condition keys the guide has on and the user does not, plus the 'can differ' line", () => {
		const compare = makeCompare({
			config: entries as never,
			rows: [row("slot:Helmet", 5)],
		});
		const full = buildFullReport(compare, okVersion);
		expect(full.guideConfigConditions).toEqual([
			"Is the enemy Shocked?",
			"Is the enemy Chilled?",
		]);
		const md = renderMarkdown(full);
		const line =
			"Conditions on in the guide's saved config but not in yours: Is the enemy Shocked?, Is the enemy Chilled?. Rows measured under Guide's own settings can differ from Realistic because of them.";
		expect(md).toContain(line);
		expect(renderHtml(full)).toContain(
			"Conditions on in the guide&#39;s saved config but not in yours",
		);
	});

	test("more than five show '+N more'; the JSON carries the full list; none → no line, no field", () => {
		const many = Array.from({ length: 7 }, (_, i) =>
			cfg(`conditionX${i}`, `Cond ${i}`, true, null),
		);
		const full = buildFullReport(
			makeCompare({ config: many as never }),
			okVersion,
		);
		expect(renderMarkdown(full)).toContain(
			"Cond 0, Cond 1, Cond 2, Cond 3, Cond 4 (+2 more).",
		);
		expect(full.guideConfigConditions).toHaveLength(7);
		const none = buildFullReport(
			makeCompare({ config: [entries[2], entries[3]] as never }),
			okVersion,
		);
		expect(none.guideConfigConditions).toBeUndefined();
		expect(renderMarkdown(none)).not.toContain(
			"Conditions on in the guide's saved config",
		);
	});
});

describe("[R-11-top-merge] a loop unit and a Compare row for the same support", () => {
	const loopSupport = (group: number) =>
		({
			kind: "support",
			op: "add",
			name: "Elemental Focus",
			groupKey: "MountedChargePlayer",
			groupOccurrence: group,
			measuredBy: "loop",
			dpsPct: 24.3,
			ehpPct: 0,
			rowKeys: [`support:${group}:Elemental Focus`, `group:${group}`],
		}) as unknown as ClassifiedUnit;
	const other = row("slot:Belt", 9, { category: "Item" });

	test("one idea measured as a loop entry and as a Compare row takes one card, no group note", () => {
		const compare = makeCompare({
			units: [loopSupport(2)],
			rows: [row("support:2:Elemental Focus", 24.3), other],
		});
		const full = buildFullReport(compare, okVersion);
		expect(full.topDifferences).toHaveLength(2);
		expect(
			full.topDifferences.filter((e) => /Elemental Focus/.test(e.name)),
		).toHaveLength(1);
		expect(full.topDifferences[1]?.key).toBe("slot:Belt");
		const ranked = full.rankedDifferences.filter((e) =>
			/Elemental Focus/.test(e.name),
		);
		expect(ranked).toHaveLength(1);
		expect(ranked[0]?.mergedFrom).toBeTruthy();
		const md = renderMarkdown(full);
		const top = topSection(md);
		expect(top).not.toMatch(/\d of \d/);
		expect(top).not.toContain("also in group");
		const json = JSON.parse(JSON.stringify(full)) as typeof full;
		expect(renderMarkdown(json)).toBe(md);
	});

	test("the same gem in two groups, one as a loop entry and one as a Compare row, takes one card with the note", () => {
		const compare = makeCompare({
			units: [loopSupport(1)],
			rows: [
				row("support:2:Elemental Focus", 23),
				row("slot:Belt", 9, { category: "Item" }),
			],
		});
		const full = buildFullReport(compare, okVersion);
		const cards = full.topDifferences.filter((e) =>
			/Elemental Focus/.test(e.name),
		);
		expect(cards).toHaveLength(1);
		expect(cards[0]?.detail?.note).toMatch(/^also in group /);
		expect(topSection(renderMarkdown(full))).not.toMatch(/\d of \d/);
	});
});
