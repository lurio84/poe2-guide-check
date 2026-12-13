import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-33b rule 1 (spec/R-33.md): a build with set-3 passives is refused at the current pin.
// The pinned PoB reads <WeaponSet3> as allocMode 3 (PassiveSpec.lua:157, WeaponSet(%d)).
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const f1Guide = xmlOf("F1/guide.txt");
const f1User = xmlOf("F1/user.txt");
/**
 * Moves the set-1 branch 62464 (Evasion) + 17854 (Escape Velocity) to a new weapon set 3.
 * 62464 links to the allocated mode-0 node 35901 and 17854 hangs only off 62464, so PoB keeps
 * every node allocated (all 197, both now allocMode 3). A lone node does not work in F1: every
 * set-1 node next to a mode-0 node has a set-1 dependent, which PoB drops (e.g. 331 alone).
 */
const SET3_NODES = ["17854", "62464"];
const withSet3 = (xml: string) => {
	let removed = 0;
	const moved = xml.replace(
		/<WeaponSet1 nodes="([^"]*)"/,
		(_m, ids: string) => {
			const kept = ids.split(",").filter((id) => !SET3_NODES.includes(id));
			removed = ids.split(",").length - kept.length;
			return `<WeaponSet1 nodes="${kept.join(",")}"`;
		},
	);
	if (removed !== SET3_NODES.length)
		throw new Error("fixture changed: nodes 17854 and 62464 not in WeaponSet1");
	return moved.replace(
		/(<WeaponSet1 [^>]*\/>)/,
		`$1<WeaponSet3 nodes="${SET3_NODES.join(",")}"/>`,
	);
};

describe("R-33b three weapon sets refused (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-33b] the set-3 rewrite adds one WeaponSet3 element", () => {
		expect(
			withSet3(f1User).match(/<WeaponSet3 nodes="17854,62464"\/>/g)?.length,
		).toBe(1);
	});

	test.fails("[R-33b] a user build with set-3 passives is refused, naming the user", async () => {
		await expect(
			compareReport(host, f1Guide, withSet3(f1User)),
		).rejects.toThrow(
			"User build has a third weapon set, which this tool does not support yet.",
		);
	}, 240_000);
});
