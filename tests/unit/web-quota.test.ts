import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, test } from "vitest";
import { ENGINE_MEMORY_LIMIT, EngineError } from "../../src/engine/host.ts";
import { ResolveError } from "../../src/input/resolve.ts";
import { JobRunner, type RunFn } from "../../src/web/jobs.ts";
import {
	clientId,
	Quota,
	type QuotaOptions,
	quotaOptionsFromEnv,
} from "../../src/web/quota.ts";
import { createServer } from "../../src/web/server.ts";

// R-27 target tests (written by Claude, 2026-12-10). Fake engine, fake quota clock; no PoB.

const GOOD = Buffer.from(
	deflateSync("<PathOfBuilding2></PathOfBuilding2>"),
).toString("base64url");
const RES = { html: "<html>R</html>", json: {}, markdown: "", notice: "n" };
const T0 = Date.UTC(2026, 11, 10, 12, 0, 0);

function clock(start = T0) {
	let t = start;
	return {
		now: () => t,
		set: (v: number) => {
			t = v;
		},
	};
}

const servers: Server[] = [];
afterEach(async () => {
	for (const s of servers.splice(0)) {
		s.closeAllConnections();
		await new Promise((r) => s.close(r));
	}
});

async function start(
	run: RunFn,
	q: QuotaOptions = {},
	runnerOpts: ConstructorParameters<typeof JobRunner>[0] = {},
) {
	const c = clock();
	const quota = new Quota({ now: c.now, ...q });
	const runner = new JobRunner({ run, ...runnerOpts });
	const server = createServer({ runner, quota });
	servers.push(server);
	await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	const post = (ip: string | undefined, body: unknown = {}) =>
		fetch(`${base}/api/report`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(ip === undefined ? {} : { "CF-Connecting-IP": ip }),
			},
			body: JSON.stringify({ guide: GOOD, mine: GOOD, ...(body as object) }),
		});
	return { base, quota, runner, clock: c, post };
}
const settle = () => new Promise((r) => setTimeout(r, 20));
const instant: RunFn = async () => RES;
const hold: RunFn = () => new Promise(() => {});

describe("[R-27] quota", () => {
	test("[R-27] 3 accepted jobs per client per day, then 429 quota with the reset time", async () => {
		const { post } = await start(instant);
		for (let i = 0; i < 3; i++)
			expect((await post("203.0.113.7")).status).toBe(202);
		const r = await post("203.0.113.7");
		expect(r.status).toBe(429);
		const body = (await r.json()) as Record<string, unknown>;
		expect(body).toMatchObject({
			error: "quota",
			scope: "client",
			resetAt: "2026-12-11T00:00:00.000Z",
		});
		expect(Number(r.headers.get("retry-after"))).toBe(12 * 3600);
		// another client is unaffected
		expect((await post("203.0.113.8")).status).toBe(202);
	});

	test("[R-27] IPv6 clients are grouped by /64; IPv4-mapped is the IPv4 client", async () => {
		expect(clientId("2001:db8:1:2::1")).toBe(clientId("2001:db8:1:2:ffff::9"));
		expect(clientId("2001:DB8:1:2:0:0:0:1")).toBe(clientId("2001:db8:1:2::1"));
		expect(clientId("2001:db8:1:3::1")).not.toBe(clientId("2001:db8:1:2::1"));
		expect(clientId("::ffff:198.51.100.4")).toBe("198.51.100.4");
		expect(clientId("not an ip")).toBeUndefined();
		const { post } = await start(instant);
		expect((await post("2001:db8:1:2::1")).status).toBe(202);
		expect((await post("2001:db8:1:2:aaaa::2")).status).toBe(202);
		expect((await post("2001:db8:1:2:bbbb:cccc:dddd:eeee")).status).toBe(202);
		expect((await post("2001:db8:1:2::ffff")).status).toBe(429);
		expect((await post("2001:db8:1:3::1")).status).toBe(202);
	});

	test("[R-27] rotation at 00:00 UTC resets counts and changes every key", async () => {
		const c = clock(Date.UTC(2026, 11, 10, 23, 59, 59));
		let secrets = 0;
		const q = new Quota({
			now: c.now,
			secret: () => Buffer.from(`secret-${++secrets}`),
		});
		const before = q.keyFor("203.0.113.7");
		for (let i = 0; i < 3; i++) expect(q.consume("203.0.113.7").ok).toBe(true);
		expect(q.consume("203.0.113.7")).toMatchObject({ ok: false });
		expect(q.today()).toBe(3);
		c.set(Date.UTC(2026, 11, 11, 0, 0, 0));
		expect(q.today()).toBe(0);
		expect(secrets).toBe(2);
		const after = q.keyFor("203.0.113.7");
		expect(after).not.toBe(before);
		expect(before).toMatch(/^[A-Za-z0-9_-]{43}$/); // an HMAC, not the IP
		expect(q.consume("203.0.113.7").ok).toBe(true);
		// the default secret is random: two quotas on the same day key the same IP differently
		const a = new Quota({ now: c.now }).keyFor("203.0.113.7");
		const b = new Quota({ now: c.now }).keyFor("203.0.113.7");
		expect(a).not.toBe(b);
	});

	test("[R-27] a global daily cap applies across clients", async () => {
		const { post, quota } = await start(instant, { global: 4 });
		for (let i = 0; i < 4; i++)
			expect((await post(`198.51.100.${i + 1}`)).status).toBe(202);
		const r = await post("198.51.100.99");
		expect(r.status).toBe(429);
		expect(await r.json()).toMatchObject({ error: "quota", scope: "global" });
		expect(quota.today()).toBe(4);
		expect(quotaOptionsFromEnv({})).toMatchObject({
			perClient: 3,
			global: 200,
			missingIp: "local",
		});
		expect(
			quotaOptionsFromEnv({ NODE_ENV: "production", WEB_QUOTA_GLOBAL: "50" }),
		).toMatchObject({ global: 50, missingIp: "reject" });
	});

	test("[R-27] server-side failures refund the slot, at most once per client per UTC day (internal, timeout, too_heavy, busy before start)", async () => {
		const errs = [
			new Error("boom"),
			new EngineError(ENGINE_MEMORY_LIMIT, "working set too big"),
		];
		let n = 0;
		const { post, quota } = await start(
			async () => {
				const i = n++;
				const e = errs[i];
				if (e) throw e;
				if (i === 4) throw new Error("boom"); // the second client's failure
				return new Promise(() => {}); // the third job hangs until its deadline
			},
			{},
			{ deadlineMs: 30 },
		);
		const ip = "203.0.113.50";
		for (let i = 0; i < 3; i++) expect((await post(ip)).status).toBe(202);
		await settle();
		await new Promise((r) => setTimeout(r, 60));
		// the first failure came back; the other two keep their slots
		expect(quota.today()).toBe(2);
		expect((await post(ip)).status).toBe(202);
		expect((await post(ip)).status).toBe(429);
		// another client has its own refund
		const other = "203.0.113.51";
		expect((await post(other)).status).toBe(202);
		await settle();
		expect(quota.today()).toBe(3);

		// busy before start: the queue refuses after the slot was taken, so it is given back
		const busy = await start(hold, {}, { concurrency: 1, maxQueued: 0 });
		expect((await busy.post("198.51.100.1")).status).toBe(202);
		const b = await busy.post("198.51.100.2");
		expect(b.status).toBe(503);
		expect(busy.quota.today()).toBe(1);
	});

	test("[R-27] a pobb.in link that fails to fetch keeps its slot", async () => {
		let fetched = 0;
		const { post, quota } = await start(async () => {
			fetched++;
			throw new ResolveError("pobb.in has no build at that link (404).");
		});
		const ip = "203.0.113.60";
		const link = { guide: "https://pobb.in/AbCdEf123456" };
		for (let i = 0; i < 3; i++) expect((await post(ip, link)).status).toBe(202);
		await settle();
		expect(fetched).toBe(3);
		expect(quota.today()).toBe(3);
		expect((await post(ip, link)).status).toBe(429);
		await settle();
		expect(fetched).toBe(3); // the refused request never reached pobb.in
		// a link to another host is bad input: refused before the quota, never fetched
		const other = await post("203.0.113.61", {
			guide: "https://example.com/AbCdEf123456",
		});
		expect(other.status).toBe(400);
		expect(quota.today()).toBe(3);
	});

	test("[R-27] bad input costs nothing", async () => {
		const { base, post, quota } = await start(instant);
		const ip = "203.0.113.70";
		const raw = (body: string) =>
			fetch(`${base}/api/report`, {
				method: "POST",
				headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
				body,
			});
		expect((await raw("{not json")).status).toBe(400);
		expect((await post(ip, { guide: "!!" })).status).toBe(400);
		expect((await post(ip, { guide: "AAAAAAAA" })).status).toBe(400); // not inflatable
		expect((await post(ip, { preset: "nope" })).status).toBe(400);
		expect((await post(ip, { guideSets: { bogus: "1" } })).status).toBe(400);
		expect(quota.today()).toBe(0);
		for (let i = 0; i < 3; i++) expect((await post(ip)).status).toBe(202);
	});

	test("[R-27] re-running another guide stage consumes a slot", async () => {
		const { post, quota } = await start(instant);
		const ip = "203.0.113.80";
		expect((await post(ip)).status).toBe(202);
		expect((await post(ip, { guideSets: { tree: "2" } })).status).toBe(202);
		expect((await post(ip, { guideSets: { tree: "3" } })).status).toBe(202);
		expect(quota.today()).toBe(3);
		expect((await post(ip, { guideSets: { tree: "4" } })).status).toBe(429);
	});

	test("[R-27] the IP comes only from CF-Connecting-IP; a missing header follows the config", async () => {
		const rej = await start(instant, { missingIp: "reject" });
		const r = await rej.post(undefined);
		expect(r.status).toBe(400);
		expect(await r.json()).toMatchObject({ error: "bad_request" });
		expect((await rej.post("garbage")).status).toBe(400);
		expect(rej.quota.today()).toBe(0);
		// X-Forwarded-For is ignored: three requests with different XFF share one CF client
		for (let i = 0; i < 3; i++) {
			const x = await fetch(`${rej.base}/api/report`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"CF-Connecting-IP": "203.0.113.90",
					"X-Forwarded-For": `10.0.0.${i}`,
				},
				body: JSON.stringify({ guide: GOOD, mine: GOOD }),
			});
			expect(x.status).toBe(202);
		}
		expect((await rej.post("203.0.113.90")).status).toBe(429);

		const loc = await start(instant, { missingIp: "local" });
		for (let i = 0; i < 3; i++)
			expect((await loc.post(undefined)).status).toBe(202);
		expect((await loc.post(undefined)).status).toBe(429);
	});

	test("[R-27] the refund cap is per client per day and also caps the global refund", async () => {
		const c = clock();
		const q = new Quota({ now: c.now, perClient: 5 });
		const a = q.consume("203.0.113.90");
		const b = q.consume("203.0.113.90");
		if (!a.ok || !b.ok) throw new Error("quota refused");
		q.refund(a.ticket);
		q.refund(b.ticket); // second refund for the same client: kept
		expect(q.today()).toBe(1);
		// next UTC day: a fresh cap
		c.set(c.now() + 86_400_000);
		const d = q.consume("203.0.113.90");
		if (!d.ok) throw new Error("quota refused");
		q.refund(d.ticket);
		expect(q.today()).toBe(0);
	});

	test("[R-27] peek takes no slot", async () => {
		const q = new Quota({ perClient: 1, now: clock().now });
		for (let i = 0; i < 3; i++) expect(q.peek("203.0.113.91").ok).toBe(true);
		expect(q.today()).toBe(0);
		expect(q.consume("203.0.113.91").ok).toBe(true);
		expect(q.peek("203.0.113.91")).toMatchObject({
			ok: false,
			reason: "client",
		});
		expect(q.today()).toBe(1);
	});
});
