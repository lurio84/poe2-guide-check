import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
	tree10Builds,
	treeOldBuilds,
	treeRefusalFields,
} from "../../browser/worker/tree-refusal.ts";
import { decodeShareCode } from "../../src/decode.ts";
import {
	assertComparedTreeVersion,
	assertSupportedTreeVersions,
	loadComparableTreeVersions,
	UnsupportedTreeVersionError,
} from "../../src/version.ts";

// R-06 in the browser app: a build on a passive tree newer than this version supports gets its own
// card (protocol.md `tree10`), and since R-34 item 7 a build on an Early Access 0.x tree gets
// another (`treeOld`). The page maps each to fixed text and a fixed event. Since 2026-12-21 the
// builds are F4 (1_0 on both sides) and the refused newer tree is a fictitious 1_1+.

const SUPPORTED = ["1_0"];
const fixture = (name: string, pair = "F4") =>
	decodeShareCode(
		readFileSync(
			new URL(`../fixtures/${pair}/${name}.txt`, import.meta.url),
			"utf8",
		).trim(),
	);
const GUIDE = fixture("guide");
const USER = fixture("user");
/** F6's guide: active spec 1 on 1_0, specs 2-6 on 0_5 (old levelling trees of a real 1.0 guide). */
const F6_GUIDE = fixture("guide", "F6");
const withActiveSpec = (xml: string, id: string) => {
	const out = xml.replace(/(<Tree[^>]*\bactiveSpec=")\d+"/, `$1${id}"`);
	expect(out).not.toBe(xml);
	return out;
};
/** F4's XML with every spec moved to another tree version (the fixture itself stays untouched). */
const onTree = (xml: string, version: string) => {
	const out = xml.replace(/treeVersion="[^"]*"/g, `treeVersion="${version}"`);
	expect(out).not.toBe(xml);
	return out;
};

const page = (path: string) =>
	readFileSync(new URL(`../../browser/page/${path}`, import.meta.url), "utf8");

describe("R-06 browser app: 1.0 tree refusal", () => {
	test("[R-06] F4 with a newer 1.x tree is refused by the guard (the case the 1.0 card covers)", () => {
		expect(() =>
			assertSupportedTreeVersions(onTree(USER, "1_1"), {
				supported: SUPPORTED,
			}),
		).toThrow(UnsupportedTreeVersionError);
	});

	test("[R-06] tree10 names the builds on a refused 1.x tree", () => {
		expect(tree10Builds(GUIDE, onTree(USER, "1_1"), SUPPORTED)).toBe("user");
		expect(tree10Builds(onTree(GUIDE, "1_1"), USER, SUPPORTED)).toBe("guide");
		expect(
			tree10Builds(onTree(GUIDE, "1_2"), onTree(USER, "1_1"), SUPPORTED),
		).toBe("both");
	});

	test("[R-06] no tree10 for supported trees, 0.x trees, or a newer 1.x tree once supported", () => {
		expect(tree10Builds(GUIDE, USER, SUPPORTED)).toBeNull();
		expect(tree10Builds(GUIDE, onTree(USER, "0_5"), SUPPORTED)).toBeNull();
		expect(
			tree10Builds(GUIDE, onTree(USER, "1_1"), [...SUPPORTED, "1_1"]),
		).toBeNull();
	});

	test("[R-34] treeOld names the builds whose compared (active) spec is an Early Access 0.x tree, never a 1.x one", () => {
		expect(treeOldBuilds(GUIDE, onTree(USER, "0_5"))).toBe("user");
		expect(treeOldBuilds(onTree(GUIDE, "0_1"), USER)).toBe("guide");
		expect(treeOldBuilds(onTree(GUIDE, "0_4"), onTree(USER, "0_9"))).toBe(
			"both",
		);
		expect(treeOldBuilds(GUIDE, USER)).toBeNull();
		expect(treeOldBuilds(GUIDE, onTree(USER, "1_1"))).toBeNull();
		// A compared spec without treeVersion is PoB2's default tree 0_1.
		expect(
			treeOldBuilds(GUIDE, USER.replace(/\s+treeVersion="[^"]*"/g, "")),
		).toBe("user");
	});

	test("[R-34] an F6-like guide (active 1_0, inactive 0_5 levelling trees) gets no card; with a 0_5 spec active it gets treeOld", () => {
		expect(F6_GUIDE).toMatch(/treeVersion="0_5"/);
		expect(treeOldBuilds(F6_GUIDE, USER)).toBeNull();
		expect(treeOldBuilds(USER, F6_GUIDE)).toBeNull();
		expect(treeOldBuilds(withActiveSpec(F6_GUIDE, "2"), USER)).toBe("guide");
		expect(treeOldBuilds(GUIDE, withActiveSpec(F6_GUIDE, "6"))).toBe("user");
	});

	test("[R-34] the worker sends one field from the real checks: treeOld wins over tree10", () => {
		const refusal = (g: string, u: string) => {
			let caught: unknown;
			try {
				assertSupportedTreeVersions(g, { label: "Guide build" });
				assertSupportedTreeVersions(u, { label: "User build" });
				assertComparedTreeVersion(g, { label: "Guide build" });
				assertComparedTreeVersion(u, { label: "User build" });
			} catch (err) {
				caught = err;
			}
			expect(caught).toBeInstanceOf(UnsupportedTreeVersionError);
			return treeRefusalFields(caught, g, u);
		};
		expect(loadComparableTreeVersions()).toEqual(["1_0"]);
		expect(refusal(GUIDE, onTree(USER, "0_5"))).toEqual({ treeOld: "user" });
		expect(refusal(onTree(GUIDE, "0_4"), onTree(USER, "0_5"))).toEqual({
			treeOld: "both",
		});
		// The guard stops on the guide's newer tree first; the user's 0.x tree still picks the 0.x card.
		expect(refusal(onTree(GUIDE, "1_1"), onTree(USER, "0_5"))).toEqual({
			treeOld: "user",
		});
		expect(refusal(GUIDE, onTree(USER, "1_1"))).toEqual({ tree10: "user" });
		expect(refusal(withActiveSpec(F6_GUIDE, "3"), USER)).toEqual({
			treeOld: "guide",
		});
		expect(treeRefusalFields(new Error("other"), GUIDE, USER)).toBeUndefined();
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
			"fail(m.code, m.message, m.reusable === true, m.tree10, m.treeOld)",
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

	test("[R-34] with the guide's stages listed, the card says to pick another one", () => {
		const oldTodo = new Function(
			`${/TREE-OLD:start[^\n]*\n([\s\S]*?)\/\/ TREE-OLD:end/.exec(page("index.html"))?.[1]}\nreturn oldTodo;`,
		)() as (side: string, listed: boolean, choice: string) => string;
		// no list yet, or one stage only: another code
		expect(oldTodo("guide", false, "saved")).toMatch(/^Use a version/);
		for (const side of ["guide", "both"]) {
			expect(oldTodo(side, true, "")).toContain("Pick another guide stage");
			expect(oldTodo(side, true, "each")).toContain("Pick the parts");
			expect(oldTodo(side, true, "s1")).toContain(
				"The only guide stage that can be compared is now selected under the guide's code: compare again.",
			);
			for (const choice of ["", "each", "s1"])
				expect(oldTodo(side, true, choice)).not.toContain("Use a version");
		}
		// the character has no stages: what to do about it does not change
		const character = oldTodo("user", false, "saved");
		expect(character).toMatch(/^Import your character again/);
		expect(oldTodo("user", true, "")).toBe(character);
		expect(oldTodo("both", true, "")).toContain(character);
	});

	test("[R-34] the page maps treeOld to the Early Access card: fixed text, one fixed event, no build data", () => {
		const html = page("index.html");
		const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
		expect(script).toMatch(/const FAIL_KINDS = \[[^\]]*"unsupported_tree_0_x"/);
		expect(script).toContain(
			'const tOld = code === "unsupported_tree" && ["guide", "user", "both"].includes(treeOld) ? treeOld : null;',
		);
		expect(script).toContain(
			'const kindCode = tOld ? "unsupported_tree_0_x" : t10 ? "unsupported_tree_1_0" : code;',
		);
		expect(script).toContain('title: "Early Access build not supported"');
		expect(script).toContain(
			'user: "Your build uses an Early Access (0.x) passive tree."',
		);
		expect(script).toContain(
			'why: "This tool compares Path of Exile 2 1.0 builds."',
		);
		// The card sets only fixed strings and empties the guard's detail line (it names the version).
		const card =
			/if \(tOld\) \{([\s\S]*?)\} else if \(t10\)/.exec(script)?.[1] ?? "";
		expect(card).toContain('n.textContent = "";');
		expect(card).not.toMatch(/detail|message/);
		expect(page("protocol.md")).toMatch(
			/`treeOld`[^\n]*"guide"\|"user"\|"both"[^\n]*report-failed-unsupported_tree_0_x/,
		);
	});
});
