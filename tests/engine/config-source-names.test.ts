import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import {
	COMBO_MAXIMUM_SUPPORTS,
	DEFAULT_ATTACKS,
} from "../../src/config/rules.ts";
import { runtimePaths } from "../../src/engine/paths.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-09w (spec/R-09.md): the two lists behind the source texts are PoB2's own, and what a real report says.
const data = join(runtimePaths().pob2, "src", "Data");

describe("names behind the source texts (R-09w)", () => {
	afterAll(shutdownReportHost);

	test("[R-09w] the supports that set a Combo maximum are all PoB2 has", () => {
		const dir = join(data, "Skills");
		const gems = readdirSync(dir).flatMap((f) =>
			readFileSync(join(dir, f), "utf8")
				.split(/^skills\[/m)
				.filter((t) => t.includes('"skill_maximum_number_of_combo_stacks"'))
				.map((t) => /\n\tname = "([^"]+)"/.exec(t)?.[1]),
		);
		expect([...new Set(gems)].sort()).toEqual(
			[...COMBO_MAXIMUM_SUPPORTS].sort(),
		);
	});

	test("[R-09w] the default attacks are PoB2's", () => {
		const names = [
			...readFileSync(join(data, "Gems.lua"), "utf8").matchAll(
				/\tname = "([^"]+)",\s*baseTypeName = "[^"]*",\s*gameId = "Metadata\/Items\/Gem\/SkillGemPlayerDefault/g,
			),
		].map((m) => m[1] as string);
		expect([...new Set(names)].sort()).toEqual([...DEFAULT_ATTACKS].sort());
	});

	test("[R-09w] F7: the report lists the sources both builds hold", async () => {
		const { realisticConfig } = await fixtureReport("F7", "pinnacle-boss");
		expect(realisticConfig?.inBoth).toContain("Orb of Storms");
	}, 300_000);
});
