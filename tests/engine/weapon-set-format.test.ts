import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { activeWeaponSet } from "../../src/diff/weaponsets.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-30 target tests (spec/R-30.md): F1's user build (weapon set 2 active) saved the v0.25 way.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const f1Guide = xmlOf("F1/guide.txt");
const f1User = xmlOf("F1/user.txt");
const toV025 = (xml: string) =>
	xml.replace(
		/<(Items|ItemSet)(\s[^<>]*?)\s*useSecondWeaponSet="(true|false)"([^<>]*)>/g,
		(_m, tag: string, a: string, v: string, b: string) =>
			`<${tag}${a}${b} weaponSet="${v === "true" ? 2 : 1}">`,
	);
const f1UserV025 = toV025(f1User);

describe("R-30 weapon set format (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-30] the rewrite drops useSecondWeaponSet and the original F1 user is on weapon set 2", () => {
		expect(activeWeaponSet(f1User)).toBe(2);
		expect(f1UserV025).not.toContain("useSecondWeaponSet");
		expect(f1UserV025.match(/weaponSet="2"/g)?.length).toBe(2);
	});

	test.fails("[R-30] F1 with the user saved in the v0.25 format gives a report deep-equal to the original", async () => {
		const original = await compareReport(host, f1Guide, f1User);
		const v025 = await compareReport(host, f1Guide, f1UserV025);
		expect(v025).toEqual(original);
	}, 240_000);
});
