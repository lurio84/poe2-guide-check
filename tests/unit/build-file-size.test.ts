import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test, vi } from "vitest";
import { runCli } from "../../src/cli.ts";
import {
	BUILD_FILE_TOO_BIG_MESSAGE,
	isBuildFileTooBig,
	MAX_BUILD_FILE_BYTES,
	parseBuildFile,
} from "../../src/input/build-file.ts";
import { looksLikeBuildFile } from "../../src/input/build-file-guide.ts";
import { handleCompareBuilds } from "../../src/mcp/compare.ts";

const TMP = mkdtempSync(join(tmpdir(), "poe2gc-size-"));
afterAll(() => rmSync(TMP, { recursive: true, force: true }));

const EMPTY =
	'{"name":"NAME","ascendancy":"A","passives":[],"skills":[],"inventory_slots":[]}';
const ofSize = (bytes: number) =>
	EMPTY.replace("NAME", "x".repeat(bytes - EMPTY.length + 4));
const tooBig = ofSize(MAX_BUILD_FILE_BYTES + 1);
const LIMIT = /Invalid \.build file: it is larger than 2 MiB/;

describe("[R-32c] .build size limit", () => {
	test("[R-32c] 2 MiB is accepted, one byte more is refused, counted in UTF-8 bytes", () => {
		expect(parseBuildFile(ofSize(MAX_BUILD_FILE_BYTES)).passives).toEqual([]);
		expect(() => parseBuildFile(tooBig)).toThrow(LIMIT);
		expect(isBuildFileTooBig("é".repeat(MAX_BUILD_FILE_BYTES / 2))).toBe(false);
		expect(isBuildFileTooBig("é".repeat(MAX_BUILD_FILE_BYTES / 2 + 1))).toBe(
			true,
		);
	});

	test("[R-32c] text over the limit is not read as JSON to tell what it is", () => {
		const parse = vi.spyOn(JSON, "parse");
		try {
			expect(looksLikeBuildFile(tooBig)).toBe(true);
			expect(parse).not.toHaveBeenCalled();
		} finally {
			parse.mockRestore();
		}
	});

	test("[R-32c] the CLI and the MCP tool refuse it with that message", async () => {
		const guide = join(TMP, "guide.build");
		const mine = join(TMP, "mine.txt");
		writeFileSync(guide, tooBig);
		writeFileSync(mine, "unused");
		const errs: string[] = [];
		const spy = vi.spyOn(process.stderr, "write").mockImplementation((c) => {
			errs.push(String(c));
			return true;
		});
		try {
			expect(await runCli([guide, mine, "--out", join(TMP, "out")])).toBe(1);
		} finally {
			spy.mockRestore();
		}
		expect(errs.join("")).toMatch(LIMIT);

		const res = await handleCompareBuilds(tooBig, "unused");
		expect("isError" in res && res.isError).toBe(true);
		expect(res.content[0]?.text).toBe(BUILD_FILE_TOO_BIG_MESSAGE);
	});
});
