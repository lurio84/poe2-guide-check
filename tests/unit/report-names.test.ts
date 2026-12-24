import { describe, expect, test } from "vitest";
import type { ClassifiedUnit, CompareReport } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { HTML_JS } from "../../src/report/html-script.ts";
import { configLabel, readerNames } from "../../src/report/names.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { CLEAN_VERSION } from "../engine/_cards.ts";

// R-11-names (spec/R-11.md "Reader names"): internal ids never reach the reader; keys and raw flags keep them.

type Extra = Record<string, unknown>;
const support = (op: "add" | "remove", name: string, extra: Extra = {}) =>
	({
		kind: "support",
		op,
		groupKey: "WolfPouncePlayer",
		groupName: "Pounce",
		groupOccurrence: 1,
		gemKey: `Support${name}Player`,
		name,
		occurrence: 1,
		guide: op === "add" ? { name, enabled: true } : null,
		user: op === "remove" ? { name, enabled: true } : null,
		measuredBy: "loop",
		dpsPct: 9,
		ehpPct: 0,
		...extra,
	}) as unknown as ClassifiedUnit;

const row = (key: string, name: string, dpsPercent: number) => ({
	key,
	category: "Skill gem",
	name,
	dps: 1,
	dpsPercent,
	ehp: 0,
	ehpPercent: 0,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

const report = (units: ClassifiedUnit[], extra: Extra = {}): CompareReport =>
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
		rows: [],
		unmappedRows: [],
		...extra,
	}) as unknown as CompareReport;

const outputs = (compare: CompareReport) => {
	const full = buildFullReport(compare, CLEAN_VERSION);
	const html = renderHtml(full, NO_ART);
	const visible = html
		.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
		.replace(/<[^>]+>/g, " ");
	return { full, md: renderMarkdown(full), html, visible };
};

describe("R-11-names: one name for every internal id", () => {
	const SET = "gem-set-swap:4:SupportRagePlayer#1->SupportHeftPlayer#1";
	const cases: [string, ClassifiedUnit[], string][] = [
		["one support", [support("add", "Heft")], "support (add): Heft in Pounce"],
		[
			"a paired swap",
			[
				support("remove", "Rage", { note: "swap Rage for Heft" }),
				support("add", "Heft", { note: "swap Rage for Heft" }),
			],
			"support swap Rage for Heft in Pounce",
		],
		[
			"a support set",
			[
				support("remove", "Rage", { setKey: SET }),
				support("add", "Heft", { setKey: SET }),
			],
			"support set in Pounce: \u2212Rage, +Heft",
		],
	];
	test.each(cases)(
		"[R-11] %s is ranked under its skill's name; its key keeps the id",
		(_what, units, name) => {
			const { full, md, visible } = outputs(report(units));
			expect(full.rankedDifferences.map((r) => r.name)).toEqual([name]);
			expect(full.rankedDifferences[0]?.key).toBe(
				`loop:${name.replace("in Pounce", "in WolfPouncePlayer")}`,
			);
			expect(md).toContain("1. Support gems in Pounce\n");
			for (const text of [md, visible]) {
				expect(text).not.toContain("WolfPounce");
				expect(text).not.toContain("Wolf Pounce");
			}
		},
	);

	test("[R-11] a group without its own name takes it from any unit that knows the skill, else from the id", () => {
		const unnamed = support("add", "Heft", { groupName: undefined });
		const group = {
			kind: "skill-group",
			op: "remove",
			key: "SparkPlayer",
			name: "Spark",
			guide: null,
			user: { gems: [{ skillId: "WolfPouncePlayer", name: "Pounce" }] },
			measuredBy: "none",
			reason: "other",
		} as unknown as ClassifiedUnit;
		const ref = { groupKey: "WolfPouncePlayer" };
		expect(readerNames(report([unnamed, group])).group(ref)).toBe("Pounce");
		expect(readerNames(report([unnamed])).group(ref)).toBe("Wolf Pounce");
		expect(readerNames(report([])).group({ groupKey: null })).toBe("");
	});

	test("[R-11] a config option reads as PoB words it, in the checklist too", () => {
		const key = "conditionEnemyShocked";
		const entry = { key, label: "Is the enemy Shocked?" };
		expect(configLabel(entry)).toBe("Is the enemy Shocked?");
		expect(configLabel({ key, label: key })).toBe(key);
		const { md } = outputs(
			report(
				[
					{
						kind: "config",
						key,
						type: "check",
						guide: true,
						user: null,
						default: null,
						measuredBy: "none",
						reason: "other",
					} as unknown as ClassifiedUnit,
				],
				{ config: [{ ...entry, guide: true, user: null, same: false }] },
			),
		);
		expect(md).toContain(
			"- config: Is the enemy Shocked? (unset -> `true`) — not measured",
		);
	});

	test("[R-11] an unranked swap's flag says what it is; the raw key is only a tooltip", () => {
		const zero = { setKey: SET, dpsPct: 0, rowKeys: ["group:4"] };
		const { full, md, html, visible } = outputs(
			report([support("remove", "Rage", zero), support("add", "Heft", zero)], {
				rows: [row("group:4", "Pounce + Heft", 17)],
			}),
		);
		const label = "loop unranked: supports swapped together";
		expect(full.rankedDifferences[0]?.flags).toEqual([`loop unranked: ${SET}`]);
		expect(md).toContain(`   - Flags: ${label}\n`);
		expect(md).toContain(`| ${label} |`);
		expect(md).toContain("`loop unranked` = this tool also measured");
		expect(md).not.toContain("gem-set-swap:");
		expect(visible).not.toContain("gem-set-swap:");
		expect(html).toContain(
			`<span class="chip" title="loop unranked: ${SET.replace(">", "&gt;")}">${label}</span>`,
		);
	});

	test("[R-11] the detail panel keeps the raw key in the chip's tooltip, not in its text", () => {
		expect(HTML_JS).toContain("function chipTitle(");
		expect(HTML_JS).not.toMatch(/together as one change\." \+/);
		expect(HTML_JS).toContain("esc(chipTitle(f, r))");
	});

	test("[R-11] a gem-level row opens with its own checklist line", () => {
		const side = { level: 1, corruptLevel: 0, effectiveLevel: 1, quality: 0 };
		const { html } = outputs(
			report([
				{
					kind: "gem-level",
					groupKey: "SparkPlayer",
					groupName: "Spark",
					groupOccurrence: 1,
					gemKey: "SparkPlayer",
					name: "Spark",
					occurrence: 1,
					causes: ["level"],
					guide: { ...side, level: 21, effectiveLevel: 21 },
					user: side,
					measuredBy: "loop",
					dpsPct: 50,
					ehpPct: 0,
				} as unknown as ClassifiedUnit,
			]),
		);
		const data = JSON.parse(
			/id="poe2gc-data">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "{}",
		);
		expect(data.rows[0].name).toBe("Gem level: Spark");
		expect(data.rows[0].checklist).toEqual([
			"gem-level: Spark (level) — loop (DPS +50.0 %, EHP +0.0 %)",
		]);
	});
});
