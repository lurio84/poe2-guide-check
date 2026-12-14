import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { readFacts } from "../../src/diff/index.ts";
import { hasThreeSets } from "../../src/diff/weaponsets.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-33c (spec/R-33.md): the facts carry PoB2's own weapon-set count,
// `build.itemsTab:GetWeaponSetCount()`, read after the build's calcs ran.
// Probed 2026-12-14 at the pinned PoB2 3d6df1a: 2 on every F1-F3 build, 3 when the active
// item set is saved with weaponSet="3" (and 3 on two real tree-1_0 Master at Arms saves
// through the AdditionalWeaponSet flag, which CI cannot load while tree 1_0 is held, R-34).
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
type Loaded = { buildId: number };

/** Saves F1 user's only item set as active weapon set 3 (PoB reads `weaponSet` on <ItemSet>). */
const withActiveSet3 = (xml: string) => {
	const re = /<ItemSet id="1"([^>]*)>/;
	if (!re.test(xml)) throw new Error('fixture changed: no <ItemSet id="1">');
	return xml.replace(re, '<ItemSet id="1"$1 weaponSet="3">');
};

describe("R-33c weapon-set count from PoB (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	const factsOf = async (xml: string) => {
		const b = await host.call<Loaded>("load", { xml });
		return readFacts(host, b.buildId);
	};

	test.fails("[R-33c] every F1-F3 guide and user build reports weaponSetCount 2", async () => {
		for (const pair of ["F1", "F2", "F3"]) {
			for (const side of ["guide", "user"]) {
				const f = await factsOf(xmlOf(`${pair}/${side}.txt`));
				expect(f.items.weaponSetCount, `${pair} ${side}`).toBe(2);
				expect(hasThreeSets(f), `${pair} ${side}`).toBe(false);
			}
		}
	}, 120_000);

	test.fails("[R-33c] F1 user saved with active weapon set 3 reports weaponSetCount 3", async () => {
		const xml = withActiveSet3(xmlOf("F1/user.txt"));
		expect(xml.match(/weaponSet="3"/g)?.length).toBe(1);
		const f = await factsOf(xml);
		expect(f.items.weaponSetCount).toBe(3);
		expect(hasThreeSets(f)).toBe(true);
	}, 60_000);
});
