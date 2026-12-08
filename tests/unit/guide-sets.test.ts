import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { parseCliArgs } from "../../src/cli.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { parseBuild } from "../../src/parse.ts";

// R-19 target tests. The module does not exist yet: a variable path keeps typecheck green.
const modPath = "../../src/guide-sets.ts";
const load = async () => await import(modPath);

const multiset = decodeShareCode(
	readFileSync("tests/fixtures/unit/multiset-gemling.txt", "utf8"),
);

describe("R-19 guide set selection (unit)", () => {
	test.fails("[R-19] ids select each kind; kinds left out keep the active set", async () => {
		const { applyGuideSets } = await load();
		const out: string = applyGuideSets(multiset, { tree: "5", items: "1" });
		const a = parseBuild(out).active;
		// Probe 2026-12-08: the fixture's active sets are spec 3, skillSet 4, itemSet 4, configSet 4.
		expect(a).toEqual({
			specId: "5",
			skillSetId: "4",
			itemSetId: "1",
			configSetId: "4",
		});
	});

	test.fails("[R-19] titles resolve per kind, never by position across kinds", async () => {
		const { applyGuideSets } = await load();
		const info = parseBuild(multiset);
		const itemAct4 = info.itemSets.find((s) => s.title === "Act4");
		const specAct4 = info.specs.find((s) => s.title === "Act4");
		expect(itemAct4?.id).toBe("3"); // probe: item sets are ordered Act1, Act2, Act4, Act3, Act5
		const out: string = applyGuideSets(multiset, {
			tree: "act4",
			items: " Act4 ",
		});
		const a = parseBuild(out).active;
		expect(a.itemSetId).toBe("3");
		expect(a.specId).toBe(specAct4?.id);
	});

	test.fails("[R-19] unknown or ambiguous values throw and list every set", async () => {
		const { applyGuideSets } = await load();
		expect(() => applyGuideSets(multiset, { items: "9" })).toThrow(/item set/i);
		expect(() => applyGuideSets(multiset, { items: "9" })).toThrow(/"Act5"/);
		expect(() => applyGuideSets(multiset, { tree: "0" })).toThrow(
			/passive tree/i,
		);
		const dup = multiset.replace(/(<ItemSet[^>]*title=")Act2"/, '$1Act1"');
		expect(dup).not.toBe(multiset);
		expect(() => applyGuideSets(dup, { items: "Act1" })).toThrow(/Act1/);
	});

	test.fails("[R-19] a missing active attribute is added; no selection leaves the XML unchanged", async () => {
		const { applyGuideSets } = await load();
		expect(applyGuideSets(multiset, {})).toBe(multiset);
		const bare = multiset.replace(/\sactiveItemSet="[^"]*"/, "");
		expect(bare).not.toBe(multiset);
		const out: string = applyGuideSets(bare, { items: "5" });
		expect(parseBuild(out).active.itemSetId).toBe("5");
	});

	test.fails("[R-19] CLI flags map to guideSets", () => {
		const r = parseCliArgs([
			"g.txt",
			"u.txt",
			"--guide-tree",
			"2",
			"--guide-items",
			"Act1",
		]) as Record<string, unknown>;
		expect(r.kind).toBe("run");
		expect(r.guideSets).toEqual({ tree: "2", items: "Act1" });
	});
});
