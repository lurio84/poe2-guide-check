import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { tree10Builds } from "../../browser/worker/tree-refusal.ts";
import { decodeShareCode } from "../../src/decode.ts";
import {
	assertSupportedTreeVersions,
	UnsupportedTreeVersionError,
} from "../../src/version.ts";

// R-06 in the browser app: a build on the Path of Exile 2 1.0 tree gets its own card. The worker
// says which builds (protocol.md `tree10`); the page maps that to fixed text and a fixed event.

const SUPPORTED = ["0_1", "0_2", "0_3", "0_4", "0_5"];
const fixture = (name: string) =>
	decodeShareCode(
		readFileSync(
			new URL(`../fixtures/F1/${name}.txt`, import.meta.url),
			"utf8",
		).trim(),
	);
const GUIDE = fixture("guide");
const USER = fixture("user");
/** F1's XML with every spec moved to another tree version (the fixture itself stays untouched). */
const onTree = (xml: string, version: string) => {
	const out = xml.replace(/treeVersion="[^"]*"/g, `treeVersion="${version}"`);
	expect(out).not.toBe(xml);
	return out;
};

const page = (path: string) =>
	readFileSync(new URL(`../../browser/page/${path}`, import.meta.url), "utf8");

describe("R-06 browser app: 1.0 tree refusal", () => {
	test("[R-06] F1 with a 1_0 tree is refused by the guard (the case the 1.0 card covers)", () => {
		expect(() =>
			assertSupportedTreeVersions(onTree(USER, "1_0"), {
				supported: SUPPORTED,
			}),
		).toThrow(UnsupportedTreeVersionError);
	});

	test("[R-06] tree10 names the builds on a refused 1.0 tree", () => {
		expect(tree10Builds(GUIDE, onTree(USER, "1_0"), SUPPORTED)).toBe("user");
		expect(tree10Builds(onTree(GUIDE, "1_0"), USER, SUPPORTED)).toBe("guide");
		expect(
			tree10Builds(onTree(GUIDE, "1_2"), onTree(USER, "1_0"), SUPPORTED),
		).toBe("both");
	});

	test("[R-06] no tree10 for 0.x trees, newer 0.x trees, or a 1.0 tree once supported", () => {
		expect(tree10Builds(GUIDE, USER, SUPPORTED)).toBeNull();
		expect(tree10Builds(GUIDE, onTree(USER, "0_9"), SUPPORTED)).toBeNull();
		expect(
			tree10Builds(GUIDE, onTree(USER, "1_0"), [...SUPPORTED, "1_0"]),
		).toBeNull();
	});

	test("[R-06] the page maps tree10 to fixed text and one fixed event, never the version", () => {
		const html = page("index.html");
		const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
		expect(script).toMatch(/const FAIL_KINDS = \[[^\]]*"unsupported_tree_1_0"/);
		expect(script).toContain(
			'["guide", "user", "both"].includes(tree10) ? tree10 : null',
		);
		expect(script).toContain(
			'count("report-failed-" + (FAIL_KINDS.includes(kindCode) ? kindCode : "other"), true)',
		);
		expect(script).toContain(
			"fail(m.code, m.message, m.reusable === true, m.tree10)",
		);
		for (const side of ["guide", "user", "both"])
			expect(script).toMatch(
				new RegExp(
					`\\b${side}: "[^"]*newer passive tree than this version of the tool supports\\.`,
				),
			);
		expect(script).toContain(
			"https://github.com/lurio84/poe2-guide-check/releases",
		);
		// Re-exporting a newer build from PoB2 does not help, so the generic card must not say so.
		expect(script).not.toContain("Export the build again");
		expect(page("protocol.md")).toMatch(
			/`tree10`[^\n]*"guide"\|"user"\|"both"/,
		);
	});
});
