import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import {
	getDefaultEnvironment,
	StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import { afterAll, describe, expect, test } from "vitest";
import { SUMMARY_BUDGET } from "../../src/mcp/summary.ts";
import { multisetCode } from "./_multiset.ts";

// R-19 extra cases (written by Claude, 2026-12-08): compare_builds takes `guideSets` and the
// summary, report.md and report.html list the guide's sets with the compared one marked. The multi-set guide
// is the synthetic one built from F4 (tests/engine/_multiset.ts; was the 0.5 multiset-gemling fixture).

const RUN_TMP = mkdtempSync(join(tmpdir(), "poe2gc-r19test-"));
const code = (rel: string) =>
	readFileSync(`tests/fixtures/${rel}`, "utf8").trim();

let client: Client | undefined;
async function getClient(): Promise<Client> {
	if (client) return client;
	const c = new Client({ name: "poe2gc-r19-test", version: "0.0.0" });
	await c.connect(
		new StdioClientTransport({
			command: process.execPath,
			args: ["src/mcp/server.ts"],
			env: {
				...getDefaultEnvironment(),
				TEMP: RUN_TMP,
				TMP: RUN_TMP,
				TMPDIR: RUN_TMP,
				...(process.env.POE2GC_RUNTIME
					? { POE2GC_RUNTIME: process.env.POE2GC_RUNTIME }
					: {}),
			},
			stderr: "pipe",
		}),
	);
	client = c;
	return c;
}
afterAll(async () => {
	await client?.close();
});

type ToolText = { isError?: boolean; content: { text: string }[] };
const textOf = (r: unknown) => (r as ToolText).content[0]?.text ?? "";

describe("R-19 compare_builds guideSets (MCP)", () => {
	test("[R-19] compare_builds exposes guideSets and its description asks which stage to compare", async () => {
		const c = await getClient();
		const tool = (await c.listTools()).tools.find(
			(t) => t.name === "compare_builds",
		);
		const props = tool?.inputSchema.properties as Record<
			string,
			{ type?: string; properties?: Record<string, unknown> }
		>;
		expect(props.guideSets?.type).toBe("object");
		expect(Object.keys(props.guideSets?.properties ?? {}).sort()).toEqual([
			"config",
			"items",
			"skills",
			"tree",
		]);
		expect(tool?.inputSchema.required ?? []).not.toContain("guideSets");
		expect(tool?.description ?? "").toMatch(/guideSets/);
		expect(tool?.description ?? "").toMatch(/ask which stage/i);
	});

	test("[R-19] an unknown guideSets key is an error, not a silent default stage", async () => {
		const c = await getClient();
		const res = await c.callTool({
			name: "compare_builds",
			arguments: { guide: "x", user: "y", guideSets: { gems: "Endgame" } },
		});
		expect((res as ToolText).isError).toBe(true);
		expect(textOf(res)).toContain("gems");
	});

	test("[R-12] compare_builds has a title and says it changes nothing of the user's", async () => {
		const c = await getClient();
		const tool = (await c.listTools()).tools.find(
			(t) => t.name === "compare_builds",
		);
		expect(tool?.title).toBe("Compare build with guide");
		expect(tool?.annotations).toMatchObject({
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: true,
		});
	});

	test("[R-19] a selection reaches the summary, report.md and report.html", async () => {
		const c = await getClient();
		// The client gives up after 60 s by default, about what this comparison takes on a GitHub runner.
		const res = await c.callTool(
			{
				name: "compare_builds",
				arguments: {
					guide: multisetCode,
					user: code("F4/user.txt"),
					preset: "none",
					guideSets: { tree: "Act5", items: " act5 " },
				},
			},
			{ timeout: 300_000 },
		);
		expect((res as ToolText).isError).toBeFalsy();
		const text = textOf(res);
		expect(text.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
		const summary = JSON.parse(text) as {
			basis: {
				guideSets: { used: Record<string, string> };
			};
			mdPath: string;
			htmlPath: string;
		};
		expect(summary.basis.guideSets.used).toEqual({
			tree: "5",
			skills: "4",
			items: "5",
			config: "4",
		});
		const md = readFileSync(summary.mdPath, "utf8");
		expect(md).toContain(
			'Guide item sets: 1 "Act1", 2 "Act2", 3 "Act4", 4 "Act3", 5 "Act5" (compared)',
		);
		expect(md).toContain('5 "Act5" (compared)');
		const html = readFileSync(summary.htmlPath, "utf8");
		expect(html).toContain("<dt>Guide passive trees:</dt>");
		expect(html).toContain("5 &quot;Act5&quot; (compared)");
	}, 900_000);

	test("[R-19] an unknown set is a tool error listing the guide's sets", async () => {
		const c = await getClient();
		const res = await c.callTool(
			{
				name: "compare_builds",
				arguments: {
					guide: multisetCode,
					user: code("F4/user.txt"),
					guideSets: { skills: "Endgame" },
				},
			},
			{ timeout: 300_000 },
		);
		expect((res as ToolText).isError).toBe(true);
		expect(textOf(res)).toMatch(/skill set/);
		expect(textOf(res)).toContain('3 "Act4"');
	}, 900_000);
});
