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

// R-34 1.0 hold (spec/R-34.md): a PoB2 runtime that ships tree 1_0 must not make the tool accept
// 1.0 builds or `.build` guides until the hold is lifted on purpose (pin bump first, then goldens
// re-read and three-weapon-set support). Target tests written by Claude before the implementation.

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

describe("R-34 1.0 hold", () => {
	test.fails("[R-34] a runtime that ships 1_0 does not list it as supported while it is held", () => {
		const root = fakeRuntime(["0_4", "0_5", "1_0"]);
		expect(loadSupportedTreeVersions(join(root, "pob2"))).toEqual([
			"0_4",
			"0_5",
		]);
	});

	test.fails("[R-34] on such a runtime the guard refuses a 1_0 build and the .build gate stays shut", () => {
		const root = fakeRuntime(["0_5", "1_0"]);
		vi.stubEnv("POE2GC_RUNTIME", root);
		expect(() =>
			assertSupportedRawXmlTreeVersions(
				'<PathOfBuilding2><Tree><Spec treeVersion="1_0"/></Tree></PathOfBuilding2>',
				{
					pob2Commit: "test",
				},
			),
		).toThrow(UnsupportedTreeVersionError);
		expect(() => assertBuildFileGuidesSupported()).toThrow(BuildFileGuideError);
	});
});
