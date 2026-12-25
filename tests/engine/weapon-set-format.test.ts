import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { activeWeaponSet } from "../../src/diff/weaponsets.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-30 target tests (spec/R-30.md): a build on weapon set 2 saved both ways gives the same results.
// The 1.0 fixtures already use the v0.25 `weaponSet="1|2"` format, so the older format is the in-test
// twin: F4's user (swap weapons Lifesprig + Corpse Emblem) switched to weapon set 2, then rewritten to
// `useSecondWeaponSet`. Was F1's user (0.5, saved with useSecondWeaponSet="true"), migrated 2026-12-21.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
/** Applies a string replacement and checks it matched exactly once. */
const replaceOnce = (xml: string, from: string, to: string) => {
	const parts = xml.split(from);
	if (parts.length !== 2)
		throw new Error(`expected one match of ${from}, got ${parts.length - 1}`);
	return parts.join(to);
};
const f4Guide = xmlOf("F4/guide.txt");
const f4User = xmlOf("F4/user.txt");
/** F4 user on weapon set 2, in the v0.25 format the fixture uses. */
const f4UserSet2 = replaceOnce(
	replaceOnce(
		f4User,
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="1">',
		'<Items activeItemSet="1" showStatDifferences="true" weaponSet="2">',
	),
	'<ItemSet id="1" title="Default" weaponSet="1">',
	'<ItemSet id="1" title="Default" weaponSet="2">',
);
let legacyTags = 0;
const toLegacy = (xml: string) =>
	xml.replace(
		/<(Items|ItemSet)(\s[^<>]*?)\s*weaponSet="([12])"([^<>]*)>/g,
		(_m, tag: string, a: string, v: string, b: string) => {
			legacyTags += 1;
			return `<${tag}${a}${b} useSecondWeaponSet="${v === "2" ? "true" : "false"}">`;
		},
	);
const f4UserLegacy = toLegacy(f4UserSet2);

describe("R-30 weapon set format (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-30] the legacy twin uses useSecondWeaponSet on both tags and both forms read weapon set 2", () => {
		expect(legacyTags).toBe(2);
		expect(activeWeaponSet(f4User)).toBe(1);
		expect(activeWeaponSet(f4UserSet2)).toBe(2);
		expect(activeWeaponSet(f4UserLegacy)).toBe(2);
		expect(f4UserLegacy).not.toMatch(/\sweaponSet="/);
		expect(f4UserLegacy.match(/useSecondWeaponSet="true"/g)?.length).toBe(2);
	});

	test("[R-30] F4 with the user on set 2 saved in the v0.25 format gives a report deep-equal to the useSecondWeaponSet twin", async () => {
		const legacy = await compareReport(host, f4Guide, f4UserLegacy);
		const v025 = await compareReport(host, f4Guide, f4UserSet2);
		expect(v025).toEqual(legacy);
	}, 240_000);

	test("[R-30] guide whose R-19-selected <ItemSet> has weaponSet=3 is refused before engine load", async () => {
		// F4's guide has one item set (id 1), so id 2 is free.
		const guideWithSet3 = replaceOnce(
			f4Guide,
			"</Items>",
			'<ItemSet id="2" title="Set3" weaponSet="3"><Slot name="Weapon 1" itemId="0"/></ItemSet></Items>',
		);
		await expect(
			compareReport(host, guideWithSet3, f4User, {
				guideSets: { items: "2" },
			}),
		).rejects.toThrow(
			"Guide build has weapon set 3 active, which this tool does not support yet. In Path of Building 2, switch to weapon set 1 or 2 and copy the code again.",
		);
	});

	test("[R-30] un-normalized v0.25 build loaded straight through EngineHost.call('load') reads weapon set 2", async () => {
		const keys = ["Life", "TotalEHP", "CombinedDPS", "TotalDPS"];
		const calcOf = async (xml: string, name: string) => {
			const { buildId } = await host.call<{ buildId: number }>("load", {
				xml,
				name,
			});
			return (
				await host.call<{ output: Record<string, number> }>("calc", {
					buildId,
					keys,
				})
			).output;
		};
		const legacyCalc = await calcOf(f4UserLegacy, "f4-legacy");
		const v025Calc = await calcOf(f4UserSet2, "f4-v025");
		expect(v025Calc).toEqual(legacyCalc);
		// Set 2 really differs from set 1 here (probed 2026-12-21: CombinedDPS 5361.8 vs 9186.3), so
		// reading set 1 by mistake would fail the equality above.
		expect((await calcOf(f4User, "f4-set1")).CombinedDPS).not.toBe(
			legacyCalc.CombinedDPS,
		);
	}, 120_000);
});
