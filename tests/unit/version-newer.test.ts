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
	test("[R-06] appends plain-English sentence for newer tree versions while keeping existing prefix", () => {
		const supported = ["0_1", "0_2", "0_3", "0_4", "0_5"];
		const opts = { supported, pob2Commit: "601768b", label: "Guide build" };

		for (const version of ["0_6", "0_10", "1_0", "2_1"]) {
			const expectedBase = `Guide build uses passive tree ${version}, which is not included in this build (PoB2 601768b; supported: 0_1..0_5).`;
			const err = catchUnsupported(() =>
				assertSupportedTreeVersions(makeXml(version), opts),
			);
			expect(err.version).toBe(version);
			expect(err.message).toBe(
				`${expectedBase} ${newerTreeVersionNotice([0, 5])}`,
			);

			const rawErr = catchUnsupported(() =>
				assertSupportedRawXmlTreeVersions(makePartialXml(version), opts),
			);
			expect(rawErr.message).toBe(
				`${expectedBase} ${newerTreeVersionNotice([0, 5])}`,
			);
		}

		// Numeric comparison: 0_10 is newer than 0_9 (lexicographic comparison would disagree).
		const numericErr = catchUnsupported(() =>
			assertSupportedTreeVersions(makeXml("0_10"), {
				supported: ["0_1", "0_9"],
				pob2Commit: "601768b",
			}),
		);
		expect(numericErr.message).toBe(
			`Build uses passive tree 0_10, which is not included in this build (PoB2 601768b; supported: 0_1..0_9). ${newerTreeVersionNotice([0, 9])}`,
		);
	});

	test("[R-06] keeps existing terse message unchanged for older and unparsable versions", () => {
		const olderErr = catchUnsupported(() =>
			assertSupportedTreeVersions(makeXml("0_3"), {
				supported: ["0_4", "0_5"],
				pob2Commit: "601768b",
			}),
		);
		expect(olderErr.message).toBe(
			"Build uses passive tree 0_3, which is not included in this build (PoB2 601768b; supported: 0_4..0_5).",
		);

		for (const bad of ["0_0", "future", "1.0", "1_0_beta", "-1_0", "1_"]) {
			const err = catchUnsupported(() =>
				assertSupportedTreeVersions(makeXml(bad), {
					supported: ["0_1", "0_2", "0_3", "0_4", "0_5"],
					pob2Commit: "601768b",
				}),
			);
			expect(err.message).toBe(
				`Build uses passive tree ${bad}, which is not included in this build (PoB2 601768b; supported: 0_1..0_5).`,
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
						guide: encodeShareCode(makeXml("1_0")),
						user: encodeShareCode(makeXml("0_5")),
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
			expect(text).toContain("passive tree 1_0");
			expect(text).toContain(newerTreeVersionNotice([0, 5]));
			expect(transportErrors).toEqual([]);
		} finally {
			await client.close().catch(() => {});
			await transport.close().catch(() => {});
		}
	});
});
