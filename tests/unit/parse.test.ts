import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { ParseError, parseBuild, selectSets } from "../../src/parse.ts";
import { multisetXml } from "../engine/_multiset.ts";

const XML = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="0_1" mainSocketGroup="3"/>
<Tree activeSpec="2"><Spec title="Early" treeVersion="0_4" nodes="1,2"/><Spec title="End &amp; game" treeVersion="0_5" nodes="1"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1" title="Main"></SkillSet></Skills>
<Items activeItemSet="2"><ItemSet id="1" title="A"/><ItemSet id="2" title="B"/></Items>
<Config activeConfigSet="2"><ConfigSet id="1" title="Default"/><ConfigSet id="2" title="Triggered"/></Config>
</PathOfBuilding2>`;

describe("parseBuild", () => {
	test("[R-02] reads build attributes, sets with ids and titles, and active sets", () => {
		const b = parseBuild(XML);
		expect(b).toMatchObject({
			level: 90,
			className: "Witch",
			ascendClassName: "Lich",
			mainSocketGroup: 3,
		});
		expect(b.specs).toEqual([
			{ id: "1", title: "Early", treeVersion: "0_4" },
			{ id: "2", title: "End & game", treeVersion: "0_5" },
		]);
		expect(b.itemSets.map((s) => s.title)).toEqual(["A", "B"]);
		expect(b.active).toEqual({
			specId: "2",
			skillSetId: "1",
			itemSetId: "2",
			configSetId: "2",
		});
	});
	test("[R-02] selection defaults each field to the active set", () => {
		const b = parseBuild(XML);
		expect(selectSets(b, { configSetId: "1" })).toEqual({
			specId: "2",
			skillSetId: "1",
			itemSetId: "2",
			configSetId: "1",
		});
	});
	test("[R-02] an unknown set id fails with the available list", () => {
		expect(() => selectSets(parseBuild(XML), { itemSetId: "9" })).toThrow(
			/No item set with id 9.*"A"/,
		);
	});
	test("[R-02] XML without a tree is rejected", () => {
		expect(() =>
			parseBuild("<PathOfBuilding2><Build/></PathOfBuilding2>"),
		).toThrow(ParseError);
	});
});

const fixture = (p: string) => `tests/fixtures/${p}`;
// The 1.0 fixture builds above level 80 (F4's user is level 64); moved off the 0.5 F1-F3 on 2026-12-21.
const real = [
	"F4/guide.txt",
	"F5/guide.txt",
	"F5/user.txt",
	"F6/guide.txt",
	"F6/user.txt",
	"F7/guide.txt",
	"F7/user.txt",
];
describe("parseBuild on fixtures", () => {
	test("[R-02] multi-set guide (synthetic, built from F4): 5 sets of each kind", () => {
		const b = parseBuild(multisetXml);
		expect([
			b.specs.length,
			b.skillSets.length,
			b.itemSets.length,
			b.configSets.length,
		]).toEqual([5, 5, 5, 5]);
		expect(selectSets(b)).toEqual(b.active);
	});
	test.each(real)("[R-02] %s parses with one active set of each kind", (p) => {
		const b = parseBuild(decodeShareCode(readFileSync(fixture(p), "utf8")));
		expect(b.level).toBeGreaterThan(80);
		expect(() => selectSets(b)).not.toThrow();
	});
});
