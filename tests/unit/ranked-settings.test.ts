import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-row-verdict (spec/R-11.md): conditions and settings are a group under the changes, without a number.

const version: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const row = (key: string, category: string, dpsPercent: number): Row => ({
	key,
	category,
	name: key.startsWith("config:") ? "Rage ((not set) -> 30)" : `${key} name`,
	dps: 0,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const support = (op: "add" | "remove", name: string, rowKeys: string[]) =>
	({
		kind: "support",
		op,
		name,
		groupKey: "SparkPlayer",
		groupOccurrence: 1,
		measuredBy: "loop",
		setKey: "gem-set-swap:1:a->b",
		dpsPct: 20,
		ehpPct: 0,
		rowKeys,
	}) as unknown as ClassifiedUnit;

const report = (rows: Row[], units: ClassifiedUnit[] = []) => {
	const skill = { group: 1, gem: "X", CombinedDPS: 1, FullDPS: 0, TotalDPS: 1 };
	return buildFullReport(
		{
			basis: {
				config: "each build's own active set",
				preset: "pinnacle-boss",
				configSetId: { guide: "1", user: "1" },
			},
			dpsStat: "CombinedDPS",
			weaponSetMapping: "identity",
			mainSkill: { guide: skill, user: skill },
			dpsComparable: true,
			config: [],
			units,
			rows,
			unmappedRows: [],
		} as unknown as CompareReport,
		version,
	);
};
const RAGE = row("config:multiplierRage", "Config", 90);
const LINE =
	"Not changes to make. The numbers show how much each condition matters.";
const HEADING = "### Conditions and PoB settings";

const section = (md: string) =>
	md.slice(md.indexOf("\n## Ranked differences")).split("\n## ")[1] ?? "";
const keys = (text: string) =>
	text
		.split("\n")
		.filter((l) => l.startsWith("| ") && !/^\| (Key|---) /.test(l))
		.map((l) => l.split(" | ")[0]?.replace(/^\| /, "").replaceAll("`", ""));

describe("R-11-row-verdict: settings under the changes", () => {
	const full = report(
		[
			RAGE,
			row("support:1:Pierce", "Support gem", 40),
			row("slot:Belt", "Item", -5),
		],
		[
			support("add", "Pierce", ["support:1:Pierce"]),
			support("remove", "Chain", []),
			support("add", "Fork", []),
		],
	);
	const md = renderMarkdown(full);
	const html = renderHtml(full, NO_ART);

	test("[R-11] the JSON entries keep their order; Markdown has the changes first, then the group and what it is", () => {
		expect(full.rankedDifferences.map((e) => e.key)[0]).toBe(
			"config:multiplierRage",
		);
		const [changes, settings] = section(md).split(HEADING);
		expect(keys(changes ?? "")).toEqual([
			"support:1:Pierce",
			"loop",
			"slot:Belt",
		]);
		expect(keys(settings ?? "")).toEqual(["config:multiplierRage"]);
		expect(settings?.trim().split("\n")[0]).toBe(LINE);
		expect(section(md).split(LINE)).toHaveLength(2);
	});

	test("[R-11] HTML: the same order; a setting has no number and no box to tick", () => {
		const rows = [...html.matchAll(/<li class="row"[\s\S]*?<\/li>/g)].map(
			([li]) => ({
				key: /data-row="([^"]*)"/.exec(li)?.[1],
				rank: /class="c-rank">([^<]*)</.exec(li)?.[1],
				box: li.includes("data-done="),
				setting: li.includes(" data-setting"),
			}),
		);
		expect(rows).toEqual([
			{ key: "support:1:Pierce", rank: "1", box: true, setting: false },
			{ key: "loop", rank: "2", box: true, setting: false },
			{ key: "slot:Belt", rank: "3", box: true, setting: false },
			{ key: "config:multiplierRage", rank: "–", box: false, setting: true },
		]);
		const group = html.slice(html.indexOf('class="ranked-settings"'));
		expect(group).toContain("Conditions and PoB settings");
		expect(html.split(LINE)).toHaveLength(2);
		expect(html).toContain('<span class="progress-n">0</span> of 3 done');
	});

	test("[R-11] a row named by its number is that row in both, whatever settings rank above it", () => {
		for (const text of [md, html]) {
			expect(text).toContain("single-swap rows: #1 (support:1:Pierce name)");
			expect(text).toContain("also in the support-set row #2");
		}
	});

	test("[R-11] a row's figures stay its own when the setting ranks first", () => {
		const li = /<li class="row" data-row="slot:Belt"[\s\S]*?<\/li>/.exec(
			html,
		)?.[0];
		expect(li).toContain('<span class="num">-5.0 %</span>');
		expect(li).toContain("slot:Belt name");
	});

	test("[R-11] no settings, no group", () => {
		const plain = report([row("slot:Belt", "Item", 5)]);
		expect(renderMarkdown(plain)).not.toContain(LINE);
		expect(renderHtml(plain, NO_ART)).not.toContain(LINE);
		expect(renderHtml(plain, NO_ART)).not.toContain('class="ranked-settings"');
	});

	test("[R-11] only settings: the group alone, with nothing to mark as done", () => {
		const only = report([RAGE]);
		const text = section(renderMarkdown(only));
		expect(keys(text)).toEqual(["config:multiplierRage"]);
		expect(text.match(/^\| Key /gm)).toHaveLength(1);
		const page = renderHtml(only, NO_ART);
		expect(page).toContain(LINE);
		expect(page).not.toContain('class="progress"');
		// one row of column heads, over the group
		expect(page.match(/class="list-head"/g)).toHaveLength(1);
		expect(page.indexOf('class="list-head"')).toBeGreaterThan(
			page.indexOf('class="ranked-settings"'),
		);
	});

	test("[R-11] a quest reward the guide names is a change, not a setting", () => {
		const quest = buildFullReport(
			{
				...report([]).compare,
				config: [
					{
						key: "questAct1",
						label: "Act 1",
						guide: "a",
						user: "b",
						setBy: "guide",
					},
				],
				rows: [row("config:questAct1", "Config", 10)],
			} as unknown as CompareReport,
			version,
		);
		expect(section(renderMarkdown(quest))).not.toContain(HEADING);
	});
});
