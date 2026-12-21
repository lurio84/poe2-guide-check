import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-33b rule 1, replaced by R-33d rule 1 (spec/R-33.md): a build with set-3 passives whose main
// skill is in set 1 is accepted.
// The pinned PoB reads <WeaponSet3> as allocMode 3 (PassiveSpec.lua:157, WeaponSet(%d)).
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const f6Guide = xmlOf("F6/guide.txt");
const f6User = xmlOf("F6/user.txt");
/**
 * Moves the F6 user's whole set-1 cluster (11252, 25070, 25361, 32903, 39911) to a new weapon set 3.
 * PoB keeps every node allocated (all 141, the five now allocMode 3; probed 2026-12-21). A partial
 * move does not work in F6: every smaller subset loses nodes that hang off the moved ones
 * (e.g. 11252 alone: 139 left). Was F1 user 17854 + 62464 (0.5 tree).
 */
const SET3_NODES = ["11252", "25070", "25361", "32903", "39911"];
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
		throw new Error(
			`fixture changed: nodes ${SET3_NODES.join(", ")} not all in WeaponSet1`,
		);
	const out = moved.replace(
		/(<WeaponSet1 [^>]*\/>)/,
		`$1<WeaponSet3 nodes="${SET3_NODES.join(",")}"/>`,
	);
	if (out === moved) throw new Error("fixture changed: no <WeaponSet1 .../>");
	return out;
};

describe("R-33d set-3 passives accepted (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-33b] the set-3 rewrite adds one WeaponSet3 element", () => {
		expect(
			withSet3(f6User).match(
				/<WeaponSet3 nodes="11252,25070,25361,32903,39911"\/>/g,
			)?.length,
		).toBe(1);
	});

	test("[R-33d] a user build with set-3 passives and its main skill in set 1 compares", async () => {
		const r = await compareReport(host, f6Guide, withSet3(f6User));
		expect(r.tree?.user.weaponSet3Points).toBe(5);
	}, 240_000);
});
