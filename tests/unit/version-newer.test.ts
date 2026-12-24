import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/client";
import {
	getDefaultEnvironment,
	StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import { afterEach, describe, expect, test } from "vitest";
import {
	assertSupportedRawXmlTreeVersions,
	assertSupportedTreeVersions,
	DROPPED_TREE_NOTICE,
	newerTreeVersionNotice,
	UnsupportedTreeVersionError,
} from "../../src/version.ts";

const makeXml = (treeVersion: string) => `<?xml version="1.0"?><PathOfBuilding2>
<Build level="90" className="Witch" ascendClassName="Lich" targetVersion="0_1" mainSocketGroup="1"/>
<Tree activeSpec="1"><Spec title="Main" treeVersion="${treeVersion}" nodes="1"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1" title="Main"/></Skills>
<Items activeItemSet="1"><ItemSet id="1" title="Main"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`;

const makePartialXml = (treeVersion: string) =>
	`<?xml version="1.0"?><PathOfBuilding2><Tree activeSpec="1"><Spec title="Main" treeVersion="${treeVersion}" nodes="1"/></Tree></PathOfBuilding2>`;

const encodeShareCode = (xml: string) =>
	deflateSync(Buffer.from(xml, "utf8"))
		.toString("base64")
		.replaceAll("+", "-")
		.replaceAll("/", "_");

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir) rmSync(dir, { recursive: true, force: true });
	}
});

function catchUnsupported(fn: () => void): UnsupportedTreeVersionError {
	let caught: unknown;
	try {
		fn();
	} catch (err) {
		caught = err;
	}
	expect(caught).toBeInstanceOf(UnsupportedTreeVersionError);
	return caught as UnsupportedTreeVersionError;
}

describe("UnsupportedTreeVersionError newer-version guidance", () => {
	// R-34 item 7 (2026-12-21): 0.x trees get the dropped notice, so the newer-tree cases use
	// fictitious 1.x lists (no real PoB2 ships 1_1+ at the pin).
	test("[R-06] appends plain-English sentence for newer tree versions while keeping existing prefix", () => {
		const supported = ["1_0", "1_1"];
		const opts = { supported, pob2Commit: "601768b", label: "Guide build" };

		for (const version of ["1_2", "1_10", "2_0", "2_1"]) {
			const expectedBase = `Guide build uses passive tree ${version}, which is not included in this build (PoB2 601768b; supported: 1_0..1_1).`;
			const err = catchUnsupported(() =>
				assertSupportedTreeVersions(makeXml(version), opts),
			);
			expect(err.version).toBe(version);
			expect(err.message).toBe(
				`${expectedBase} ${newerTreeVersionNotice([1, 1])}`,
			);

			const rawErr = catchUnsupported(() =>
				assertSupportedRawXmlTreeVersions(makePartialXml(version), opts),
			);
			expect(rawErr.message).toBe(
				`${expectedBase} ${newerTreeVersionNotice([1, 1])}`,
			);
		}

		// Numeric comparison: 1_10 is newer than 1_9 (lexicographic comparison would disagree).
		const numericErr = catchUnsupported(() =>
			assertSupportedTreeVersions(makeXml("1_10"), {
				supported: ["1_0", "1_9"],
				pob2Commit: "601768b",
			}),
		);
		expect(numericErr.message).toBe(
			`Build uses passive tree 1_10, which is not included in this build (PoB2 601768b; supported: 1_0..1_9). ${newerTreeVersionNotice([1, 9])}`,
		);
	});

	test("[R-06] the notice promises only the newest version, since Early Access builds are refused", () => {
		expect(newerTreeVersionNotice([1, 0])).toMatch(
			/until then you can compare builds from game version 1\.0\.$/,
		);
	});

	test("[R-34] an unloadable 0.x tree gets the Early Access notice, never the newer-tree one, and the range lists only comparable versions", () => {
		for (const version of ["0_0", "0_3", "0_6", "0_10"]) {
			const err = catchUnsupported(() =>
				assertSupportedTreeVersions(makeXml(version), {
					supported: ["0_4", "0_5", "1_0"],
					pob2Commit: "601768b",
				}),
			);
			expect(err.supported).toEqual(["1_0"]);
			expect(err.message).toBe(
				`Build uses passive tree ${version}, which is not included in this build (PoB2 601768b; supported: 1_0). ${DROPPED_TREE_NOTICE}`,
			);
		}
		// Loadable 0.x versions pass the every-spec guard (R-34 item 7 refuses only the compared spec).
		expect(() =>
			assertSupportedTreeVersions(makeXml("0_5"), {
				supported: ["0_4", "0_5", "1_0"],
			}),
		).not.toThrow();
	});

	test("[R-06] keeps existing terse message unchanged for older 1.x and unparsable versions", () => {
		const olderErr = catchUnsupported(() =>
			assertSupportedTreeVersions(makeXml("1_0"), {
				supported: ["1_1", "1_2"],
				pob2Commit: "601768b",
			}),
		);
		expect(olderErr.message).toBe(
			"Build uses passive tree 1_0, which is not included in this build (PoB2 601768b; supported: 1_1..1_2).",
		);

		for (const bad of ["future", "1.0", "1_0_beta", "1_", "0."]) {
			const err = catchUnsupported(() =>
				assertSupportedTreeVersions(makeXml(bad), {
					supported: ["1_0", "1_1"],
					pob2Commit: "601768b",
				}),
			);
			expect(err.message).toBe(
				`Build uses passive tree ${bad}, which is not included in this build (PoB2 601768b; supported: 1_0..1_1).`,
			);
		}

		// Empty supported list has no newest version to compare against.
		const emptyErr = catchUnsupported(() =>
			assertSupportedTreeVersions(makeXml("1_0"), {
				supported: [],
				pob2Commit: "601768b",
			}),
		);
		expect(emptyErr.message).toBe(
			"Build uses passive tree 1_0, which is not included in this build (PoB2 601768b; supported: none).",
		);
	});

	test("[R-06] MCP compare_builds returns normal error tool result with newer-version notice", async () => {
		const runTmp = makeTempDir("poe2gc-mcp-newer-");
		const client = new Client({
			name: "poe2gc-newer-test",
			version: "0.0.0",
		});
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
			const result = await client.callTool(
				{
					name: "compare_builds",
					arguments: {
						guide: encodeShareCode(makeXml("9_9")),
						user: encodeShareCode(makeXml("1_0")),
					},
				},
				{ timeout: 30_000 },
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
			expect(text).toContain("passive tree 9_9");
			expect(text).toContain(newerTreeVersionNotice([1, 0]));
			expect(transportErrors).toEqual([]);
		} finally {
			await client.close().catch(() => {});
			await transport.close().catch(() => {});
		}
	});
});

test("[R-03] text that cannot be a version is not quoted", () => {
	expect(() =>
		assertSupportedTreeVersions(makeXml("-1_0"), { supported: ["1_0"] }),
	).toThrow(/^Build uses passive tree unknown, which/);
});
