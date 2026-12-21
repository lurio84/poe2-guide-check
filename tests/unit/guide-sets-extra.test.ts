import { describe, expect, test } from "vitest";
import { parseCliArgs } from "../../src/cli.ts";
import { compareOptionsFor } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import { activeWeaponSet } from "../../src/diff/weaponsets.ts";
import { applyGuideSets, guideVersionCheck } from "../../src/guide-sets.ts";
import { parseBuild } from "../../src/parse.ts";
import { guideSetLines } from "../../src/report/render.ts";
import { multisetXml } from "../engine/_multiset.ts";

// Synthetic multi-set guide built from F4 (tests/engine/_multiset.ts; was the 0.5 multiset-gemling fixture).
// Its item sets carry 1.0's `weaponSet="1"` where the 0.5 fixture had `useSecondWeaponSet="false"`.
const multiset = multisetXml;

describe("R-19 guide set selection (extra unit cases)", () => {
	test("[R-19] no --guide-* flag leaves guideSets out of the CLI result", () => {
		const r = parseCliArgs(["g.txt", "u.txt"]) as Record<string, unknown>;
		expect(r.kind).toBe("run");
		expect("guideSets" in r).toBe(false);
	});

	test("[R-19] an empty or undefined selection adds no compare option", () => {
		expect(compareOptionsFor("none", undefined)).toBeUndefined();
		expect(compareOptionsFor("none", {})).toBeUndefined();
		expect(compareOptionsFor("none", { tree: undefined })).toBeUndefined();
		expect(compareOptionsFor("mapping", {})).toEqual({ preset: "mapping" });
		expect(compareOptionsFor("none", { items: "2" })).toEqual({
			guideSets: { items: "2" },
		});
		expect(applyGuideSets(multiset, undefined)).toBe(multiset);
	});

	test("[R-19] a self-closing container without the attribute gets it added", () => {
		const xml = multiset
			.replace(/<Config activeConfigSet="[^"]*">/, "<Config>")
			.replace(/<Tree activeSpec="[^"]*">/, "<Tree>");
		const out = applyGuideSets(xml, { config: "Act1", tree: "2" });
		expect(parseBuild(out).active.configSetId).toBe("1");
		expect(parseBuild(out).active.specId).toBe("2");
	});

	test("[R-19] the header block lists every set per kind and marks the compared one", () => {
		const report = {
			basis: {
				guideSets: {
					used: { tree: "2", skills: "1", items: "1", config: "1" },
					available: {
						tree: [
							{ id: "1", title: "Leveling" },
							{ id: "2", title: "Endgame" },
						],
						skills: [{ id: "1", title: "" }],
						items: [{ id: "1", title: "Default" }],
						config: [],
					},
				},
			},
		} as unknown as CompareReport;
		expect(guideSetLines(report)).toEqual([
			'Guide passive trees: 1 "Leveling", 2 "Endgame" (compared)',
			'Guide skill sets: 1 "" (compared)',
			'Guide item sets: 1 "Default" (compared)',
			"Guide config sets: (none)",
		]);
		expect(guideSetLines({ basis: {} } as unknown as CompareReport)).toEqual(
			[],
		);
	});

	test("[R-19] selecting an item set brings its weapon set to <Items useSecondWeaponSet>", () => {
		const xml = multiset.replace(
			/(<ItemSet title="Act5" id="5" weaponSet=")1(")/,
			(_m, a: string, b: string) => `${a}2${b}`,
		);
		expect(xml).not.toBe(multiset);
		expect(activeWeaponSet(xml)).toBe(1);
		expect(activeWeaponSet(applyGuideSets(xml, { items: "5" }))).toBe(2);
		expect(activeWeaponSet(applyGuideSets(xml, { items: "4" }))).toBe(1);
		// Back from set 5 to a "false" set: <Items> follows it again.
		const on5 = applyGuideSets(xml, { items: "5" });
		expect(activeWeaponSet(applyGuideSets(on5, { items: "Act1" }))).toBe(1);
		// An ItemSet with no weapon set attribute reads as set 1 (PoB reads a missing useSecondWeaponSet as
		// false, ItemsTab.lua `== "true"`), so <Items> gets "false" even when it was saved as "true".
		const bare = on5.replace(
			/(<ItemSet title="Act2" id="2") weaponSet="1"/,
			"$1",
		);
		expect(bare).not.toBe(on5);
		expect(activeWeaponSet(bare)).toBe(2);
		expect(activeWeaponSet(applyGuideSets(bare, { items: "2" }))).toBe(1);
		// Other kinds never touch it.
		expect(activeWeaponSet(applyGuideSets(xml, { tree: "5" }))).toBe(1);
	});

	test("[R-19] the version check reads the tree version of the selected Spec", () => {
		const xml = multiset.replace(
			/(<Spec title="Act5" [^>]*treeVersion=")1_0(")/,
			(_m, a: string, b: string) => `${a}0_4${b}`,
		);
		expect(xml).not.toBe(multiset);
		expect(guideVersionCheck(xml, multiset, undefined).tree).toEqual({
			guide: "1_0",
			user: "1_0",
			same: true,
		});
		const v = guideVersionCheck(xml, multiset, { tree: "Act5" });
		expect(v.tree).toEqual({ guide: "0_4", user: "1_0", same: false });
		expect(v.warnings.join("\n")).toMatch(/Passive tree version differs/);
	});

	test("[R-19] a single-quoted active attribute is replaced, never duplicated", () => {
		const xml = multiset.replace(
			/<Items activeItemSet="4"/,
			"<Items activeItemSet='1'",
		);
		expect(xml).not.toBe(multiset);
		expect(parseBuild(xml).active.itemSetId).toBe("1");
		const out = applyGuideSets(xml, { items: "2" });
		const items = /<Items\s[^>]*>/.exec(out)?.[0] ?? "";
		expect(items.match(/activeItemSet/g)).toHaveLength(1);
		expect(items).toContain('activeItemSet="2"');
		expect(parseBuild(out).active.itemSetId).toBe("2");
	});

	test("[R-19] commented-out, CDATA and Notes tags are skipped: the real element is edited", () => {
		const comment = '<!-- <Items activeItemSet="1"> -->';
		const notes =
			'<Notes><Tree activeSpec="1"><![CDATA[<Skills x="1">]]></Notes>';
		const xml = multiset.replace(/<Items\s/, (m) => `${comment}${m}`);
		const noisy = notes + xml.replace(/<Tree\s/, (m) => `${notes}${m}`);
		expect(parseBuild(noisy).active).toEqual({
			specId: "3",
			skillSetId: "4",
			itemSetId: "4",
			configSetId: "4",
		});
		const out = applyGuideSets(noisy, { items: "2", tree: "5" });
		expect(out).toContain(comment);
		expect(out.split(notes)).toHaveLength(3);
		// The 1.0 item sets have no useSecondWeaponSet, so it is added in front of activeItemSet.
		expect(out).toMatch(/<Items [^>]*activeItemSet="2"/);
		expect(out).toMatch(/<Tree activeSpec="5"/);
		expect(parseBuild(out).active.itemSetId).toBe("2");
		expect(parseBuild(out).active.specId).toBe("5");
		// <Items useSecondWeaponSet> written on the real element too, read the same way.
		expect(activeWeaponSet(out)).toBe(1);
	});
});
