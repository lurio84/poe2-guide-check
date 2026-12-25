import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { loadToolInfo, shortPob2, toolFooter } from "../../src/version.ts";

test("[R-11] the footer names the Path of Building 2 release the README names, and the pinned commit", () => {
	const release = /calculated with Path of Building 2 (v[\d.]+\d)/.exec(
		readFileSync("README.md", "utf8"),
	)?.[1];
	const tool = loadToolInfo();
	expect(release).toBeDefined();
	expect(toolFooter(tool)).toBe(
		`poe2-guide-check ${tool.version} · Path of Building 2 ${release} (${tool.pob2Commit.slice(0, 8)})`,
	);
	expect(shortPob2(tool.pob2Commit)).toBe(
		`${release} ${tool.pob2Commit.slice(0, 8)}`,
	);
});

test("[R-11] the full hash stays in the tool's data, for the JSON", () => {
	const pins = JSON.parse(readFileSync("pins.json", "utf8")) as {
		pob2: { commit: string };
	};
	expect(pins.pob2.commit).toMatch(/^[0-9a-f]{40}$/);
	expect(loadToolInfo().pob2Commit).toBe(pins.pob2.commit);
});

test("[R-11] a commit without a known release shows alone, at most 8 characters of it", () => {
	expect(shortPob2("0123456789abcdef0123456789abcdef01234567")).toBe(
		"01234567",
	);
	expect(toolFooter({ version: "1.0.0", pob2Commit: "0000000" })).toBe(
		"poe2-guide-check 1.0.0 · Path of Building 2 0000000",
	);
});
