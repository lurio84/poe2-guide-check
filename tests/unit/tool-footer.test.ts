import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { loadToolInfo, toolFooter } from "../../src/version.ts";

test("[R-11] the footer names the Path of Building 2 release the README names, and the pinned commit", () => {
	const release = /calculated with Path of Building 2 (v[\d.]+\d)/.exec(
		readFileSync("README.md", "utf8"),
	)?.[1];
	const tool = loadToolInfo();
	expect(release).toBeDefined();
	expect(toolFooter(tool)).toBe(
		`poe2-guide-check ${tool.version} · Path of Building 2 ${release} (${tool.pob2Commit})`,
	);
});

test("[R-11] a commit without a known release shows alone", () => {
	expect(toolFooter({ version: "1.0.0", pob2Commit: "0000000" })).toBe(
		"poe2-guide-check 1.0.0 · Path of Building 2 0000000",
	);
});
