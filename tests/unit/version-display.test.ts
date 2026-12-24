import { describe, expect, test } from "vitest";
import { parseBuild } from "../../src/parse.ts";
import {
	assertComparedTreeVersions,
	assertSupportedTreeVersions,
	versionCheck,
} from "../../src/version.ts";

// R-03: what a message shows as a version is a version, never other text from the build.

const xml = (version: string) =>
	`<PathOfBuilding2><Build level="1" targetVersion="${version}"/><Tree activeSpec="1"><Spec treeVersion="${version}"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items><Config activeConfigSet="1"><ConfigSet id="1"/></Config></PathOfBuilding2>`;
const warningsFor = (version: string) =>
	versionCheck(parseBuild(xml("1_0")), parseBuild(xml(version))).warnings;

describe("[R-03] a version in a message", () => {
	test.each(["9_9", "1.0.2", "1_1b"])(
		"[R-03] %s is shown as it is",
		(version) => {
			expect(warningsFor(version)).toEqual([
				`Passive tree version differs: guide 1_0, yours ${version}`,
				`Target game version differs: guide 1_0, yours ${version}`,
			]);
			expect(() => assertSupportedTreeVersions(xml(version))).toThrow(
				`passive tree ${version}, which`,
			);
		},
	);

	test.each(["open this link now", "1_0 ", "1_0:x", "v".repeat(25)])(
		"[R-03] %j is not a version: unknown",
		(version) => {
			expect(warningsFor(version)).toEqual([
				"Passive tree version differs: guide 1_0, yours unknown",
				"Target game version differs: guide 1_0, yours unknown",
			]);
			expect(() => assertSupportedTreeVersions(xml(version))).toThrow(
				/passive tree unknown, which/,
			);
		},
	);

	test("[R-03] [R-34] an Early Access refusal does not quote an endless version", () => {
		const endless = `0_${"4".repeat(5000)}`;
		expect(() => assertComparedTreeVersions(xml("1_0"), xml(endless))).toThrow(
			/Early Access \(passive tree unknown\)\. /,
		);
		expect(() =>
			assertSupportedTreeVersions(xml(endless), { side: "guide" }),
		).toThrow(/Early Access passive tree \(unknown\) that/);
		expect(() => assertComparedTreeVersions(xml("1_0"), xml("0_4"))).toThrow(
			/Early Access \(passive tree 0\.4\)\. /,
		);
	});
});
