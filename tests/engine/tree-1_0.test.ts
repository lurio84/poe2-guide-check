import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { readFacts } from "../../src/diff/index.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-34 rule 3 (spec/R-34.md): with the hold lifted, tree-1_0 builds load and compare at the pin.
// F4 is the first 1.0 pair; manifold-master.txt is a real Master at Arms save whose third weapon
// set comes only from the AdditionalWeaponSet flag (active set 1, no set-3 passives needed):
// probed 2026-12-14 at 3d6df1a, GetWeaponSetCount() = 3 (R-33c), refused by R-33b.
const code = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const f4Guide = code("F4/guide.txt");
const f4User = code("F4/user.txt");
const manifold = code("unit/manifold-master.txt");
type Loaded = { buildId: number };

describe("tree 1_0 accepted (R-34 lift)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-34] the F4 pair is tree 1_0 on both sides and compares without a refusal", async () => {
		for (const xml of [f4Guide, f4User]) {
			expect(new Set(xml.match(/treeVersion="[^"]+"/g))).toEqual(
				new Set(['treeVersion="1_0"']),
			);
		}
		const r = await compareReport(host, f4Guide, f4User);
		expect(r.rows.length).toBeGreaterThan(0);
		for (const row of r.rows) {
			for (const v of [row.dps, row.dpsPercent, row.ehp, row.ehpPercent]) {
				expect(Number.isFinite(v), row.key).toBe(true);
			}
		}
		// The guide's main skill reads as Thrashing Vines on both sides (mainSocketGroup 5).
		expect(r.mainSkill.guide.gem).toBe("Thrashing Vines");
		expect(r.mainSkill.user.gem).toBe("Thrashing Vines");
		expect(r.unrecognised).toBeUndefined();
	}, 300_000);

	test("[R-33c] the real Manifold Master save reports weaponSetCount 3 at active set 1", async () => {
		expect(manifold).toMatch(/treeVersion="1_0"/);
		const b = await host.call<Loaded>("load", { xml: manifold });
		const f = await readFacts(host, b.buildId);
		expect(f.items.weaponSetCount).toBe(3);
	}, 120_000);

	test("[R-33b] the real Manifold Master save is refused on either side", async () => {
		await expect(compareReport(host, manifold, f4User)).rejects.toThrow(
			"Guide build has a third weapon set, which this tool does not support yet.",
		);
		await expect(compareReport(host, f4Guide, manifold)).rejects.toThrow(
			"User build has a third weapon set, which this tool does not support yet.",
		);
	}, 300_000);
});
