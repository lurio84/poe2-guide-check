import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { runtimePaths } from "../../src/engine/paths.ts";
import { TWO_HANDED_BASES } from "../../src/report/two-handed.ts";

const { bases } = (await import(
	pathToFileURL(resolve("scripts/art/pob.mjs")).href
)) as {
	bases: (src: string) => { name: string; type: string; h: number }[];
};

// src/report/two-handed.ts is generated (scripts/art/build.mjs): a pin with new two-handed bases needs a new one,
// or the HTML report draws an empty off-hand next to them.
test("[R-11-html] the two-handed bases are the pinned Path of Building 2's", () => {
	const pinned = bases(join(runtimePaths().pob2, "src"))
		.filter((b) => b.h === 2 && b.type !== "Bow")
		.map((b) => b.name);
	expect([...TWO_HANDED_BASES].sort()).toEqual([...new Set(pinned)].sort());
});
