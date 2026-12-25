import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-zero (spec/R-11.md): a difference without an effect or without a number never disappears silently.

const VERSION: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const compare = (over: Record<string, unknown> = {}) =>
	({
		basis: {
			config: "each build's own active set",
			preset: "none",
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
		units: [],
		rows: [],
		unmappedRows: [],
		...over,
	}) as unknown as CompareReport;

const toggled = (name: string) =>
	({
		kind: "support",
		op: "toggle",
		name,
		occurrence: 1,
		groupKey: "XPlayer",
		guide: { name, level: 1, quality: 0, corruptLevel: 0, enabled: false },
		user: { name, level: 1, quality: 0, corruptLevel: 0, enabled: true },
		measuredBy: "none",
		reason: "group-merged",
	}) as unknown as ClassifiedUnit;

const out = (c: CompareReport) => {
	const full = buildFullReport(c, VERSION);
	return { full, md: renderMarkdown(full), html: renderHtml(full, NO_ART) };
};

describe("R-11-zero: nothing ranked", () => {
	test('[R-11] unmeasured differences are announced where the ranking would be, not hidden behind "No nonzero differences"', () => {
		const { md, html } = out(
			compare({ units: [toggled("Rage"), toggled("Heft")] }),
		);
		const line =
			"Nothing that differs has a measured effect on your main skill's DPS or EHP. The Checklist below lists the 2 differences and says what was not measured.";
		expect(md.split(line)).toHaveLength(3); // Top differences and Ranked differences
		expect(md).not.toContain("No nonzero differences");
		expect(html).toContain(line.replace("'", "&#39;"));
	});

	test("[R-11] one difference, an average-hit build and a build without DPS read right", () => {
		const units = [toggled("Rage")];
		expect(out(compare({ units })).md).toContain(
			"lists the one difference and",
		);
		expect(out(compare({ units, dpsStat: "AverageDamage" })).md).toContain(
			"your main skill's average hit or EHP.",
		);
		expect(out(compare({ units, dpsStat: "none" })).md).toContain(
			"your main skill's EHP.",
		);
	});

	test('[R-11] without any difference the line stays "No nonzero differences."', () => {
		const { md, html } = out(compare());
		expect(md).toContain("No nonzero differences.");
		expect(html).toContain("No nonzero differences.");
	});
});

const row = (
	key: string,
	category: string,
	name: string,
	dpsPercent = 0,
	over: Record<string, unknown> = {},
) => ({
	key,
	category,
	name,
	dps: 0,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: dpsPercent === 0,
	...over,
});
const notShown = (md: string) =>
	md
		.slice(md.indexOf("Not shown: "), md.indexOf("## Checklist"))
		.trim()
		.split("\n");

describe("R-11-zero: differences measured at 0 %", () => {
	const loop = (over: Record<string, unknown>) => ({
		measuredBy: "loop",
		dpsPct: 0,
		ehpPct: 0,
		outsideMetric: true,
		...over,
	});
	const points = {
		level: 90,
		passivePoints: 3,
		ascendancyPoints: 0,
		weaponSet1Points: 0,
		weaponSet2Points: 0,
	};
	const gem = { level: 1, quality: 0, corruptLevel: 0, enabled: true };
	const report = compare({
		tree: {
			guide: points,
			user: points,
			nodeNames: { "1": "Alpha", "2": "Cast Speed", "3": "Cast Speed" },
		},
		units: [
			{
				kind: "tree",
				op: "add",
				name: "Alpha",
				target: 1,
				nodes: [1, 2, 3],
				measuredBy: "loop",
				dpsPct: 3.2,
				ehpPct: 0,
				rowKeys: ["node:1", "node:2", "node:3"],
			},
			...[4, 5].map((id) => ({
				kind: "tree",
				op: "add",
				name: "",
				target: null,
				nodes: [id],
				measuredBy: "compare",
				rowKeys: [`node:${id}`],
			})),
			loop({
				kind: "support",
				op: "add",
				name: "Heft",
				occurrence: 1,
				groupKey: "PouncePlayer",
				guide: { name: "Heft", ...gem },
				user: null,
				rowKeys: ["group:5"],
			}),
			loop({
				kind: "skill-group",
				op: "remove",
				key: "WindBlastPlayer",
				name: "Wind Blast",
				occurrence: 1,
				guide: null,
				user: null,
			}),
		],
		rows: [
			row("node:1", "Tree", "Alpha", 3.2),
			row("node:2", "Tree", "Cast Speed"),
			row("node:3", "Tree", "Cast Speed"),
			row("node:4", "Tree", "Mana"),
			row("node:5", "Tree", "Mana"),
			row("slot:Charm 1", "Item", "Silver Charm, Charm 1"),
			row("group:5", "Skill gem", "Pounce + Heft"),
			row("group:6", "Skill gem", "Blink + Clarity I"),
			row(
				"config:conditionEnemyChilled",
				"Config",
				"Is the enemy Chilled?  ((not set) -> Yes)",
			),
		],
	});

	test("[R-11] one sentence counts them and one bullet per category names them", () => {
		const { md } = out(report);
		expect(notShown(md)).toEqual([
			"Not shown: 7 differences measured at +0.0 % DPS and EHP for your main skill.",
			"",
			// The two Cast Speed passives are parts of the path to Alpha, which is ranked.
			"- Passives (2): Mana (2 times)",
			"- Items and jewels (1): Silver Charm, Charm 1",
			"- Skill groups (2): Blink; Wind Blast (only yours)",
			// `group:5` is the row of a group whose support the tool measured itself: that change is listed, once
			"- Supports and gem levels (1): Heft in Pounce",
			"- PoB config (1): Is the enemy Chilled?",
		]);
	});

	test("[R-11-html] the page prints the same list under the ranked rows, folded", () => {
		const { md, html } = out(report);
		const at = html.indexOf('<details class="fold fold-zero">');
		expect(at).toBeGreaterThan(html.indexOf('<ol class="list">'));
		const block = html.slice(at, html.indexOf("</details>", at));
		for (const l of notShown(md).filter(Boolean))
			expect(block).toContain(l.replace(/^- /, ""));
	});

	test("[R-11] a report that ranks every measured difference has no such line", () => {
		const { md, html } = out(
			compare({ rows: [row("node:1", "Tree", "Alpha", 3.2)] }),
		);
		expect(md).not.toContain("Not shown: ");
		expect(html).not.toContain('class="fold fold-zero"');
	});

	test("[R-11] average hit and a build without DPS name what was measured", () => {
		const rows = [row("node:2", "Tree", "Cast Speed")];
		expect(out(compare({ rows, dpsStat: "AverageDamage" })).md).toContain(
			"Not shown: 1 difference measured at +0.0 % average hit and EHP for",
		);
		expect(out(compare({ rows, dpsStat: "none" })).md).toContain(
			"Not shown: 1 difference measured at +0.0 % EHP for",
		);
	});

	test("[R-11] every measured Checklist line has its numbers, a path those of the whole path", () => {
		const { md } = out(report);
		expect(md).toContain(
			"- tree (add): Alpha (3 nodes) — loop (DPS +3.2 %, EHP +0.0 %)",
		);
		const item = {
			kind: "item",
			slot: "Charm 1",
			guide: { name: "Silver Charm", rarity: "MAGIC", text: "x" },
			user: null,
			measuredBy: "compare",
			rowKeys: ["slot:Charm 1"],
		};
		const line = (over: Record<string, unknown>) =>
			out(
				compare({
					units: [item],
					rows: [row("slot:Charm 1", "Item", "Silver Charm", 0, over)],
				}),
			)
				.md.split("\n")
				.find((l) => l.startsWith("- item (Charm 1)"));
		expect(line({})).toMatch(
			/compare \(slot:Charm 1\): DPS \+0\.0 %, EHP \+0\.0 %$/,
		);
		expect(line({ ehpNotMeasured: true, ehpNotMeasuredSet: 2 })).toMatch(
			/DPS \+0\.0 %, EHP not measured \(weapon set 2\)$/,
		);
	});

	test("[R-11] a change that prints as +0.0 % twice is not ranked but listed, unless a flag needs its row", () => {
		const tiny = { ehpPercent: 0.04, zero: false };
		const { full, md } = out(
			compare({
				rows: [
					row("slot:Helmet", "Item", "Great Helm, Helmet", 0, tiny),
					row("slot:Gloves", "Item", "Mitts, Gloves", 0, {
						...tiny,
						flags: ["ambiguous"],
					}),
					row("slot:Boots", "Item", "Boots, Boots", 0, {
						ehpPercent: 0.05,
						zero: false,
					}),
				],
			}),
		);
		expect(full.rankedDifferences.map((e) => e.key)).toEqual([
			"slot:Boots",
			"slot:Gloves",
		]);
		expect(md).toContain("- Items and jewels (1): Great Helm, Helmet");
	});
});

test("[R-11] the top list says that each number is one change alone", () => {
	const { md, html } = out(
		compare({ rows: [row("node:1", "Tree", "Alpha", 3.2)] }),
	);
	const line =
		"Numbers: the guide's version applied to your build, under the preset above. Each one is that change alone, so they don't add up: make one change, then compare again.";
	expect(md.split("\n")).toContain(line);
	expect(html).toContain(line.replaceAll("'", "&#39;"));
});
