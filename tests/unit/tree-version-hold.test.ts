import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test, vi } from "vitest";
import {
	assertBuildFileGuidesSupported,
	BuildFileGuideError,
} from "../../src/input/build-file-guide.ts";
import {
	assertSupportedRawXmlTreeVersions,
	loadSupportedTreeVersions,
	UnsupportedTreeVersionError,
} from "../../src/version.ts";

// R-34 tree-version hold (spec/R-34.md): a PoB2 runtime that ships a held tree version must not
// list it as supported or let the guard / `.build` gate accept it. After the 1_0 lift the real
// held list is empty, so these tests pass a held list explicitly to keep the mechanism covered.

const roots: string[] = [];
/** A fake runtime dir (`<root>/pob2/src/...`) whose PoB2 lists and ships the given tree versions. */
function fakeRuntime(versions: string[]): string {
	const root = mkdtempSync(join(tmpdir(), "poe2gc-hold-"));
	roots.push(root);
	const src = join(root, "pob2", "src");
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
	vi.unstubAllEnvs();
	for (const r of roots) rmSync(r, { recursive: true, force: true });
});

describe("R-34 tree-version hold", () => {
	test("[R-34] a runtime that ships a held version does not list it as supported while it is held", () => {
		const root = fakeRuntime(["0_4", "0_5", "1_0", "9_9"]);
		// R-34 item 7: the dropped 0.x versions are left out too.
		expect(loadSupportedTreeVersions(join(root, "pob2"), ["9_9"])).toEqual([
			"1_0",
		]);
	});

	test("[R-34] on such a runtime the guard refuses a held build and the .build gate stays shut when 1_0 is held", () => {
		const root = fakeRuntime(["0_5", "1_0", "9_9"]);
		vi.stubEnv("POE2GC_RUNTIME", root);
		expect(() =>
			assertSupportedRawXmlTreeVersions(
				'<PathOfBuilding2><Tree><Spec treeVersion="9_9"/></Tree></PathOfBuilding2>',
				{
					pob2Commit: "test",
					held: ["9_9"],
				},
			),
		).toThrow(UnsupportedTreeVersionError);
		expect(() => assertBuildFileGuidesSupported(["1_0"])).toThrow(
			BuildFileGuideError,
		);
		expect(() => assertBuildFileGuidesSupported(["9_9"])).not.toThrow();
	});
});
