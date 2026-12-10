import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { runComparison } from "../../src/web/pipeline.ts";
import { createServer } from "../../src/web/server.ts";

// R-23 target test (written by Claude, 2026-12-10).

const guide = readFileSync("tests/fixtures/F1/guide.txt", "utf8").trim();
const mine = readFileSync("tests/fixtures/F1/user.txt", "utf8").trim();

test("[R-23] real server: F1 submit, poll, html equals runComparison, second GET 404", async () => {
	const server = createServer();
	await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	try {
		const sub = await fetch(`${base}/api/report`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ guide, mine, preset: "pinnacle-boss" }),
		});
		expect(sub.status).toBe(202);
		const { job } = (await sub.json()) as { job: string };
		let html: string | undefined;
		const deadline = Date.now() + 120_000;
		while (Date.now() < deadline) {
			const r = await fetch(`${base}/api/report/${job}`);
			if (r.headers.get("content-type")?.startsWith("text/html")) {
				html = await r.text();
				break;
			}
			expect(r.status).toBe(200);
			await new Promise((x) => setTimeout(x, 500));
		}
		expect(html).toBeDefined();
		const direct = await runComparison({
			guide,
			mine,
			preset: "pinnacle-boss",
		});
		expect(html).toBe(direct.html);
		expect((await fetch(`${base}/api/report/${job}`)).status).toBe(404);
	} finally {
		server.closeAllConnections();
		await new Promise((r) => server.close(r));
	}
}, 240_000);
