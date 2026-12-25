import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { handleCompareBuilds, shutdownEngine } from "../../src/mcp/compare.ts";

// R-17w (spec/R-17.md) through the MCP tool's handler: `main_skill` is its fifth argument.

const code = (side: string) =>
	readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8").trim();

const compare = async (mainSkill?: string) => {
	const r = await handleCompareBuilds(
		code("guide"),
		code("user"),
		"none",
		undefined,
		mainSkill,
	);
	return {
		isError: "isError" in r && r.isError,
		text: r.content[0]?.text ?? "",
	};
};

describe("[R-17w] main_skill in the MCP tool", () => {
	afterAll(shutdownEngine);

	test("[R-17w] compares on that skill, in report files of its own", async () => {
		const saved = JSON.parse((await compare()).text);
		const picked = JSON.parse((await compare("Entangle")).text);
		expect(saved.mainSkill.user.gem).toBe("Thrashing Vines");
		expect(saved).not.toHaveProperty("mainSkillChoice");
		expect(picked.mainSkill.user.gem).toBe("Entangle");
		expect(picked.mainSkillChoice).toBe(
			"Your main skill: Entangle (your choice; your code was saved with Thrashing Vines).",
		);
		expect(picked.path).not.toBe(saved.path);
		expect(readFileSync(picked.mdPath, "utf8")).toContain(
			picked.mainSkillChoice,
		);
	}, 300_000);

	test("[R-17w] an unknown name is an answer, not a failure", async () => {
		const r = await compare("Fireball");
		expect(r.isError).toBe(true);
		expect(r.text).toMatch(
			/^Your build has no skill named "Fireball"\. Its skills: Eternal Screams, Thrashing Vines, Entangle/,
		);
	}, 300_000);
});
