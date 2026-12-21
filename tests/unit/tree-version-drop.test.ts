import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import {
	assertSupportedRawXmlTreeVersions,
	assertSupportedTreeVersions,
	DROPPED_TREE_NOTICE,
	DROPPED_TREE_VERSIONS,
	HELD_TREE_VERSIONS,
	isDroppedTreeVersion,
	loadSupportedTreeVersions,
	newerTreeVersionNotice,
	UnsupportedTreeVersionError,
} from "../../src/version.ts";

// R-34 item 7 (spec/R-34.md, 2026-12-21): the tool compares Path of Exile 2 1.0 builds only. The
// pinned PoB2 still ships 0_1..0_5; a dropped list leaves them out of the supported versions on both
// paths, like the held list, and the guard refuses them with its own notice.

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

const xmlOn = (treeVersion: string) => `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="1_0" mainSocketGroup="1"/>
<Tree activeSpec="1"><Spec title="Main" treeVersion="${treeVersion}" nodes="1"/></Tree>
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

describe("R-34 item 7: Early Access trees dropped", () => {
	test("[R-34] the dropped list is every 0.x tree the pinned PoB2 ships, and any other 0_x counts as dropped", () => {
		expect(DROPPED_TREE_VERSIONS).toEqual(["0_1", "0_2", "0_3", "0_4", "0_5"]);
		for (const v of ["0_0", "0_1", "0_5", "0_6", "0_10"])
			expect(isDroppedTreeVersion(v), v).toBe(true);
		for (const v of ["1_0", "1_1", "10_0", "", "0.5", "0_", "future"])
			expect(isDroppedTreeVersion(v), v).toBe(false);
		// The held mechanism is separate and unchanged (empty since the 1_0 lift).
		expect(HELD_TREE_VERSIONS).toEqual([]);
	});

	test("[R-34] a runtime shipping 0_1..0_5 and 1_0 lists only 1_0; the fallback path too", () => {
		const root = fakePob2(["0_1", "0_2", "0_3", "0_4", "0_5", "1_0"]);
		expect(loadSupportedTreeVersions(root)).toEqual(["1_0"]);
		// No GameVersions.lua there: the pinned fallback list, minus the dropped versions.
		expect(loadSupportedTreeVersions(join(root, "missing"))).toEqual(["1_0"]);
		// The real pinned runtime (or its fallback when absent) gives the same.
		expect(loadSupportedTreeVersions()).toEqual(["1_0"]);
		// Held and dropped filters stack.
		expect(loadSupportedTreeVersions(root, ["1_0"])).toEqual([]);
	});

	test("[R-34] the refusal is UnsupportedTreeVersionError with the base sentence and the Early Access notice", () => {
		expect(DROPPED_TREE_NOTICE).toBe(
			"Early Access (0.x) builds are no longer supported: this tool compares Path of Exile 2 1.0 builds. Re-import your character in Path of Building 2 (or use a guide build made for 1.0), then copy the code again.",
		);
		for (const v of ["0_1", "0_4", "0_5"]) {
			const err = refusal(() =>
				assertSupportedTreeVersions(xmlOn(v), {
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
			// The raw-XML fallback (a build that fails parseBuild) gives the same message.
			const raw = refusal(() =>
				assertSupportedRawXmlTreeVersions(
					`<PathOfBuilding2><Tree><Spec treeVersion="${v}"/></Tree></PathOfBuilding2>`,
					{ pob2Commit: "fe64d19" },
				),
			);
			expect(raw.message).toBe(
				`Build uses passive tree ${v}, which is not included in this build (PoB2 fe64d19; supported: 1_0). ${DROPPED_TREE_NOTICE}`,
			);
		}
		// A 1_0 build is accepted; a newer tree keeps the newer-tree notice.
		expect(() => assertSupportedTreeVersions(xmlOn("1_0"))).not.toThrow();
		expect(
			refusal(() => assertSupportedTreeVersions(xmlOn("1_1"))).message,
		).toContain(newerTreeVersionNotice([1, 0]));
	});
});
