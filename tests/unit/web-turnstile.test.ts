import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, test, vi } from "vitest";
import { JobRunner, type RunFn } from "../../src/web/jobs.ts";
import { Quota } from "../../src/web/quota.ts";
import { createServer } from "../../src/web/server.ts";
import {
	SITEVERIFY_URL,
	turnstileOptionsFromEnv,
} from "../../src/web/turnstile.ts";

// R-29: fake siteverify (injected fetch), fake engine. No network, no PoB.

const GOOD = Buffer.from(
	deflateSync("<PathOfBuilding2></PathOfBuilding2>"),
).toString("base64url");
const RES = { html: "<html>R</html>", json: {}, markdown: "", notice: "n" };
const instant: RunFn = async () => RES;
const TOKEN = "tok-SECRET-123";

const servers: Server[] = [];
afterEach(async () => {
	vi.useRealTimers();
	for (const s of servers.splice(0)) {
		s.closeAllConnections();
		await new Promise((r) => s.close(r));
	}
});

type Fake = (url: string, init: RequestInit) => Promise<Response>;
const json = (o: unknown, status = 200) =>
	Promise.resolve(new Response(JSON.stringify(o), { status }));
const okAnswer = { success: true, action: "report", hostname: "site.test" };

async function start(
	fake: Fake,
	extra: { hostnames?: string[]; perClient?: number; timeoutMs?: number } = {},
	log?: (l: string) => void,
) {
	const calls: { url: string; body: string }[] = [];
	const f = ((url: string, init: RequestInit) => {
		calls.push({ url, body: String(init.body) });
		return fake(url, init);
	}) as unknown as typeof fetch;
	const quota = new Quota({ perClient: extra.perClient ?? 3 });
	const server = createServer({
		runner: new JobRunner({ run: instant }),
		quota,
		...(log ? { log: { write: log } } : {}),
		turnstile: {
			secret: "SECRET",
			siteKey: "SITE",
			hostnames: extra.hostnames,
			fetch: f,
			timeoutMs: extra.timeoutMs,
		},
	});
	servers.push(server);
	await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	const post = (body: Record<string, unknown>) =>
		fetch(`${base}/api/report`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"CF-Connecting-IP": "1.2.3.4",
			},
			body: JSON.stringify(body),
		});
	const full = (t: unknown = TOKEN) => ({
		guide: GOOD,
		mine: GOOD,
		turnstileToken: t,
	});
	return { base, calls, quota, post, full };
}

describe("[R-29] turnstile", () => {
	test("[R-29] passes with action report, then the job is accepted", async () => {
		const s = await start(() => json(okAnswer));
		const r = await s.post(s.full());
		expect(r.status).toBe(202);
		expect(s.calls).toHaveLength(1);
		expect(s.calls[0]?.url).toBe(SITEVERIFY_URL);
	});

	test("[R-29] wrong or missing action is 403 captcha", async () => {
		for (const a of [{ success: true, action: "other" }, { success: true }]) {
			const s = await start(() => json(a));
			const r = await s.post(s.full());
			expect(r.status).toBe(403);
			expect((await r.json()).error).toBe("captcha");
		}
	});

	test("[R-29] success false (timeout-or-duplicate) is 403 captcha", async () => {
		const s = await start(() =>
			json({ success: false, "error-codes": ["timeout-or-duplicate"] }),
		);
		const r = await s.post(s.full());
		expect(r.status).toBe(403);
		expect((await r.json()).error).toBe("captcha");
	});

	test("[R-29] hostname must be in TURNSTILE_HOSTNAMES when set", async () => {
		const bad = await start(() => json(okAnswer), {
			hostnames: ["other.test"],
		});
		expect((await bad.post(bad.full())).status).toBe(403);
		const good = await start(() => json(okAnswer), {
			hostnames: ["x.test", "site.test"],
		});
		expect((await good.post(good.full())).status).toBe(202);
	});

	test("[R-29] missing, empty or 2049-char token is 403 and siteverify is never called", async () => {
		const s = await start(() => json(okAnswer));
		for (const t of [null, "", "a".repeat(2049), 5]) {
			const r = await s.post(s.full(t));
			expect(r.status).toBe(403);
			expect((await r.json()).error).toBe("captcha");
		}
		expect(s.calls).toHaveLength(0);
		expect((await s.post(s.full("a".repeat(2048)))).status).toBe(202);
	});

	test("[R-29] bad input is 400 and siteverify is never called", async () => {
		const s = await start(() => json(okAnswer));
		const r = await s.post({ guide: "!!!", mine: GOOD, turnstileToken: TOKEN });
		expect(r.status).toBe(400);
		expect((await r.json()).error).toBe("bad_code");
		expect(s.calls).toHaveLength(0);
	});

	test("[R-29] a failed check takes no quota slot", async () => {
		let pass = false;
		const s = await start(() => json(pass ? okAnswer : { success: false }), {
			perClient: 1,
		});
		expect((await s.post(s.full())).status).toBe(403);
		expect(s.quota.today()).toBe(0);
		pass = true;
		expect((await s.post(s.full())).status).toBe(202);
		expect(s.quota.today()).toBe(1);
	});

	test("[R-29] siteverify down (throws, non-2xx, bad JSON) is 503 captcha_unavailable and no slot", async () => {
		const fakes: Fake[] = [
			() => Promise.reject(new Error("net")),
			() => json({ success: true }, 500),
			() => Promise.resolve(new Response("not json", { status: 200 })),
		];
		for (const fk of fakes) {
			const s = await start(fk, { perClient: 1 });
			const r = await s.post(s.full());
			expect(r.status).toBe(503);
			expect((await r.json()).error).toBe("captcha_unavailable");
			expect(s.quota.today()).toBe(0);
		}
	});

	test("[R-29] siteverify slower than the timeout is 503 captcha_unavailable and no slot", async () => {
		const s = await start(() => new Promise<Response>(() => {}), {
			timeoutMs: 50,
			perClient: 1,
		});
		const r = await s.post(s.full());
		expect(r.status).toBe(503);
		expect((await r.json()).error).toBe("captcha_unavailable");
		expect(s.quota.today()).toBe(0);
	});

	test("[R-29] default timeout is 5 s", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const { verifyTurnstile } = await import("../../src/web/turnstile.ts");
		const p = verifyTurnstile(
			{
				secret: "s",
				siteKey: "k",
				fetch: (() => new Promise(() => {})) as never,
			},
			"t",
		);
		await vi.advanceTimersByTimeAsync(4999);
		let done = false;
		p.then(() => {
			done = true;
		});
		await vi.advanceTimersByTimeAsync(0);
		expect(done).toBe(false);
		await vi.advanceTimersByTimeAsync(2);
		expect(await p).toBe("unavailable");
	});

	test("[R-29] siteverify gets only secret and response (no remoteip)", async () => {
		const s = await start(() => json(okAnswer));
		await s.post(s.full());
		expect(JSON.parse(s.calls[0]?.body ?? "{}")).toEqual({
			secret: "SECRET",
			response: TOKEN,
		});
	});

	test("[R-29] the token is absent from the job log line and error bodies", async () => {
		const lines: string[] = [];
		const s = await start(
			() => json(okAnswer),
			{},
			(l) => lines.push(l),
		);
		const ok = await s.post(s.full());
		const okText = await ok.text();
		await new Promise((r) => setTimeout(r, 50));
		const s2 = await start(() => json({ success: false }));
		const badText = await (await s2.post(s2.full())).text();
		const s3 = await start(() => Promise.reject(new Error(TOKEN)));
		const downText = await (await s3.post(s3.full())).text();
		for (const t of [okText, badText, downText, ...lines])
			expect(t).not.toContain(TOKEN);
		expect(lines.length).toBeGreaterThan(0);
	});

	test("[R-29] health shows the site key, or null when off", async () => {
		const s = await start(() => json(okAnswer));
		expect(
			(await (await fetch(`${s.base}/api/health`)).json()).turnstileSiteKey,
		).toBe("SITE");
		const off = createServer({ runner: new JobRunner({ run: instant }) });
		servers.push(off);
		await new Promise<void>((r) => off.listen(0, "127.0.0.1", r));
		const b = `http://127.0.0.1:${(off.address() as AddressInfo).port}`;
		expect(
			(await (await fetch(`${b}/api/health`)).json()).turnstileSiteKey,
		).toBeNull();
	});

	test("[R-29] off: no check, and a stray token is ignored", async () => {
		const off = createServer({ runner: new JobRunner({ run: instant }) });
		servers.push(off);
		await new Promise<void>((r) => off.listen(0, "127.0.0.1", r));
		const b = `http://127.0.0.1:${(off.address() as AddressInfo).port}`;
		for (const body of [
			{ guide: GOOD, mine: GOOD },
			{ guide: GOOD, mine: GOOD, turnstileToken: "x" },
		]) {
			const r = await fetch(`${b}/api/report`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body),
			});
			expect(r.status).toBe(202);
		}
	});

	test("[R-29] startup config: both or none (dev); one only or none in production throws", () => {
		expect(turnstileOptionsFromEnv({})).toBeUndefined();
		expect(
			turnstileOptionsFromEnv({
				TURNSTILE_SECRET: "s",
				TURNSTILE_SITEKEY: "k",
				TURNSTILE_HOSTNAMES: "A.test, b.test",
			}),
		).toMatchObject({
			secret: "s",
			siteKey: "k",
			hostnames: ["a.test", "b.test"],
		});
		expect(() => turnstileOptionsFromEnv({ TURNSTILE_SECRET: "s" })).toThrow(
			/both/,
		);
		expect(() => turnstileOptionsFromEnv({ TURNSTILE_SITEKEY: "k" })).toThrow(
			/both/,
		);
		expect(() => turnstileOptionsFromEnv({ NODE_ENV: "production" })).toThrow(
			/production/,
		);
		expect(() =>
			turnstileOptionsFromEnv({
				NODE_ENV: "production",
				TURNSTILE_SECRET: "s",
				TURNSTILE_SITEKEY: "k",
			}),
		).toThrow(/TURNSTILE_HOSTNAMES/);
		expect(
			turnstileOptionsFromEnv({
				NODE_ENV: "production",
				TURNSTILE_SECRET: "s",
				TURNSTILE_SITEKEY: "k",
				TURNSTILE_HOSTNAMES: "site.test",
			}),
		).toBeDefined();
	});

	test("[R-29] with an exhausted quota or a missing IP, siteverify is never called", async () => {
		const s = await start(() => json(okAnswer), { perClient: 1 });
		expect((await s.post(s.full())).status).toBe(202);
		const calls = s.calls.length;
		const r = await s.post(s.full());
		expect(r.status).toBe(429);
		expect(await r.json()).toMatchObject({ error: "quota", scope: "client" });
		expect(s.calls).toHaveLength(calls);
		// missing IP (reject mode): refused before siteverify
		const g = await start(() => json(okAnswer));
		const full = (t: unknown) => JSON.stringify(g.full(t));
		const noIp = await fetch(`${g.base}/api/report`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: full(TOKEN),
		});
		// default Quota here is "reject" without a header
		expect(noIp.status).toBe(400);
		expect(g.calls).toHaveLength(0);
	});

	test("[R-29] production with Turnstile on and an empty TURNSTILE_HOSTNAMES refuses to start", () => {
		const base = {
			NODE_ENV: "production",
			TURNSTILE_SECRET: "s",
			TURNSTILE_SITEKEY: "k",
		};
		expect(() =>
			turnstileOptionsFromEnv({ ...base, TURNSTILE_HOSTNAMES: "" }),
		).toThrow(/TURNSTILE_HOSTNAMES/);
		expect(() =>
			turnstileOptionsFromEnv({ ...base, TURNSTILE_HOSTNAMES: " , " }),
		).toThrow(/TURNSTILE_HOSTNAMES/);
		// not production: still optional
		expect(
			turnstileOptionsFromEnv({
				TURNSTILE_SECRET: "s",
				TURNSTILE_SITEKEY: "k",
			}),
		).toBeDefined();
	});
});
