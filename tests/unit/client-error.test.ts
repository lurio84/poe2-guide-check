import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { runCli } from "../../src/cli.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { handleCompareBuilds, shutdownEngine } from "../../src/mcp/compare.ts";
import {
	clientMessage,
	engineStartMessage,
	hideFolders,
	writing,
} from "../../src/util/client-error.ts";
import { writeFileFresh } from "../../src/util/private-dir.ts";

// R-12-error and R-26: an error shown to a player or an AI client carries no local path.

const TMP = mkdtempSync(join(tmpdir(), "poe2gc-err-"));
const code = (side: string) =>
	readFileSync(`tests/fixtures/F5/${side}.txt`, "utf8");
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
	await shutdownEngine();
	rmSync(TMP, { recursive: true, force: true });
});

async function cliError(...args: string[]) {
	const errs: string[] = [];
	const spy = vi.spyOn(process.stderr, "write").mockImplementation((c) => {
		errs.push(String(c));
		return true;
	});
	try {
		expect(await runCli([...args, "--out", join(TMP, "out")])).toBe(1);
	} finally {
		spy.mockRestore();
	}
	return errs.join("");
}

describe("[R-12] local paths in errors", () => {
	test.each([
		[
			"spawn C:\\Users\\Jane Doe\\x y\\bin\\luajit.exe ENOENT",
			"spawn luajit.exe ENOENT",
		],
		["open 'C:\\Users\\Jane Doe\\a.txt'", "open 'a.txt'"],
		["copy C:\\a\\b.txt to D:/c d/e.txt", "copy b.txt to e.txt"],
		["C:\\Users\\Jane Doe: bad", "the home folder: bad"],
		["file:///C:/Users/Jane%20Doe/dist/server.js:3", "server.js:3"],
		["\\\\nas\\share\\jane\\x.lua:3: bad", "x.lua:3: bad"],
		["\\\\?\\C:\\Users\\Jane\\x.lua", "x.lua"],
		[
			"...s\\jane doe\\repo\\lua/build-file.lua:26: attempt to index nil",
			"build-file.lua:26: attempt to index nil",
		],
		["open '/home/jane/poe2gc/x.json'", "open 'x.json'"],
		[
			"EPERM: operation not permitted, mkdir 'C:\\Users\\Jane\\out'",
			"EPERM: operation not permitted, mkdir 'out'",
		],
	])("[R-12] %s", (text, expected) => {
		expect(hideFolders(text)).toBe(expected);
	});

	test("[R-12] text without a local path stays as it is", () => {
		for (const text of [
			"see https://pobb.in/abc/def",
			"1/2/3, and/or, a / b / c",
			"wait... and/or more",
			"fromBuildFile: unknown passive id 'slow_mitigation1'",
		])
			expect(hideFolders(text)).toBe(text);
	});

	test.each([
		// Path of Building's own error window: a heading, a blank line, then the reason.
		[
			"C:\\x\\lua\\bridge.lua:250: ^1Error:\n\n^0^1Error parsing 'false': 'Input' element missing name attribute\n^8v0.27.0\n^0Press Enter",
			"bridge.lua:250: Error: Error parsing 'false': 'Input' element missing name attribute",
		],
		[
			"loading failed:\n  C:\\x\\item 3.txt is bad",
			"loading failed: item 3.txt is bad",
		],
		["^xFF9922Odd^7 item", "Odd item"],
		// Nothing useful follows: the trace is not a reason.
		["bad:\nstack traceback:\n\tx.lua:1", "bad:"],
		["bad:\n--- stderr tail ---\nLoading", "bad:"],
		["bad:", "bad:"],
		// The engine program's own last words, not the log before them.
		[
			"-32001: engine exited with code 1\nssing node 24665\nC:\\x\\bin\\luajit.exe: cannot open a.lua\nstack traceback:\n\tx",
			"-32001: engine exited with code 1: luajit.exe: cannot open a.lua",
		],
		[
			"engine exited with code 1\nluajit: not enough memory",
			"engine exited with code 1: luajit: not enough memory",
		],
		[
			"engine exited with code 1\n\nC:\\x\\a.lua is damaged\nmore",
			"engine exited with code 1: a.lua is damaged",
		],
		[
			"engine exited with code 3221225781\n",
			"engine exited with code 3221225781",
		],
	])("[R-12] the reason on a later line is kept: %j", (message, expected) => {
		expect(clientMessage(new Error(message))).toBe(expected);
	});

	test("[R-12] only the first line is shown, capped", () => {
		expect(clientMessage(new Error("bad id\nstack traceback:\n\tx"))).toBe(
			"bad id",
		);
		expect(clientMessage("a".repeat(5000))).toHaveLength(400);
	});

	test("[R-12] an engine that cannot start: a plain MCP error, the detail on stderr", async () => {
		vi.stubEnv("POE2GC_RUNTIME", join(TMP, "no-runtime"));
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			const res = await handleCompareBuilds(code("guide"), code("user"));
			const text = res.content.map((c) => c.text).join("\n");
			expect("isError" in res && res.isError).toBe(true);
			expect(text).toMatch(/^The Path of Building engine could not start: /);
			expect(text).not.toContain("poe2gc-err-");
			expect(String(log.mock.calls.flat().join(" "))).toContain("poe2gc-err-");
		} finally {
			log.mockRestore();
		}
	});
});

describe("[R-12] failed writes", () => {
	test("[R-12] a failed write is not reported as a failed read", () => {
		const denied = "EPERM: operation not permitted, open 'C:\\x\\report.md'";
		expect(clientMessage(new Error(denied))).toBe(
			"EPERM: operation not permitted, open 'report.md'",
		);
	});

	const failing = (code: string) =>
		Promise.reject(
			Object.assign(new Error(`${code}: x, open 'C:\\x\\report.md'`), { code }),
		);
	test.each([
		["EPERM", "no permission to write it, or the file is read-only"],
		["EACCES", "no permission to write it"],
		["ENOENT", "its folder was not found"],
		["ERR_FS_EISDIR", "it is a folder, not a file"],
		["ENOSPC", "the disk is full"],
		["EROFS", "EROFS: x, open 'report.md'"],
	])("[R-12] %s names the file and the write", async (code, reason) => {
		const err = await writing("C:\\Jane Doe\\report.md", failing(code)).catch(
			(e: unknown) => e,
		);
		expect(clientMessage(err)).toBe(`Failed to write "report.md": ${reason}`);
		expect((err as Error).cause).toMatchObject({ code });
	});

	test("[R-12] a real write: into a folder's place, and one that works", async () => {
		mkdirSync(join(TMP, "taken.md"));
		const taken = join(TMP, "taken.md");
		await expect(writing(taken, writeFile(taken, "x"))).rejects.toThrow(
			/^Failed to write ".*taken\.md": it is a folder, not a file$/,
		);
		await expect(writing(taken, writeFileFresh(taken, "x"))).rejects.toThrow(
			/^Failed to write ".*taken\.md": /,
		);
		const fine = join(TMP, "fine.md");
		await writing(fine, writeFile(fine, "x"));
		expect(readFileSync(fine, "utf8")).toBe("x");
	});
});

describe("[R-26] local paths in CLI errors", () => {
	test("[R-26] a missing file is named without its folder, with a plain reason", async () => {
		const err = await cliError(join(TMP, "nope.txt"), join(TMP, "mine.txt"));
		expect(err).toMatch(
			/^Failed to read (the guide's|your character's) file "(nope|mine)\.txt": file not found\n$/,
		);
	});

	test("[R-26] a folder given as an input file is said plainly", async () => {
		mkdirSync(join(TMP, "folder"));
		const err = await cliError(join(TMP, "folder"), join(TMP, "folder"));
		expect(err).toMatch(
			/^Failed to read .+ file "folder": it is a folder, not a file\n$/,
		);
	});

	test("[R-26] POE2GC_DEBUG=1 adds the whole error", async () => {
		vi.stubEnv("POE2GC_DEBUG", "1");
		const err = await cliError(join(TMP, "nope.txt"), join(TMP, "nope.txt"));
		expect(err).toContain("poe2gc-err-");
		expect(err).toContain('"nope.txt": file not found');
	});

	test("[R-26] an engine that cannot start is said plainly, without its folder", async () => {
		vi.stubEnv("POE2GC_RUNTIME", join(TMP, "no-runtime"));
		for (const side of ["guide", "user"])
			writeFileSync(join(TMP, `${side}.txt`), code(side));
		const err = await cliError(join(TMP, "guide.txt"), join(TMP, "user.txt"));
		expect(err).toMatch(
			/^The Path of Building engine could not start: its program \(luajit\) was not found\. [^\n]+\n$/,
		);
		expect(err).not.toContain("poe2gc-err-");
	});

	test("[R-26] a refused build and an engine that cannot start: both are said", async () => {
		vi.stubEnv("POE2GC_RUNTIME", join(TMP, "no-runtime"));
		const old = decodeShareCode(code("guide")).replace(
			/treeVersion="1_0"/g,
			'treeVersion="0_4"',
		);
		writeFileSync(join(TMP, "old.xml"), old);
		writeFileSync(join(TMP, "user.txt"), code("user"));
		const lines = (
			await cliError(join(TMP, "old.xml"), join(TMP, "user.txt"))
		).split("\n");
		expect(lines[0]).toMatch(/Early Access/);
		expect(lines[1]).toMatch(/^The Path of Building engine could not start: /);
	});

	test("[R-26] a program Windows refuses to run gets the same plain words", () => {
		const blocked = Object.assign(new Error("spawn UNKNOWN"), {
			code: "UNKNOWN",
			syscall: "spawn",
		});
		expect(engineStartMessage(undefined, blocked)).toMatch(
			/^The Path of Building engine could not start \(UNKNOWN\)\. /,
		);
		expect(engineStartMessage(undefined, new Error("x"))).toBeUndefined();
	});
});
