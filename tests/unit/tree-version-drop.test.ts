import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import {
	assertComparedTreeVersion,
	assertComparedTreeVersions,
	assertSupportedRawXmlTreeVersions,
	assertSupportedTreeVersions,
	comparedTreeVersion,
	DROPPED_TREE_NOTICE,
	DROPPED_TREE_VERSIONS,
	HELD_TREE_VERSIONS,
	isDroppedTreeVersion,
	loadComparableTreeVersions,
	loadSupportedTreeVersions,
	newerTreeVersionNotice,
	newestSupportedTreeVersion,
	UnsupportedTreeVersionError,
} from "../../src/version.ts";

// R-34 item 7 (spec/R-34.md, 2026-12-21): the tool compares Path of Exile 2 1.0 builds only. The
// pinned PoB2 still ships 0_1..0_5: they stay loadable (every-spec guard), drop out of the comparable
// list, and a build whose compared (active) spec is on one is refused with its own notice.

const roots: string[] = [];
/** A fake PoB2 dir (`<root>/src/...`) that lists and ships the given tree versions. */
function fakePob2(versions: string[]): string {
	const root = mkdtempSync(join(tmpdir(), "poe2gc-drop-"));
	roots.push(root);
	const src = join(root, "src");
	for (const v of versions)
		mkdirSync(join(src, "TreeData", v), { recursive: true });
	writeFileSync(
		join(src, "GameVersions.lua"),
		`treeVersionList = { ${versions.map((v) => `"${v}"`).join(", ")} }\n`,
		"utf8",
	);
	return root;
}

afterAll(() => {
	for (const r of roots) rmSync(r, { recursive: true, force: true });
});

const specOf = (id: string, treeVersion: string | undefined) =>
	`<Spec title="S${id}"${treeVersion === undefined ? "" : ` treeVersion="${treeVersion}"`} nodes="1"/>`;
/** A build whose spec 1 is on `active`, with optional extra specs 2.. on `others`; `activeSpec` picks the compared one. */
const xmlOn = (
	active: string | undefined,
	others: (string | undefined)[] = [],
	activeSpec = "1",
) => `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="1_0" mainSocketGroup="1"/>
<Tree activeSpec="${activeSpec}">${[active, ...others].map((v, i) => specOf(String(i + 1), v)).join("")}</Tree>
<Skills activeSkillSet="1"><SkillSet id="1" title="Main"/></Skills>
<Items activeItemSet="1"><ItemSet id="1" title="Main"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`;

function refusal(fn: () => void): UnsupportedTreeVersionError {
	let caught: unknown;
	try {
		fn();
	} catch (err) {
		caught = err;
	}
	expect(caught).toBeInstanceOf(UnsupportedTreeVersionError);
	return caught as UnsupportedTreeVersionError;
}

describe("R-34 item 7: Early Access trees dropped from comparison", () => {
	test("[R-34] the dropped list is every 0.x tree the pinned PoB2 ships, and any other 0_x counts as dropped", () => {
		expect(DROPPED_TREE_VERSIONS).toEqual(["0_1", "0_2", "0_3", "0_4", "0_5"]);
		for (const v of ["0_0", "0_1", "0_5", "0_6", "0_10"])
			expect(isDroppedTreeVersion(v), v).toBe(true);
		for (const v of ["1_0", "1_1", "10_0", "", "0.5", "0_", "future"])
			expect(isDroppedTreeVersion(v), v).toBe(false);
		// The held mechanism is separate and unchanged (empty since the 1_0 lift).
		expect(HELD_TREE_VERSIONS).toEqual([]);
	});

	test("[R-34] two lists: 0_1..0_5 stay loadable, only 1_0 is comparable, on both paths", () => {
		const all = ["0_1", "0_2", "0_3", "0_4", "0_5", "1_0"];
		const root = fakePob2(all);
		expect(loadSupportedTreeVersions(root)).toEqual(all);
		expect(loadComparableTreeVersions(root)).toEqual(["1_0"]);
		// No GameVersions.lua there: the pinned fallback list.
		expect(loadSupportedTreeVersions(join(root, "missing"))).toEqual(all);
		expect(loadComparableTreeVersions(join(root, "missing"))).toEqual(["1_0"]);
		// The real pinned runtime (or its fallback when absent) gives the same.
		expect(loadSupportedTreeVersions()).toEqual(all);
		expect(loadComparableTreeVersions()).toEqual(["1_0"]);
		// Held and dropped filters stack; the .build tree is the newest comparable one.
		expect(loadComparableTreeVersions(root, ["1_0"])).toEqual([]);
		expect(newestSupportedTreeVersion()).toBe("1_0");
	});

	test("[R-34] only the compared (active) spec decides: inactive 0.x specs pass, an active one is refused", () => {
		// The every-spec guard loads all of these.
		for (const xml of [
			xmlOn("1_0", ["0_5", "0_5"]),
			xmlOn("1_0", ["0_5"], "2"),
		])
			expect(() => assertSupportedTreeVersions(xml)).not.toThrow();
		expect(comparedTreeVersion(xmlOn("1_0", ["0_5", "0_4"]))).toBe("1_0");
		expect(() =>
			assertComparedTreeVersion(xmlOn("1_0", ["0_5", "0_4"])),
		).not.toThrow();
		expect(comparedTreeVersion(xmlOn("1_0", ["0_5"], "2"))).toBe("0_5");
		expect(() => assertComparedTreeVersion(xmlOn("1_0", ["0_5"], "2"))).toThrow(
			DROPPED_TREE_NOTICE,
		);
		expect(() => assertComparedTreeVersion(xmlOn("0_4"))).toThrow(
			UnsupportedTreeVersionError,
		);
	});

	test("[R-34] a compared spec without treeVersion is PoB2's default tree 0_1 and is refused", () => {
		expect(comparedTreeVersion(xmlOn(undefined))).toBe("0_1");
		const err = refusal(() =>
			assertComparedTreeVersion(xmlOn(undefined, ["1_0"]), {
				pob2Commit: "fe64d19",
				label: "Guide build",
			}),
		);
		expect(err.version).toBe("0_1");
		expect(err.message).toBe(
			`Guide build uses passive tree 0_1, which is not included in this build (PoB2 fe64d19; supported: 1_0). ${DROPPED_TREE_NOTICE}`,
		);
		// An inactive spec without treeVersion does not matter.
		expect(() =>
			assertComparedTreeVersion(xmlOn("1_0", [undefined])),
		).not.toThrow();
	});

	test("[R-34] the refusal is UnsupportedTreeVersionError with the base sentence, the comparable range and the Early Access notice", () => {
		expect(DROPPED_TREE_NOTICE).toBe(
			"Early Access (0.x) builds are no longer supported: this tool compares Path of Exile 2 1.0 builds. Re-import your character in Path of Building 2 (or use a guide build made for 1.0), then copy the code again.",
		);
		for (const v of ["0_1", "0_4", "0_5"]) {
			const err = refusal(() =>
				assertComparedTreeVersion(xmlOn(v), {
					pob2Commit: "fe64d19",
					label: "User build",
				}),
			);
			expect(err.version).toBe(v);
			expect(err.supported).toEqual(["1_0"]);
			expect(err.message).toBe(
				`User build uses passive tree ${v}, which is not included in this build (PoB2 fe64d19; supported: 1_0). ${DROPPED_TREE_NOTICE}`,
			);
			expect(err.message).not.toContain(newerTreeVersionNotice([1, 0]));
		}
		// An unloadable 0.x version on any spec: the guard's parsed and raw-XML paths give the notice too.
		const raw = refusal(() =>
			assertSupportedRawXmlTreeVersions(
				'<PathOfBuilding2><Tree><Spec treeVersion="0_6"/></Tree></PathOfBuilding2>',
				{ pob2Commit: "fe64d19" },
			),
		);
		expect(raw.message).toBe(
			`Build uses passive tree 0_6, which is not included in this build (PoB2 fe64d19; supported: 1_0). ${DROPPED_TREE_NOTICE}`,
		);
		// A 1_0 build is accepted; a newer tree keeps the newer-tree notice with the comparable range.
		expect(() => assertComparedTreeVersion(xmlOn("1_0"))).not.toThrow();
		const newer = refusal(() =>
			assertSupportedTreeVersions(xmlOn("1_1"), { pob2Commit: "fe64d19" }),
		);
		expect(newer.message).toBe(
			`Build uses passive tree 1_1, which is not included in this build (PoB2 fe64d19; supported: 1_0). ${newerTreeVersionNotice([1, 0])}`,
		);
	});
});

describe("[R-34-side] the refusal names the build to replace", () => {
	const ONLY_1_0 = "This tool compares Path of Exile 2 1.0 builds only.";
	const GUIDE = `The guide's passive tree was made for Early Access (0.4). ${ONLY_1_0} Use a version of the guide made for 1.0.`;
	const USER = `Your character's code was made for Early Access (passive tree 0.5). ${ONLY_1_0} Import your character again in Path of Building 2, then copy the new code.`;

	test("[R-34-side] the pair check blames the guide, the character or both, and passes a 1.0 pair", () => {
		const good = xmlOn("1_0", ["0_5"]);
		const guide = refusal(() => assertComparedTreeVersions(xmlOn("0_4"), good));
		expect(guide.message).toBe(GUIDE);
		expect(guide.version).toBe("0_4");
		expect(guide.supported).toEqual(["1_0"]);
		const user = refusal(() => assertComparedTreeVersions(good, xmlOn("0_5")));
		expect(user.message).toBe(USER);
		expect(user.version).toBe("0_5");
		const both = refusal(() =>
			assertComparedTreeVersions(xmlOn("0_4"), xmlOn("0_5")),
		);
		expect(both.message).toBe(
			`Both builds were made for Early Access (passive trees: guide 0.4, your character 0.5). ${ONLY_1_0} Use a version of the guide made for 1.0. Import your character again in Path of Building 2, then copy the new code.`,
		);
		expect(() => assertComparedTreeVersions(good, good)).not.toThrow();
		// A .build guide has no XML until the engine rebuilds it.
		expect(() => assertComparedTreeVersions("", good)).not.toThrow();
		expect(
			refusal(() => assertComparedTreeVersions("", xmlOn("0_5"))).message,
		).toBe(USER);
	});

	test("[R-34-side] one build checked alone (guided mode) gives the same text", () => {
		expect(
			refusal(() => assertComparedTreeVersion(xmlOn("0_4"), { side: "guide" }))
				.message,
		).toBe(GUIDE);
		expect(
			refusal(() => assertComparedTreeVersion(xmlOn("0_5"), { side: "user" }))
				.message,
		).toBe(USER);
	});

	test("[R-34-side] a 1.0 build that keeps an old tree the release does not ship is told to delete that tree", () => {
		// Release packages ship the last two tree versions only (R-03).
		const options = { supported: ["0_5", "1_0"], label: "Guide build" };
		const err = refusal(() =>
			assertSupportedTreeVersions(xmlOn("1_0", ["0_4"]), {
				...options,
				side: "guide",
			}),
		);
		expect(err.message).toBe(
			'The guide\'s code also holds an old Early Access passive tree (0.4) that this tool cannot open. In Path of Building 2, import the code, open "Manage trees" in the Tree tab, delete that tree, then copy the new code.',
		);
		expect(
			refusal(() =>
				assertSupportedTreeVersions(xmlOn("1_0", ["0_4"]), {
					...options,
					side: "user",
				}),
			).message,
		).toMatch(/^Your character's code also holds an old Early Access/);
		// A newer tree keeps the newer-tree text, whatever the side.
		expect(
			refusal(() =>
				assertSupportedTreeVersions(xmlOn("1_1"), {
					...options,
					side: "guide",
				}),
			).message,
		).toContain(newerTreeVersionNotice([1, 0]));
	});
});
