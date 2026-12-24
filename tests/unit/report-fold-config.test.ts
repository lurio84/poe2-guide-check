import { describe, expect, test } from "vitest";
import type {
	ClassifiedUnit,
	CompareReport,
	Row,
} from "../../src/compare/types.ts";
import {
	buildFullReport,
	GGG_NOTICE,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11d: a config option that PoB shows only for a skill (`ifSkill` in ConfigOptions.lua) is part of
// that skill's difference when the skill is a skill-group add/remove. Real case (Fubgun Ice Shot pair,
// 2026-12-04): "skill-group (remove): Wind Dancer" (loop, EHP -22.7 %) and `config:windDancerStacks`
// (EHP -19.9 %) both sat in the top 3 as two differences. Written by Claude (R-11 safety invariants).

const okVersion: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const row = (
	key: string,
	name: string,
	category: string,
	dps: number,
	ehp: number,
): Row => ({
	key,
	category,
	name,
	dps: 0,
	dpsPercent: dps,
	ehp: 0,
	ehpPercent: ehp,
	perPoint: null,
	ehpPerPoint: null,
	zero: false,
});

function compareWith(units: ClassifiedUnit[], rows: Row[]): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 1,
				FullDPS: 0,
				TotalDPS: 1,
			},
			user: {
				group: 1,
				gem: "Ice Shot",
				CombinedDPS: 1,
				FullDPS: 0,
				TotalDPS: 1,
			},
		},
		dpsComparable: true,
		config: [],
		units,
		rows,
		unmappedRows: [],
	} as CompareReport;
}

const windDancerRemove = {
	kind: "skill-group",
	op: "remove",
	key: "WindDancer",
	name: "Wind Dancer",
	occurrence: 1,
	guide: null,
	user: null,
	measuredBy: "loop",
	dpsPct: 0,
	ehpPct: -22.7,
} as unknown as ClassifiedUnit;

const configUnit = (key: string, ifSkill: string[] | undefined) =>
	({
		kind: "config",
		key,
		type: "countAllowZero",
		guide: null,
		user: 3,
		default: null,
		measuredBy: "compare",
		rowKeys: [`config:${key}`],
		...(ifSkill ? { ifSkill } : {}),
	}) as unknown as ClassifiedUnit;

const rows = [
	row(
		"config:windDancerStacks",
		"# of Wind Dancer Stacks  (3 -> (not set))",
		"Config",
		0,
		-19.9,
	),
	row("node:100", "Heartseeker", "Tree", 10, 0),
	row("node:200", "Small Node", "Tree", 2, 0),
];

describe("config rows fold into the skill they depend on (R-11d)", () => {
	test("[R-11] ifSkill config row is not ranked on its own when that skill is a skill-group difference", () => {
		const full = buildFullReport(
			compareWith(
				[windDancerRemove, configUnit("windDancerStacks", ["Wind Dancer"])],
				rows,
			),
			okVersion,
		);
		const keys = full.rankedDifferences.map((d) => d.key);
		expect(keys).not.toContain("config:windDancerStacks");
		expect(full.rankedDifferences).toHaveLength(3);
		expect(full.topDifferences.map((d) => d.key)).not.toContain(
			"config:windDancerStacks",
		);

		// The skill entry keeps its own numbers and names the folded config row with its delta.
		const wd = full.rankedDifferences[0];
		expect(wd?.source).toBe("loop");
		expect(wd?.name).toContain("Wind Dancer");
		expect(wd?.ehpPercent).toBe(-22.7);
		expect(wd?.flags.join(" ")).toContain("config:windDancerStacks");
		expect(wd?.flags.join(" ")).toContain("-19.9 %");

		// Markdown says the same: no ranked line of its own, but the option is named on the skill line, by PoB's label.
		const md = renderMarkdown(full);
		const ranked = md.slice(md.indexOf("\n## Ranked differences"));
		const rankedBody = ranked.slice(0, ranked.indexOf("\n## ", 1));
		const lines = rankedBody
			.split("\n")
			.filter(
				(l) =>
					l.startsWith("| ") &&
					!l.startsWith("| Key") &&
					!l.startsWith("| ---"),
			);
		expect(lines).toHaveLength(3);
		expect(
			lines.filter((l) => l.startsWith("| `config:windDancerStacks`")),
		).toHaveLength(0);
		expect(lines[0]).toContain("Wind Dancer");
		expect(lines[0]).toContain(
			'its PoB config option "# of Wind Dancer Stacks" (EHP -19.9 %)',
		);
		expect(lines[0]).not.toContain("config:windDancerStacks");
		// The config table still lists the option (it is a real config difference, only its ranking moves).
		expect(md).toContain("`windDancerStacks`");
		expect(md.trimEnd().split("\n").at(-1)).toBe(GGG_NOTICE);
	});

	test("[R-11] config row stays ranked when its skill is not a skill-group difference or it has no ifSkill", () => {
		const other = buildFullReport(
			compareWith(
				[
					windDancerRemove,
					configUnit("windDancerStacks", ["Some Other Skill"]),
				],
				rows,
			),
			okVersion,
		);
		expect(other.rankedDifferences.map((d) => d.key)).toContain(
			"config:windDancerStacks",
		);
		const none = buildFullReport(
			compareWith(
				[windDancerRemove, configUnit("windDancerStacks", undefined)],
				rows,
			),
			okVersion,
		);
		expect(none.rankedDifferences.map((d) => d.key)).toContain(
			"config:windDancerStacks",
		);
	});
});
