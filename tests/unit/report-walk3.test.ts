import { describe, expect, test } from "vitest";
import type { CompareReport, Row } from "../../src/compare/types.ts";
import { renderHtml } from "../../src/report/html.ts";
import { HTML_JS } from "../../src/report/html-script.ts";
import {
	buildFullReport,
	ehpWeaponSetNote,
	flagsLegend,
	PROFILE_NAMES_NOTE,
	RULE_STATUS_NOTE,
	readableFlag,
	renderMarkdown,
	renderProfiles,
	rowsProfileNote,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

// First-visitor walkthrough (F4), 2026-12-14: wording fixes (spec/R-11.md R-11-walk3). No number changes.

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

function row(o: Partial<Row> & { key: string }): Row {
	return {
		category: "Item",
		name: `Name ${o.key}`,
		dps: 0,
		dpsPercent: 0,
		ehp: 0,
		ehpPercent: 0,
		perPoint: null,
		ehpPerPoint: null,
		zero: false,
		...o,
	};
}

const pair = {
	guide: { CombinedDPS: 100, TotalEHP: 1000 },
	user: { CombinedDPS: 250, TotalEHP: 1500 },
};

function makeCompare(rows: Row[]): CompareReport {
	return {
		basis: {
			config: "each build's own active set",
			preset: "mapping",
			configSetId: { guide: "1", user: "1" },
		},
		dpsStat: "CombinedDPS",
		weaponSetMapping: "identity",
		mainSkill: {
			guide: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 100,
				FullDPS: 0,
				TotalDPS: 100,
			},
			user: {
				group: 1,
				gem: "Spark",
				CombinedDPS: 250,
				FullDPS: 0,
				TotalDPS: 250,
			},
		},
		dpsComparable: true,
		config: [
			{
				key: "multiplierRage",
				label: "multiplierRage",
				guide: 20,
				user: null,
				setBy: "guide",
				same: false,
			},
		],
		profiles: { guideConfig: pair, realistic: pair, pobDefault: pair },
		units: [],
		rows,
		unmappedRows: [],
	} as unknown as CompareReport;
}

const itemEhp = row({
	key: "item:Amulet",
	name: "Amulet",
	ehp: 352,
	ehpPercent: 35.2,
});
const itemDps = row({
	key: "item:Belt",
	name: "Belt",
	dps: 91,
	dpsPercent: 91.1,
});
const tradeOff = row({
	key: "item:Ring",
	name: "Ring",
	dpsPercent: 72.7,
	ehpPercent: -11.6,
});
const onslaught = row({
	key: "config:buffOnslaught",
	category: "Config",
	name: "Do you have Onslaught?  ((not set) -> Yes)",
	dpsPercent: 14.6,
});

function md(rows: Row[], mutate?: (c: CompareReport) => void): string {
	const compare = makeCompare(rows);
	mutate?.(compare);
	return renderMarkdown(buildFullReport(compare, version));
}

const sets = (
	guide: [number, number, string],
	user: [number, number, string],
) =>
	({
		guide: { saved: guide[0], measured: guide[1], keptBy: guide[2] },
		user: { saved: user[0], measured: user[1], keptBy: user[2] },
	}) as never;

describe("[R-11] first-visitor walkthrough 3 [R-11-walk3]", () => {
	test("[R-11] [R-11-walk3] rule 1: Config says what it compares and does not read as contradicting the config checks", () => {
		const withCheck = md([onslaught], (c) => {
			c.config = [];
		});
		const config = withCheck.slice(withCheck.indexOf("## Config"));
		expect(config).not.toContain("No config differences.");
		expect(config).toContain(
			"This section compares the PoB config saved in each build's file.",
		);
		expect(config).toContain(
			'"Conditions and PoB settings" above is different: it lists conditions the Realistic profile turns on or flags for review (see the rules below), not settings saved in the files.',
		);
		expect(config).toContain("No differences between the two saved configs.");
		// no config check in the report: the second sentence is absent
		const plain = md([itemDps], (c) => {
			c.config = [];
		});
		expect(plain).not.toContain('"Conditions and PoB settings" above');
	});

	test("[R-11] [R-11-walk3] rule 2: main-skill DPS lines name the config they are under; the summary sentence names profile and preset", () => {
		const text = md([itemDps]);
		const summary = text.slice(text.indexOf("## Summary"));
		// makeCompare has no rowsConfig: loaded config, so no suffix
		expect(summary).toContain("Spark (group 1, CombinedDPS: 100)");
		const realistic = md([itemDps], (c) => {
			(c.basis as { rowsConfig?: string }).rowsConfig = "realistic";
		});
		// makeCompare has the same figure in both: one number, both names
		expect(realistic).toContain(
			"Spark (group 1, CombinedDPS: 100 under Realistic and with its own saved settings)",
		);
		const both = md([itemDps], (c) => {
			(c.basis as { rowsConfig?: string }).rowsConfig = "realistic";
			if (c.profiles) c.profiles.realistic.user.CombinedDPS = 40;
		});
		expect(both).toContain(
			"- **User main skill:** Spark (group 1, CombinedDPS: 40 under Realistic; 250 with its own saved settings)",
		);
		expect(realistic).toMatch(
			/In short: .*realistic profile, preset Mapping\./,
		);
	});

	test("[R-11] [R-11-walk3] rule 3: the weapon-set line explains saved and says why the sets differ", () => {
		const t = md([itemDps], (c) => {
			c.basis.ehpWeaponSet = sets([1, 1, "equal"], [1, 2, "higher-ehp"]);
		});
		expect(t).toContain(
			"EHP measured in: guide weapon set 1 (saved: 1), your weapon set 2 (saved: 1)",
		);
		expect(t).toContain(
			'Weapon sets: "saved" is the set the PoB file was saved on. Each build\'s EHP is measured in its weapon set with the higher EHP, so the two sides can differ: the guide stays in set 1 because both sets give the same EHP; your build is measured in set 2 because it gives higher EHP than its saved set 1.',
		);
		expect(
			ehpWeaponSetNote(sets([2, 2, "main-skill-set"], [1, 1, "higher-ehp"])),
		).toContain(
			"the guide stays in set 2 because its main skill is tied to that set; your build stays in set 1 because it gives the higher EHP.",
		);
	});

	test("[R-11] [R-11-walk3] rule 4: profile names, rule statuses and the swap flag are explained in plain words", () => {
		const lines = renderProfiles(makeCompare([]).profiles as never).join("\n");
		expect(lines).toContain(PROFILE_NAMES_NOTE);
		expect(PROFILE_NAMES_NOTE).toContain("Guide's own settings = ");
		expect(PROFILE_NAMES_NOTE).toContain("Realistic = ");
		expect(PROFILE_NAMES_NOTE).toContain("Path of Building defaults = ");
		expect(RULE_STATUS_NOTE).toContain("enabled = ");
		expect(RULE_STATUS_NOTE).toContain("review = ");
		const e = (flags: string[]) =>
			({ source: "loop", flags }) as unknown as Parameters<
				typeof flagsLegend
			>[0][number];
		const legend = flagsLegend([e(["gem-set-swap:5:A#1->B#1"])]) ?? "";
		expect(legend).toContain(
			"`loop` = measured by this tool re-running Path of Building with the change applied",
		);
		expect(legend).toContain(
			"`supports swapped together` = several supports of one skill replaced as one change",
		);
		expect(readableFlag("gem-set-swap:5:A#1->B#1")).toBe(
			"supports swapped together",
		);
		expect(readableFlag("illegal")).toBe("illegal");
	});

	test("[R-11] [R-11-rows-profile] the Profiles table names the Realistic row only when the rows use it", () => {
		const profiles = makeCompare([]).profiles as never;
		const note = rowsProfileNote("realistic") ?? "";
		expect(note).toBe(
			"The ranked rows below are measured under the Realistic profile.",
		);
		const md = renderProfiles(profiles, undefined, undefined, [], "realistic");
		expect(md[md.indexOf(note) - 2]).toMatch(
			/^\| Path of Building defaults \| /,
		);
		expect(rowsProfileNote(undefined)).toBeUndefined();
		expect(renderProfiles(profiles).join("\n")).not.toContain(
			"measured under the Realistic profile",
		);
	});

	test("[R-11] [R-11-walk3] rule 4: the report shows the swap label, never the raw key; HTML keeps the key in a tooltip", () => {
		const compare = makeCompare([itemDps]);
		const full = buildFullReport(compare, version);
		const entry = full.rankedDifferences[0];
		if (!entry) throw new Error("no ranked entry");
		entry.flags = ["gem-set-swap:5:A#1->B#1"];
		const text = renderMarkdown(full);
		expect(text).toContain("supports swapped together");
		expect(text).not.toContain("gem-set-swap:");
		const html = renderHtml(full);
		expect(html).toContain(
			'<span class="chip" title="gem-set-swap:5:A#1-&gt;B#1">supports swapped together</span>',
		);
		expect(HTML_JS).toContain("supports swapped together");
		expect(JSON.stringify(full)).toContain("gem-set-swap:5:A#1->B#1");
	});

	test("[R-11] [R-11-walk3] rule 4: an adopt verdict with a one-metric gain says the gain; trade-offs and two-metric gains are unchanged", () => {
		const t = md([itemEhp, itemDps, tradeOff]);
		expect(t).toContain(
			"   - Verdict: adopt the guide's version (+35.2 % EHP)",
		);
		expect(t).toContain(
			"   - Verdict: adopt the guide's version (+91.1 % DPS)",
		);
		expect(t).toContain(
			"   - Verdict: adopt the guide's version (trade-off: you lose 11.6 % EHP)",
		);
		const both = md([
			row({
				key: "item:Gloves",
				name: "Gloves",
				dpsPercent: 10,
				ehpPercent: 4,
			}),
		]);
		expect(both).toContain("   - Verdict: adopt the guide's version\n");
	});

	test("[R-11] [R-11-walk3] slotset and gem-swap keys get readable labels, the weapon-set explanation shares one notice row", () => {
		expect(readableFlag("slotset:Ring 1+Ring 2")).toBe(
			"slots swapped together: Ring 1 + Ring 2",
		);
		expect(readableFlag("gem-swap:1:A#1->B#1")).toBe("support replaced");
		expect(readableFlag("loop (DPS -7 %, slotset:Ring 1+Ring 2)")).toBe(
			"loop (DPS -7 %, slots swapped together: Ring 1 + Ring 2)",
		);
		const compare = makeCompare([itemDps]);
		compare.basis.ehpWeaponSet = sets([1, 1, "equal"], [1, 2, "higher-ehp"]);
		const html = renderHtml(buildFullReport(compare, version));
		expect(html.match(/Weapon sets<\/\w+>/g) ?? []).toHaveLength(1);
		expect(html).toContain("EHP measured in: guide weapon set 1");
		expect(html).toContain("saved&quot; is the set the PoB file was saved on");
	});

	test("[R-11] the weapon set is explained, and in a row of its own, only when a build is measured outside its saved set", () => {
		const page = (user: [number, number, string]) => {
			const compare = makeCompare([itemDps]);
			compare.basis.ehpWeaponSet = sets([1, 1, "higher-ehp"], user as never);
			const full = buildFullReport(compare, version);
			return { md: renderMarkdown(full), html: renderHtml(full) };
		};
		const stays = page([1, 1, "higher-ehp"]);
		expect(stays.md).toContain(
			"EHP measured in: guide weapon set 1 (saved: 1), your weapon set 1 (saved: 1)",
		);
		expect(stays.md).not.toContain("Weapon sets: ");
		expect(stays.html).toContain(
			"<dt>EHP measured in:</dt> <dd>guide weapon set 1 (saved: 1), your weapon set 1 (saved: 1)</dd>",
		);
		expect(stays.html).not.toContain("Weapon sets</span>");
		const moves = page([1, 2, "higher-ehp"]);
		expect(moves.md).toContain("Weapon sets: ");
		expect(moves.html).toContain("Weapon sets</span>");
		expect(moves.html).not.toContain("<dt>EHP measured in:</dt>");
	});

	test("[R-11] the header says what the rows are measured under before the config they do not use", () => {
		const text = md([itemDps], (c) => {
			(c.basis as { rowsConfig?: string }).rowsConfig = "realistic";
		});
		const at = (l: string) => text.split("\n").findIndex((x) => x === l);
		expect(at("Preset: Mapping")).toBe(2);
		expect(at("Rows measured under: realistic profile (both builds)")).toBe(3);
		// R-11-first-screen: below the cards, first line of its section here (no weapon-set lines)
		const measured = at("## How this was measured");
		expect(measured).toBeGreaterThan(at("### Top differences"));
		expect(
			at(
				"Config: each build's own active set (its saved settings; the rows don't use them)",
			),
		).toBe(measured + 2);
		expect(md([itemDps])).toContain("\nConfig: each build's own active set\n");
	});
});
