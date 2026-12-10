import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, test } from "vitest";
import { DecodeError } from "../../src/decode.ts";
import { ParseError } from "../../src/parse.ts";
import { UnsupportedTreeVersionError } from "../../src/version.ts";
import { JobRunner, type RunFn } from "../../src/web/jobs.ts";
import { createServer } from "../../src/web/server.ts";

// R-23 target tests (written by Claude, 2026-12-10).

const ok = (xml: string) => Buffer.from(deflateSync(xml)).toString("base64url");
const GOOD = ok("<PathOfBuilding2></PathOfBuilding2>");
const SECRET = "SECRETCODE_abc123";
const result = {
	html: "<html>REPORT</html>",
	json: {},
	markdown: "",
	notice: "n",
};

let server: Server | undefined;
async function stop() {
	const s = server;
	server = undefined;
	if (!s) return;
	s.closeAllConnections();
	await new Promise((r) => s.close(r));
}
afterEach(stop);

async function start(
	run: RunFn,
	extra: Parameters<typeof createServer>[0] = {},
) {
	const runner = new JobRunner({ run });
	server = createServer({ runner, ...extra });
	await new Promise<void>((r) => server?.listen(0, "127.0.0.1", r));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	return { base, runner };
}
const post = (
	base: string,
	body: unknown,
	headers: Record<string, string> = {},
) =>
	fetch(`${base}/api/report`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...headers },
		body: typeof body === "string" ? body : JSON.stringify(body),
	});
const instant: RunFn = async () => result;
const wait = async (base: string, job: string) => {
	for (let i = 0; i < 100; i++) {
		const r = await fetch(`${base}/api/report/${job}`);
		if (
			r.status !== 200 ||
			r.headers.get("content-type")?.startsWith("text/html")
		)
			return r;
		await new Promise((x) => setTimeout(x, 10));
	}
	throw new Error("timeout");
};

describe("web server", () => {
	test("[R-23] submit, poll, html once then 404; gzip when accepted", async () => {
		const { base } = await start(instant);
		const r = await post(base, { guide: GOOD, mine: GOOD });
		expect(r.status).toBe(202);
		const { job, position } = (await r.json()) as {
			job: string;
			position: number;
		};
		expect(typeof job).toBe("string");
		expect(position).toBe(0);
		const g = await wait(base, job);
		expect(g.status).toBe(200);
		expect(g.headers.get("content-type")).toContain("text/html");
		expect(await g.text()).toBe(result.html);
		expect((await fetch(`${base}/api/report/${job}`)).status).toBe(404);

		const j2 = (
			(await (await post(base, { guide: GOOD, mine: GOOD })).json()) as {
				job: string;
			}
		).job;
		await new Promise((x) => setTimeout(x, 30));
		const z = await fetch(`${base}/api/report/${j2}`, {
			headers: { "Accept-Encoding": "gzip" },
		});
		expect(z.headers.get("content-encoding")).toBe("gzip");
		expect(await z.text()).toBe(result.html); // fetch gunzips for us
	});

	test("[R-23] polling while queued/running shows state, position, elapsedMs", async () => {
		const hold: RunFn = () => new Promise(() => {});
		const { base } = await start(hold);
		const ids: string[] = [];
		for (let i = 0; i < 3; i++)
			ids.push(
				(
					(await (await post(base, { guide: GOOD, mine: GOOD })).json()) as {
						job: string;
					}
				).job,
			);
		const a = (await (
			await fetch(`${base}/api/report/${ids[0]}`)
		).json()) as Record<string, unknown>;
		expect(a.state).toBe("running");
		const c = (await (
			await fetch(`${base}/api/report/${ids[2]}`)
		).json()) as Record<string, unknown>;
		expect(c).toMatchObject({ state: "queued", position: 1 });
		expect(typeof c.elapsedMs).toBe("number");
		const h = await (await fetch(`${base}/api/health`)).json();
		expect(h).toEqual({
			ok: true,
			queue: 1,
			running: 2,
			turnstileSiteKey: null,
		});
	});

	test("[R-23] cancel 204, unknown 404, cancelled job 404", async () => {
		const { base } = await start(() => new Promise(() => {}));
		const { job } = (await (
			await post(base, { guide: GOOD, mine: GOOD })
		).json()) as { job: string };
		expect(
			(await fetch(`${base}/api/report/${job}`, { method: "DELETE" })).status,
		).toBe(204);
		expect((await fetch(`${base}/api/report/${job}`)).status).toBe(404);
		const d = await fetch(`${base}/api/report/nope`, { method: "DELETE" });
		expect(d.status).toBe(404);
		expect(await d.json()).toMatchObject({ error: "not_found" });
	});

	test("[R-23] a pobb.in link passes validation; other URLs are bad_code", async () => {
		const seen: unknown[] = [];
		const { base } = await start(async (input) => {
			seen.push(input);
			return result;
		});
		const okRes = await post(base, {
			guide: "https://pobb.in/u/someone/AbCdEf123456",
			mine: GOOD,
		});
		expect(okRes.status).toBe(202);
		for (const bad of [
			"https://example.com/AbCdEf123456",
			"http://pobb.in/AbCdEf123456",
			"https://pobb.in.evil.com/AbCdEf123456",
		]) {
			const r = await post(base, { guide: GOOD, mine: bad });
			expect(r.status).toBe(400);
			expect(await r.json()).toMatchObject({ error: "bad_code" });
		}
	});

	test("[R-23] validation rejects before enqueue", async () => {
		const { base, runner } = await start(instant);
		const cases: [unknown, number, string][] = [
			["not json", 400, "bad_request"],
			[[], 400, "bad_request"],
			[{ guide: GOOD }, 400, "bad_request"],
			[{ guide: GOOD, mine: GOOD, extra: 1 }, 400, "bad_request"],
			[{ guide: GOOD, mine: GOOD, preset: "x" }, 400, "bad_request"],
			[{ guide: GOOD, mine: `${SECRET}!!` }, 400, "bad_code"],
			[{ guide: GOOD, mine: "AAAA" }, 400, "bad_code"],
			[{ guide: "A".repeat(128 * 1024 + 1), mine: GOOD }, 400, "bad_request"],
			[
				{ guide: GOOD, mine: GOOD, guideSets: { tree: "x".repeat(65) } },
				400,
				"bad_request",
			],
			[
				{ guide: GOOD, mine: GOOD, guideSets: { nope: "x" } },
				400,
				"bad_request",
			],
			[
				{
					guide: GOOD,
					mine: GOOD,
					guideSets: {
						tree: "1",
						skills: "1",
						items: "1",
						config: "1",
						x: "1",
					},
				},
				400,
				"bad_request",
			],
		];
		for (const [body, status, code] of cases) {
			const r = await post(base, body);
			expect([r.status, ((await r.json()) as { error: string }).error]).toEqual(
				[status, code],
			);
		}
		expect(runner.stats()).toEqual({ queue: 0, running: 0 });
		expect(
			(
				await post(base, {
					guide: GOOD,
					mine: GOOD,
					preset: "none",
					guideSets: { tree: "2" },
				})
			).status,
		).toBe(202);
	});

	test("[R-23] content-type and body size limits", async () => {
		const { base, runner } = await start(instant);
		const t = await fetch(`${base}/api/report`, {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: "{}",
		});
		expect(t.status).toBe(415);
		const big = await post(
			base,
			JSON.stringify({ guide: "A".repeat(300 * 1024), mine: GOOD }),
		);
		expect(big.status).toBe(413);
		expect(await big.json()).toMatchObject({ error: "payload_too_large" });
		expect(runner.stats()).toEqual({ queue: 0, running: 0 });
	});

	test("[R-23] job error mapping with stable codes", async () => {
		const errs: [Error, number, string][] = [
			[new DecodeError("x"), 400, "bad_code"],
			[
				new ParseError(`No guide tree matches "${SECRET}". Available trees: 1`),
				422,
				"bad_set",
			],
			[new ParseError("PoB XML has no <Build> element."), 400, "bad_code"],
			[
				new UnsupportedTreeVersionError(
					"9_9",
					["0_4"],
					"Tree 9_9 is newer than supported.",
				),
				422,
				"unsupported_tree",
			],
			[new Error(`boom ${SECRET}`), 500, "internal"],
		];
		for (const [err, status, code] of errs) {
			const { base } = await start(async () => {
				throw err;
			});
			const { job } = (await (
				await post(base, { guide: GOOD, mine: GOOD })
			).json()) as { job: string };
			await new Promise((x) => setTimeout(x, 20));
			const r = await fetch(`${base}/api/report/${job}`);
			const txt = await r.text();
			expect([r.status, (JSON.parse(txt) as { error: string }).error]).toEqual([
				status,
				code,
			]);
			expect(txt).not.toContain(SECRET);
			expect(txt).not.toMatch(/\bat \w|\.ts:/);
			if (code === "unsupported_tree")
				expect(txt).toContain("newer than supported");
			await stop();
		}
	});

	test("[R-23] busy 503 with Retry-After, timeout 504", async () => {
		const { base } = await start(() => new Promise(() => {}));
		for (let i = 0; i < 10; i++)
			expect((await post(base, { guide: GOOD, mine: GOOD })).status).toBe(202);
		const b = await post(base, { guide: GOOD, mine: GOOD });
		expect(b.status).toBe(503);
		expect(b.headers.get("retry-after")).toBeTruthy();
		expect(await b.json()).toMatchObject({ error: "busy" });
	});

	test("[R-23] timeout maps to 504", async () => {
		const runner = new JobRunner({
			run: () => new Promise(() => {}),
			deadlineMs: 20,
		});
		server = createServer({ runner });
		await new Promise<void>((r) => server?.listen(0, "127.0.0.1", r));
		const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
		const { job } = (await (
			await post(base, { guide: GOOD, mine: GOOD })
		).json()) as { job: string };
		await new Promise((x) => setTimeout(x, 60));
		const r = await fetch(`${base}/api/report/${job}`);
		expect(r.status).toBe(504);
		expect(await r.json()).toMatchObject({ error: "timeout" });
	});

	test("[R-23] CORS: allowlisted origin only, preflight 204, no credentials", async () => {
		const { base } = await start(instant, {
			allowedOrigins: ["https://ok.example"],
		});
		const pre = await fetch(`${base}/api/report`, {
			method: "OPTIONS",
			headers: {
				Origin: "https://ok.example",
				"Access-Control-Request-Method": "POST",
			},
		});
		expect(pre.status).toBe(204);
		expect(pre.headers.get("access-control-allow-origin")).toBe(
			"https://ok.example",
		);
		expect(pre.headers.get("access-control-allow-methods")).toBe(
			"GET, POST, DELETE",
		);
		expect(pre.headers.get("access-control-allow-credentials")).toBeNull();
		const bad = await fetch(`${base}/api/health`, {
			headers: { Origin: "https://evil.example" },
		});
		expect(bad.headers.get("access-control-allow-origin")).toBeNull();
		const badPre = await fetch(`${base}/api/report`, {
			method: "OPTIONS",
			headers: { Origin: "https://evil.example" },
		});
		expect(badPre.headers.get("access-control-allow-origin")).toBeNull();
		const good = await fetch(`${base}/api/health`, {
			headers: { Origin: "https://ok.example" },
		});
		expect(good.headers.get("access-control-allow-origin")).toBe(
			"https://ok.example",
		);
	});

	test("[R-23] beforeEnqueue hook can refuse; demo page served; unknown route 404", async () => {
		let called = 0;
		const { base } = await start(instant, {
			beforeEnqueue: () => {
				called++;
				return false;
			},
		});
		expect((await post(base, { guide: GOOD, mine: GOOD })).status).toBe(429);
		expect(called).toBe(1);
		const bad = await post(base, { guide: "!!", mine: GOOD });
		expect(bad.status).toBe(400);
		expect(called).toBe(1);
		const d = await fetch(`${base}/`);
		expect(d.status).toBe(200);
		const html = await d.text();
		expect(html).toContain('sandbox="allow-scripts"');
		expect(html).not.toContain("allow-same-origin");
		expect(html).not.toContain("__GGG_NOTICE__");
		expect((await fetch(`${base}/nope`)).status).toBe(404);
	});

	test("[R-23] a submitted code never appears in any response", async () => {
		const { base } = await start(async () => {
			throw new Error(SECRET);
		});
		const codeLike = `${SECRET}`;
		const responses: Response[] = [];
		responses.push(await post(base, { guide: codeLike, mine: GOOD }));
		responses.push(await post(base, { guide: `${codeLike}!`, mine: GOOD }));
		const r = await post(base, { guide: GOOD, mine: GOOD });
		const { job } = (await r.json()) as { job: string };
		await new Promise((x) => setTimeout(x, 20));
		responses.push(await fetch(`${base}/api/report/${job}`));
		for (const x of responses) {
			const t = await x.text();
			expect(t).not.toContain(codeLike);
			expect(t).not.toContain(GOOD);
		}
	});

	test("[R-23] a done report carries CSP sandbox and nosniff; JSON answers carry nosniff", async () => {
		const { base } = await start(instant);
		const { job } = (await (
			await post(base, { guide: GOOD, mine: GOOD })
		).json()) as { job: string };
		const r = await wait(base, job);
		expect(r.headers.get("content-type")).toMatch(/^text\/html/);
		expect(r.headers.get("content-security-policy")).toBe("sandbox");
		expect(r.headers.get("x-content-type-options")).toBe("nosniff");
		const h = await fetch(`${base}/api/health`);
		expect(h.headers.get("x-content-type-options")).toBe("nosniff");
		const nf = await fetch(`${base}/api/report/unknownjob`);
		expect(nf.headers.get("x-content-type-options")).toBe("nosniff");
	});

	test("[R-23] report Vary keeps Origin and Accept-Encoding; OPTIONS sends Vary Origin and no-store", async () => {
		const { base } = await start(instant, {
			allowedOrigins: ["https://ok.example"],
		});
		const { job } = (await (
			await post(base, { guide: GOOD, mine: GOOD })
		).json()) as { job: string };
		await new Promise((x) => setTimeout(x, 30));
		const r = await fetch(`${base}/api/report/${job}`, {
			headers: { Origin: "https://ok.example" },
		});
		expect(r.headers.get("content-type")).toMatch(/^text\/html/);
		const vary = String(r.headers.get("vary"))
			.split(",")
			.map((t) => t.trim());
		expect(vary).toContain("Origin");
		expect(vary).toContain("Accept-Encoding");
		for (const origin of ["https://ok.example", "https://evil.example"]) {
			const pre = await fetch(`${base}/api/report`, {
				method: "OPTIONS",
				headers: { Origin: origin },
			});
			expect(pre.status).toBe(204);
			expect(pre.headers.get("vary")).toContain("Origin");
			expect(pre.headers.get("cache-control")).toBe("no-store");
		}
	});

	test("[R-23] production without WEB_ALLOWED_ORIGINS allows no origin; dev default keeps localhost", async () => {
		const { originsFromEnv } = await import("../../src/web/server.ts");
		expect(originsFromEnv({ NODE_ENV: "production" })).toEqual([]);
		expect(
			originsFromEnv({
				NODE_ENV: "production",
				WEB_ALLOWED_ORIGINS: "https://a.test",
			}),
		).toEqual(["https://a.test"]);
		const dev = originsFromEnv({});
		expect(dev).toContain("http://localhost:9180");
		expect(dev).toContain("http://127.0.0.1:9180");
	});
});
