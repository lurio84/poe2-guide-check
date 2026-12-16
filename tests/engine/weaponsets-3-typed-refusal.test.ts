import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { ParseError } from "../../src/parse.ts";
import { UnsupportedMainSkillWeaponSetError } from "../../src/weapon-set-format.ts";

const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));
const manifold = xmlOf("unit/manifold-master.txt");
const f4User = xmlOf("F4/user.txt");
const pounce = manifold.replace(/mainSocketGroup="\d+"/, 'mainSocketGroup="6"');

describe("R-33d typed refusal (engine)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-33d] a main skill used only in weapon set 3 throws the typed error with the unchanged message", async () => {
		const err = await compareReport(host, pounce, f4User).catch((e) => e);
		expect(err).toBeInstanceOf(UnsupportedMainSkillWeaponSetError);
		expect(err).toBeInstanceOf(ParseError);
		expect((err as Error).message).toBe(
			"Guide build's main skill is used only in the third weapon set, which this tool does not support yet.",
		);
		const user = await compareReport(host, f4User, pounce).catch((e) => e);
		expect(user).toBeInstanceOf(UnsupportedMainSkillWeaponSetError);
		expect((user as Error).message).toContain("User build's main skill");
	}, 600_000);
});
