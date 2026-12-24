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
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import {
	newerTreeVersionNotice,
	UnsupportedTreeVersionError,
} from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-34 item 7 (spec/R-34.md, 2026-12-21): a build whose compared spec is on an Early Access (0.x)
// tree is refused before any engine call, in the CLI (exit 1, message on stderr, no report) and the
// MCP server (error tool result); inactive 0.x specs are fine (F6's guide keeps five 0_5 levelling
// trees next to its active 1_0 one). Inputs: tests/fixtures/unit/tree04-shaman.txt (a real 0_4
// code), F4 with its treeVersion edited to 0_5, and F6 with its active spec moved in the test (the
// fixtures themselves stay untouched). [R-34-side] (2026-12-24): the message names the build to
// replace, guide, character or both, because what the player has to do differs.

const CLI_ENTRY = resolve("src/cli.ts");
const F4_GUIDE = resolve("tests/fixtures/F4/guide.txt");
const F4_USER = resolve("tests/fixtures/F4/user.txt");
const F6_GUIDE = resolve("tests/fixtures/F6/guide.txt");
const F6_USER = resolve("tests/fixtures/F6/user.txt");
const xmlOf = (path: string) => decodeShareCode(readFileSync(path, "utf8"));
/** The XML with `<Tree activeSpec>` set to `id` (the compared spec). */
const withActiveSpec = (xml: string, id: string) => {
	const out = xml.replace(/(<Tree[^>]*\bactiveSpec=")\d+"/, `$1${id}"`);
	expect(out).not.toBe(xml);
	return out;
};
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
const ONLY_1_0 = "This tool compares Path of Exile 2 1.0 builds only.";
const guideText = (version: string) =>
	`The guide's passive tree was made for Early Access (${version}). ${ONLY_1_0} Use a version of the guide made for 1.0.`;
const userText = (version: string) =>
	`Your character's code was made for Early Access (passive tree ${version}). ${ONLY_1_0} Import your character again in Path of Building 2, then copy the new code.`;
const bothText = (guide: string, user: string) =>
	`Both builds were made for Early Access (passive trees: guide ${guide}, your character ${user}). ${ONLY_1_0} Use a version of the guide made for 1.0. Import your character again in Path of Building 2, then copy the new code.`;

describe("R-34 item 7: 0.x builds refused on every surface", () => {
	test.fails("[R-34-side] CLI: a 0_4 guide, a 0_5 character or both exit 1 with that side's Early Access message and write no report", () => {
		const dir = tempDir("poe2gc-drop-cli-");
		const userFile = join(dir, "user05.txt");
		writeFileSync(userFile, f4UserOn05(), "utf8");
		for (const [guide, user, line, extra] of [
			[TREE04, F4_USER, guideText("0.4"), []],
			[F4_GUIDE, userFile, userText("0.5"), []],
			[TREE04, userFile, bothText("0.4", "0.5"), []],
			// F6's guide with its 0_5 "Endgame" tree set selected (R-19 guide sets).
			[F6_GUIDE, F6_USER, guideText("0.5"), ["--guide-tree", "Endgame"]],
		] as const) {
			const out = join(dir, `out-${Math.random().toString(36).slice(2)}`);
			const res = spawnSync(
				process.execPath,
				[CLI_ENTRY, guide, user, ...extra, "--out", out],
				{ encoding: "utf8", env: process.env, timeout: 300_000 },
			);
			expect(res.status).toBe(1);
			expect(res.stdout).toBe("");
			expect(res.stderr.trim()).toBe(line);
			expect(existsSync(out) ? readdirSync(out) : []).toEqual([]);
		}
	}, 600_000);

	test.fails("[R-34-side] MCP compare_builds: error tool result with that side's Early Access message, not the newer-tree one", async () => {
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
					guideText("0.4"),
				],
				[readFileSync(F4_GUIDE, "utf8").trim(), f4UserOn05(), userText("0.5")],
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

	describe("compared spec only (F6)", () => {
		let host: EngineHost;
		const f6Guide = xmlOf(F6_GUIDE);
		const f6User = xmlOf(F6_USER);
		afterAll(async () => {
			await host?.shutdown();
			await shutdownReportHost();
		});

		test("[R-34] F6 as-is compares: a 1.0 guide whose inactive specs are 0_5 levelling trees is accepted", async () => {
			expect(f6Guide).toMatch(/treeVersion="0_5"/);
			const report = await fixtureReport("F6");
			expect(report.dpsStat).toBeTruthy();
			expect(report.mainSkill.guide.gem).toBeTruthy();
		}, 600_000);

		test("[R-34] a user with an active 1_0 spec and inactive 0_5 specs is accepted", async () => {
			host ??= new EngineHost();
			const report = await compareReport(host, f6User, f6Guide);
			expect(report.mainSkill.user.gem).toBeTruthy();
		}, 600_000);

		test.fails("[R-34-side] F6's guide with a 0_5 tree set selected, or a user with an active 0_5 spec, is refused with that side's message before any load", async () => {
			let loads = 0;
			const counting = {
				call: () => {
					loads++;
					throw new Error("engine must not be called");
				},
			} as unknown as EngineHost;
			for (const tree of ["2", "Endgame"])
				await expect(
					compareReport(counting, f6Guide, f6User, { guideSets: { tree } }),
				).rejects.toThrow(guideText("0.5"));
			await expect(
				compareReport(counting, xmlOf(F4_GUIDE), withActiveSpec(f6Guide, "4")),
			).rejects.toThrow(UnsupportedTreeVersionError);
			await expect(
				compareReport(counting, xmlOf(F4_GUIDE), withActiveSpec(f6Guide, "4")),
			).rejects.toThrow(userText("0.5"));
			expect(loads).toBe(0);
		});
	});
});
