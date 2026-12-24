import { expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// R-11-html (spec/R-11.md): the detail panel shows a row's Checklist entry, or says why it has none.

const VERSION: VersionCheck = {
	tree: { guide: "1", user: "1", same: true },
	target: { guide: "1", user: "1", same: true },
	ok: true,
	warnings: [],
};

const row = (key: string, name: string, category: string) => ({
	key,
	name,
	category,
	dpsPercent: 5,
	ehpPercent: 0,
});

const staff = {
	name: "Sol Mast",
	rarity: "RARE",
	text: "Rarity: RARE\nSol Mast\nPermafrost Staff\nImplicits: 1\nGrants Skill: Level 19 Sigil of Power",
};

test("[R-11-html] the panel names a row's Checklist entry, or the reason there is none", () => {
	const compare = {
		basis: {
			config: "each build's own active set",
			preset: "pinnacle-boss",
			rowsConfig: "realistic",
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
		units: [
			{
				kind: "item",
				slot: "Weapon 1",
				guide: staff,
				user: null,
				measuredBy: "compare",
				rowKeys: ["slot:Weapon 1"],
			},
		],
		rows: [
			row("slot:Weapon 1", "Sol Mast, Permafrost Staff, Weapon 1", "Item"),
			{
				...row("group:2", "Sigil of Power", "Skill gem"),
				grantedBy: { item: "Sol Mast", slot: "Weapon 1" },
			},
			row("group:4", "Blink", "Skill gem"),
			row(
				"config:buffOnslaught",
				"Do you have Onslaught?  ((not set) -> Yes)",
				"Config",
			),
		],
		unmappedRows: [],
	} as unknown as CompareReport;
	const html = renderHtml(buildFullReport(compare, VERSION), NO_ART);
	const data = JSON.parse(
		/id="poe2gc-data">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "{}",
	) as { rows: { key: string; checklist: string[]; noChecklist?: string }[] };
	const of = (key: string) => {
		const r = data.rows.find((x) => x.key === key);
		return r?.checklist.length ? r.checklist : r?.noChecklist;
	};
	expect(of("slot:Weapon 1")).toHaveLength(1);
	expect(of("group:2")).toBe(
		"Not in the Checklist: this skill comes with the guide's Sol Mast (Weapon 1), which has its own entry there.",
	);
	expect(of("group:4")).toBe("This row has no entry in the Checklist.");
	expect(of("config:buffOnslaught")).toBe(
		"Not in the Checklist: it lists what differs between the two saved builds, and the Realistic profile set this condition itself.",
	);
});
