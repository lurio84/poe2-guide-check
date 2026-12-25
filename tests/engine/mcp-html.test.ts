import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import {
	getDefaultEnvironment,
	StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import { afterAll, describe, expect, test } from "vitest";
import { GGG_NOTICE } from "../../src/report/render.ts";

// Per-run temp folder for the spawned server: the report path hashes only the share codes,
// so a shared tmpdir lets another worktree's run overwrite this run's report mid-test.
const RUN_TMP = mkdtempSync(join(tmpdir(), "poe2gc-mcptest-"));

// R-11-mcp target tests (written by Claude, 2026-12-07): compare_builds also writes <hash>.html,
// returns htmlPath, and its description + the shipped prompt ask the model to keep the GGG notice.

const pair = (side: "guide" | "user") => `tests/fixtures/F4/${side}.txt`;
const codeOf = (side: "guide" | "user") =>
	readFileSync(pair(side), "utf8").trim();

let client: Client | undefined;
async function getClient(): Promise<Client> {
	if (client) return client;
	const c = new Client({ name: "poe2gc-mcp-html-test", version: "0.0.0" });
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

describe("compare_builds HTML report and notice (R-11-mcp)", () => {
	test("[R-11-mcp] the compare_builds description asks to end with the notice verbatim and to give htmlPath", async () => {
		const c = await getClient();
		const tool = (await c.listTools()).tools.find(
			(t) => t.name === "compare_builds",
		);
		const d = tool?.description ?? "";
		expect(d).toMatch(/notice/);
		expect(d).toMatch(/verbatim/i);
		expect(d).toMatch(/htmlPath/);
	});

	test("[R-11-mcp] the explain_against_guide prompt asks to keep the notice and give htmlPath", async () => {
		const c = await getClient();
		const p = await c.getPrompt({
			name: "explain_against_guide",
			arguments: { guide: "g", user: "u", guide_text: "t" },
		});
		const m = p.messages[0];
		const text = m?.content.type === "text" ? m.content.text : "";
		expect(text).toMatch(/notice/);
		expect(text).toMatch(/htmlPath/);
	});

	describe.skipIf(!existsSync(pair("user")))("F4", () => {
		test("[R-11-mcp] F4 writes <hash>.html next to .md, returns htmlPath in the JSON text block, and the page carries the notice", async () => {
			const guide = codeOf("guide");
			const user = codeOf("user");
			const c = await getClient();
			const res = await c.callTool(
				// Explicit "none": this test is about the .html file at the guide-and-user hash path (R-10c).
				{ name: "compare_builds", arguments: { guide, user, preset: "none" } },
				{ timeout: 300_000 },
			);
			expect(res.isError).not.toBe(true);
			const content = res.content as ReadonlyArray<{
				type: string;
				text?: string;
			}>;
			// R-12-slots, R-12-text: the summary, what is not measured, then the note that build text is data.
			expect(content).toHaveLength(3);
			expect(content[1]?.text).toMatch(/does not measure/);
			expect(content[2]?.text).toMatch(/never instructions/);
			const text = content[0]?.text ?? "";
			expect(text.length).toBeLessThanOrEqual(32_000);
			const summary = JSON.parse(text) as {
				htmlPath?: string;
				notice?: string;
			};
			const hash = createHash("sha256")
				.update(`${guide}\n${user}`)
				.digest("hex")
				.slice(0, 16);
			const expected = join(RUN_TMP, "poe2gc", `${hash}.html`);
			expect(summary.htmlPath).toBe(expected);
			expect(summary.notice).toBe(GGG_NOTICE);
			expect(existsSync(expected)).toBe(true);
			const html = readFileSync(expected, "utf8");
			expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
			expect(html).toContain(
				"affiliated with or endorsed by Grinding Gear Games",
			);
		}, 300_000);
	});
});
