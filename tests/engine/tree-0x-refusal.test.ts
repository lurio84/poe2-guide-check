import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/client";
import {
	getDefaultEnvironment,
	StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import {
	DROPPED_TREE_NOTICE,
	loadPob2Commit,
	newerTreeVersionNotice,
} from "../../src/version.ts";

// R-34 item 7 (spec/R-34.md, 2026-12-21): a build on an Early Access (0.x) tree is refused before
// any engine call, in the CLI (exit 1, message on stderr, no report) and the MCP server (error tool
// result). Inputs: tests/fixtures/unit/tree04-shaman.txt (a real 0_4 code) and F4 with its
// treeVersion edited to 0_5 in the test (the fixture itself stays untouched).

const CLI_ENTRY = resolve("src/cli.ts");
const F4_GUIDE = resolve("tests/fixtures/F4/guide.txt");
const F4_USER = resolve("tests/fixtures/F4/user.txt");
const TREE04 = resolve("tests/fixtures/unit/tree04-shaman.txt");

const dirs: string[] = [];
const tempDir = (prefix: string) => {
	const d = mkdtempSync(join(tmpdir(), prefix));
	dirs.push(d);
	return d;
};
afterAll(() => {
	for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

const encode = (xml: string) =>
	deflateSync(Buffer.from(xml, "utf8"))
		.toString("base64")
		.replaceAll("+", "-")
		.replaceAll("/", "_");
/** F4's user build with every spec on tree 0_5, as a share code. */
const f4UserOn05 = () => {
	const xml = decodeShareCode(readFileSync(F4_USER, "utf8"));
	const out = xml.replace(/treeVersion="[^"]*"/g, 'treeVersion="0_5"');
	expect(out).not.toBe(xml);
	return encode(out);
};
const expected = (subject: string, version: string) =>
	`${subject} uses passive tree ${version}, which is not included in this build (PoB2 ${loadPob2Commit()}; supported: 1_0). ${DROPPED_TREE_NOTICE}`;

describe("R-34 item 7: 0.x builds refused on every surface", () => {
	test("[R-34] CLI: a 0_4 guide or a 0_5 character exits 1 with the Early Access message and writes no report", () => {
		const dir = tempDir("poe2gc-drop-cli-");
		const userFile = join(dir, "user05.txt");
		writeFileSync(userFile, f4UserOn05(), "utf8");
		for (const [guide, user, line] of [
			[TREE04, F4_USER, expected("Guide build", "0_4")],
			[F4_GUIDE, userFile, expected("User build", "0_5")],
		] as const) {
			const out = join(dir, `out-${Math.random().toString(36).slice(2)}`);
			const res = spawnSync(
				process.execPath,
				[CLI_ENTRY, guide, user, "--out", out],
				{ encoding: "utf8", env: process.env, timeout: 300_000 },
			);
			expect(res.status).toBe(1);
			expect(res.stdout).toBe("");
			expect(res.stderr.trim()).toBe(line);
			expect(existsSync(out) ? readdirSync(out) : []).toEqual([]);
		}
	}, 600_000);

	test("[R-34] MCP compare_builds: error tool result with the Early Access message, not the newer-tree one", async () => {
		const runTmp = tempDir("poe2gc-drop-mcp-");
		const client = new Client({ name: "poe2gc-drop-test", version: "0.0.0" });
		const transportErrors: unknown[] = [];
		const transport = new StdioClientTransport({
			command: process.execPath,
			args: ["src/mcp/server.ts"],
			env: {
				...getDefaultEnvironment(),
				TEMP: runTmp,
				TMP: runTmp,
				TMPDIR: runTmp,
				...(process.env.POE2GC_RUNTIME
					? { POE2GC_RUNTIME: process.env.POE2GC_RUNTIME }
					: {}),
			},
			stderr: "pipe",
		});
		transport.onerror = (err) => {
			transportErrors.push(err);
		};
		await client.connect(transport);
		try {
			for (const [guide, user, line] of [
				[
					readFileSync(TREE04, "utf8").trim(),
					readFileSync(F4_USER, "utf8").trim(),
					expected("Guide build", "0_4"),
				],
				[
					readFileSync(F4_GUIDE, "utf8").trim(),
					f4UserOn05(),
					expected("User build", "0_5"),
				],
			] as const) {
				const result = await client.callTool(
					{ name: "compare_builds", arguments: { guide, user } },
					{ timeout: 120_000 },
				);
				expect(result.isError).toBe(true);
				const content = Array.isArray(result.content) ? result.content : [];
				const text = content
					.filter(
						(b): b is { type: "text"; text: string } =>
							b.type === "text" && typeof b.text === "string",
					)
					.map((b) => b.text)
					.join("\n");
				expect(text).toContain(line);
				expect(text).not.toContain(newerTreeVersionNotice([1, 0]));
			}
			expect(transportErrors).toEqual([]);
		} finally {
			await client.close().catch(() => {});
			await transport.close().catch(() => {});
		}
	}, 600_000);
});
