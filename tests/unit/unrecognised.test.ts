import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { itemNameFromText, xmlItems } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { summarize } from "../../src/mcp/summary.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import { unrecognisedWarning } from "../../src/report/unrecognised.ts";
import {
	loadPob2Commit,
	shortPob2,
	type VersionCheck,
} from "../../src/version.ts";

// R-20 unit checks (spec/R-20.md): item names from XML text, the warning wording, and that
// a report without flags renders exactly as before.

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_3", same: false },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: false,
	warnings: ["Passive tree version differs: guide 0_4, yours 0_3"],
};

const compare = {
	basis: {
		config: "each build's own active set",
		preset: "none",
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
		user: { group: 1, gem: "Spark", CombinedDPS: 90, FullDPS: 0, TotalDPS: 90 },
	},
	dpsComparable: true,
	config: [],
	units: [],
	rows: [],
	unmappedRows: [],
} as unknown as CompareReport;

const EVIL = `Evil <img src=x onerror=alert(1)> & "q"`;
const flagged = {
	...compare,
	unrecognised: {
		guide: { gems: [], items: [] },
		user: { gems: ["Bleed Zzz"], items: ["Blight Bliss Zzz Emerald", EVIL] },
	},
} as CompareReport;

describe("R-20 unrecognised gems and items (unit)", () => {
	test("[R-20] item names: rare and unique take name and base, magic and normal one line", () => {
		expect(
			itemNameFromText(
				"\n\t\t\tRarity: RARE\nBlight Bliss\nZzz Emerald\nUnique ID: abc\nItem Level: 81\n16% increased Evasion Rating\n",
			),
		).toBe("Blight Bliss Zzz Emerald");
		expect(
			itemNameFromText(
				"Rarity: UNIQUE\nHeart of the Well\nDiamond\nUnique ID: x\nItem Level: 82\n",
			),
		).toBe("Heart of the Well Diamond");
		expect(
			itemNameFromText(
				"Rarity: MAGIC\nGlowing Ultimate Life Flask of the Zzz\nUnique ID: y\n",
			),
		).toBe("Glowing Ultimate Life Flask of the Zzz");
		expect(itemNameFromText("Rarity: NORMAL\nZzz Ring\nItem Level: 1\n")).toBe(
			"Zzz Ring",
		);
		expect(
			itemNameFromText("Rarity: RARE\nOdd One\nQuality: 20\nItem Level: 1\n"),
		).toBe("Odd One");
	});

	test("[R-20] XML items: ids and unescaped names, ignoring Notes and comments", () => {
		const xml = `<PathOfBuilding2><Notes>&lt;Item id="9"&gt;</Notes><!-- <Item id="8"> --><Items>
		<Item id="2">
			Rarity: UNIQUE
Atziri&apos;s Rule
Reflecting Staff
Unique ID: 1
			<ModRange id="1" range="0.5"/>
		</Item>
		<Item id='5'>
			Rarity: MAGIC
Zzz Charm
		</Item></Items></PathOfBuilding2>`;
		expect(xmlItems(xml)).toEqual([
			{ id: 2, name: "Atziri's Rule Reflecting Staff" },
			{ id: 5, name: "Zzz Charm" },
		]);
	});

	test("[R-20] warning wording names the pin and every flagged side", () => {
		expect(unrecognisedWarning(undefined)).toBeUndefined();
		expect(
			unrecognisedWarning({
				guide: { gems: [], items: [] },
				user: { gems: [], items: [] },
			}),
		).toBeUndefined();
		expect(
			unrecognisedWarning(
				{
					guide: { gems: ["A", "B"], items: [] },
					user: { gems: [], items: ["C"] },
				},
				"abc1234",
			),
		).toBe(
			"Path of Building 2 (pin abc1234) does not recognise: guide gems A, B; your item C. Numbers involving them are missing or wrong; the build may be from a newer game version.",
		);
		const pins = JSON.parse(readFileSync("pins.json", "utf8")) as {
			pob2: { commit: string };
		};
		expect(loadPob2Commit()).toBe(pins.pob2.commit);
		expect(unrecognisedWarning(flagged.unrecognised)).toContain(
			`Path of Building 2 (pin ${shortPob2(pins.pob2.commit)}) does not recognise: `,
		);
	});

	test("[R-20] the warning is the only change to report.md, report.html and the MCP summary", () => {
		const md = renderMarkdown(buildFullReport(compare, version));
		const mdFlagged = renderMarkdown(buildFullReport(flagged, version));
		const warning = unrecognisedWarning(flagged.unrecognised) ?? "";
		expect(md).not.toMatch(/does not recognise/);
		expect(mdFlagged.split("\n").slice(0, 25)).toContain(`> ⚠ ${warning}`);
		expect(mdFlagged.replace(`\n> ⚠ ${warning}`, "")).toBe(md);

		const html = renderHtml(buildFullReport(compare, version));
		const htmlFlagged = renderHtml(buildFullReport(flagged, version));
		expect(html).not.toMatch(/does not recognise/);
		expect(htmlFlagged).toMatch(/does not recognise/);
		expect(htmlFlagged).not.toContain("<img src=x");

		const summary = JSON.parse(summarize(compare, "r.json")) as Record<
			string,
			unknown
		>;
		const summaryFlagged = JSON.parse(summarize(flagged, "r.json")) as Record<
			string,
			unknown
		>;
		expect(summary).not.toHaveProperty("unrecognisedWarning");
		expect(summary).not.toHaveProperty("unrecognised");
		expect(summaryFlagged.unrecognisedWarning).toBe(warning);
		expect(summaryFlagged.unrecognised).toEqual(flagged.unrecognised);
	});
});
