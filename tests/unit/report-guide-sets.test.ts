import { describe, expect, test } from "vitest";
import type { CompareReport } from "../../src/compare/types.ts";
import {
	activeGuideSets,
	applyGuideSets,
	guideSetLists,
} from "../../src/guide-sets.ts";
import { parseBuild } from "../../src/parse.ts";
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	guideSetLines,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { multisetXml } from "../engine/_multiset.ts";

// R-19 (spec/R-19.md): the guide's sets in the report header, and set titles as a player reads them.

/** The synthetic guide with a colour-coded title on its fifth tree, "Act5" picked. */
const coded = multisetXml.replaceAll('title="Act5"', 'title="^xFF8800Act5^7"');
const info = parseBuild(
	applyGuideSets(coded, {
		tree: "act5",
		skills: "Act5",
		items: "Act5",
		config: "5",
	}),
);
const skill = {
	group: 1,
	gem: "Spark",
	CombinedDPS: 1,
	FullDPS: 0,
	TotalDPS: 1,
};
const compare = {
	basis: {
		config: "each build's own active set",
		preset: "none",
		configSetId: { guide: "5", user: "1" },
		guideSets: { used: activeGuideSets(info), available: guideSetLists(info) },
	},
	dpsStat: "CombinedDPS",
	weaponSetMapping: "identity",
	mainSkill: { guide: skill, user: skill },
	dpsComparable: true,
	config: [],
	units: [],
	rows: [],
	unmappedRows: [],
} as unknown as CompareReport;
const version: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "0_1", user: "0_1", same: true },
	ok: true,
	warnings: [],
};

describe("R-19 the guide's sets in the report", () => {
	test("[R-19] the title as printed, without colour codes, selects the set", () => {
		expect(info.active.specId).toBe("5");
		expect(() => applyGuideSets(coded, { tree: "Act9" })).toThrow('5 "Act5"');
		expect(guideSetLines(compare)[0]).toBe(
			'Guide passive trees: 1 "Act1", 2 "Act2", 3 "Act3", 4 "Act4", 5 "Act5" (compared)',
		);
	});

	test("[R-19] the stage line comes first; in HTML the four lists are folded", () => {
		const full = buildFullReport(compare, version);
		const header = renderMarkdown(full).split("\n").filter(Boolean);
		expect(header[1]).toBe("Guide stage compared: Act5");
		const html = renderHtml(full, NO_ART);
		expect(html).toContain(
			'<dl class="basis"><div><dt>Guide stage compared:</dt> <dd>Act5</dd></div>',
		);
		const fold =
			/<details class="guide-sets"><summary>All sets in the guide's code<\/summary>([\s\S]*?)<\/details>/.exec(
				html,
			)?.[1];
		expect(fold?.match(/<dt>[^<]*/g)).toEqual([
			"<dt>Guide passive trees:",
			"<dt>Guide skill sets:",
			"<dt>Guide item sets:",
			"<dt>Guide config sets:",
		]);
		expect(html).not.toContain("^xFF8800");
	});
});
