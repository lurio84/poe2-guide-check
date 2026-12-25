import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

// R-12-progress (spec/R-12.md): the real stdio server, spoken to line by line, so that every message it
// writes is seen in order.

type Message = {
	jsonrpc: string;
	id?: number;
	method?: string;
	params?: { progressToken?: string; progress?: number };
	result?: { isError?: boolean };
};

const code = (side: "guide" | "user") =>
	readFileSync(`tests/fixtures/F4/${side}.txt`, "utf8").trim();

/** Calls compare_builds once, with or without a token; every message up to 11 s after the answer. */
async function session(progressToken?: string): Promise<Message[]> {
	const temp = mkdtempSync(join(tmpdir(), "poe2gc-mcpprogress-"));
	const child = spawn(process.execPath, ["src/mcp/server.ts"], {
		stdio: ["pipe", "pipe", "pipe"],
		env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp },
	});
	child.stderr.resume();
	const messages: Message[] = [];
	const send = (m: object) =>
		child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...m })}\n`);
	let rest = "";
	try {
		await new Promise<void>((resolve, reject) => {
			child.once("error", reject);
			child.stdout.setEncoding("utf8");
			child.stdout.on("data", (chunk: string) => {
				const lines = (rest + chunk).split("\n");
				rest = lines.pop() ?? "";
				for (const line of lines) {
					// a line that is not JSON-RPC fails here
					const m = JSON.parse(line) as Message;
					messages.push(m);
					if (m.id === 1) {
						send({ method: "notifications/initialized" });
						send({
							id: 2,
							method: "tools/call",
							params: {
								name: "compare_builds",
								arguments: { guide: code("guide"), user: code("user") },
								...(progressToken ? { _meta: { progressToken } } : {}),
							},
						});
					}
					// two more intervals, to see that nothing follows the answer
					if (m.id === 2) setTimeout(resolve, 11_000);
				}
			});
			send({
				id: 1,
				method: "initialize",
				params: {
					protocolVersion: "2025-11-25",
					capabilities: {},
					clientInfo: { name: "progress-test", version: "0.0.0" },
				},
			});
		});
	} finally {
		child.kill();
	}
	return messages;
}

const notes = (all: Message[]) =>
	all.filter((m) => m.method === "notifications/progress");

test("[R-12] a comparison reports progress to the token it was given, before its result", async () => {
	const all = await session("token-1");
	const answer = all.findIndex((m) => m.id === 2);
	expect(all[answer]?.result?.isError).toBeFalsy();
	const sent = notes(all);
	expect(sent.length).toBeGreaterThan(0);
	expect(sent.map((m) => m.params)).toEqual(
		sent.map((_, i) => ({ progressToken: "token-1", progress: i + 1 })),
	);
	expect(notes(all.slice(answer))).toEqual([]);
}, 300_000);

test("[R-12] a comparison sends no progress to a client that gave no token", async () => {
	const all = await session();
	expect(all.find((m) => m.id === 2)?.result?.isError).toBeFalsy();
	expect(notes(all)).toEqual([]);
}, 300_000);
