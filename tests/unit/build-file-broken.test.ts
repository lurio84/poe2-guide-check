import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test, vi } from "vitest";
import { runCli } from "../../src/cli.ts";
import { NOT_A_BUILD_FILE_MESSAGE } from "../../src/input/build-file-guide.ts";
import { handleCompareBuilds } from "../../src/mcp/compare.ts";

// R-32c rule 7: a .build guide that is cut or is something else is said in the guided window's words, not as a bad code.

const TMP = mkdtempSync(join(tmpdir(), "poe2gc-broken-"));
afterAll(() => rmSync(TMP, { recursive: true, force: true }));

const USER = "tests/fixtures/F5/user.txt";
const CUT = '{"name":"Bow","ascendancy":"Ranger1","passives":["a';

async function cliError(name: string, text: string): Promise<string> {
	const guide = join(TMP, name);
	writeFileSync(guide, text);
	let out = "";
	const spy = vi.spyOn(process.stderr, "write").mockImplementation((c) => {
		out += String(c);
		return true;
	});
	try {
		expect(await runCli([guide, USER, "--out", join(TMP, "out")])).toBe(1);
	} finally {
		spy.mockRestore();
	}
	return out.trim();
}
const mcpError = async (guide: string) => {
	const res = await handleCompareBuilds(guide, readFileSync(USER, "utf8"));
	expect("isError" in res && res.isError).toBe(true);
	return res.content[0]?.text;
};

describe("[R-32c] a guide that should be a .build file and is not", () => {
	test.each([
		["cut.build", CUT],
		["cut.txt", CUT],
		["other.build", "hello there"],
	])("[R-32c] the CLI says so for %s", async (name, text) => {
		expect(await cliError(name, text)).toBe(NOT_A_BUILD_FILE_MESSAGE);
	});

	test("[R-32c] any other bad file is still a bad code", async () => {
		expect(await cliError("words.txt", "hello there")).toMatch(
			/^Cannot read the guide's code: Corrupt PoB code/,
		);
	});

	test("[R-32c] the MCP tool says so for a cut text", async () => {
		expect(await mcpError(CUT)).toBe(NOT_A_BUILD_FILE_MESSAGE);
		expect(await mcpError(`\uFEFF ${CUT}`)).toBe(NOT_A_BUILD_FILE_MESSAGE);
		expect(await mcpError("hello there")).toMatch(/^Invalid guide share code/);
	});

	test.each(["C:\\Users\\Jane\\My guide.build", '"/home/jane/x.BUILD"'])(
		"[R-32c] the MCP tool asks for the text when it gets a path: %s",
		async (path) => {
			const text = await mcpError(path);
			expect(text).toMatch(/^Give the text of the \.build file/);
			expect(text).not.toMatch(/jane/i);
		},
	);
});
