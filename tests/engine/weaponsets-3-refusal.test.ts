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
/** Moves main-tree node 331 from weapon set 1 to a new weapon set 3. */
const withSet3 = (xml: string) => {
	const moved = xml.replace('<WeaponSet1 nodes="331,', '<WeaponSet1 nodes="');
	if (moved === xml)
		throw new Error("fixture changed: node 331 not first in WeaponSet1");
	return moved.replace(/(<WeaponSet1 [^>]*\/>)/, '$1<WeaponSet3 nodes="331"/>');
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
		expect(withSet3(f1User).match(/<WeaponSet3 nodes="331"\/>/g)?.length).toBe(
			1,
		);
	});

	test.fails("[R-33b] a user build with set-3 passives is refused, naming the user", async () => {
		await expect(
			compareReport(host, f1Guide, withSet3(f1User)),
		).rejects.toThrow(
			"User build has a third weapon set, which this tool does not support yet.",
		);
	}, 240_000);
});
