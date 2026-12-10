import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DecodeError } from "../../src/decode.ts";
import { ENGINE_MEMORY_LIMIT, EngineError } from "../../src/engine/host.ts";
import { ResolveError } from "../../src/input/resolve.ts";
import { loadSupportedTreeVersions } from "../../src/version.ts";
import { JobRunner, type RunFn } from "../../src/web/jobs.ts";
import { Quota } from "../../src/web/quota.ts";
import { createServer } from "../../src/web/server.ts";

// R-28 target tests (written by Claude, 2026-12-10). Fake engine; stdout and stderr captured.

const SECRET = "SECRETxCODEx9f8e7d";
// a decodable code that also carries SECRET inside its text
const CODE = Buffer.from(
	deflateSync(`<PathOfBuilding2><Build note="${SECRET}"/></PathOfBuilding2>`),
).toString("base64url");
const LINK = "https://pobb.in/u/someone/LinkIdQwErTy42";
const IP = "203.0.113.77";
const IP6 = "2001:db8:aa:bb::5";
const PINS = JSON.parse(readFileSync("pins.json", "utf8")) as Record<
	string,
	{ commit: string }
>;
const TREE = loadSupportedTreeVersions()[0] as string;

const servers: Server[] = [];
afterEach(async () => {
	vi.restoreAllMocks();
	for (const s of servers.splice(0)) {
		s.closeAllConnections();
		await new Promise((r) => s.close(r));
	}
});

function capture() {
	const out: string[] = [];
	const err: string[] = [];
	const asText = (c: unknown) =>
		typeof c === "string" ? c : Buffer.from(c as Uint8Array).toString("utf8");
	vi.spyOn(process.stdout, "write").mockImplementation((c: unknown) => {
		out.push(asText(c));
		return true;
	});
	vi.spyOn(process.stderr, "write").mockImplementation((c: unknown) => {
		err.push(asText(c));
		return true;
	});
	return { out, err };
}

async function start(run: RunFn, runnerOpts = {}) {
	const runner = new JobRunner({ run, ...runnerOpts });
	const quota = new Quota({ perClient: 100 });
	const server = createServer({ runner, quota, log: {} });
	servers.push(server);
	await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	const post = async (ip: string, body: Record<string, unknown>) => {
		const r = await fetch(`${base}/api/report`, {
			method: "POST",
			headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
			body: JSON.stringify(body),
		});
		return (await r.json()) as { job: string };
	};
	return { base, post, quota };
}
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe("[R-28] job log and health", () => {
	test("[R-28] one JSON line per finished job; nothing from the input, the IP or the job id", async () => {
		const cap = capture();
		const script: (() => Promise<unknown>)[] = [
			async () => ({
				html: `<html>${SECRET}</html>`,
				json: { secret: SECRET },
				markdown: SECRET,
				notice: "n",
				treeVersion: TREE,
			}),
			async () => {
				throw new DecodeError(`cannot read ${SECRET}`);
			},
			async () => {
				throw new ResolveError(`no build at ${LINK}`);
			},
			async () => {
				throw new EngineError(ENGINE_MEMORY_LIMIT, `heavy ${SECRET}`);
			},
			async () => {
				throw new Error(`boom ${SECRET} ${LINK}`);
			},
			async () => ({
				html: "h",
				json: {},
				markdown: "",
				notice: "n",
				treeVersion: `${SECRET}"}\n{"x":1`, // an input-controlled attribute
			}),
			() => new Promise(() => {}), // hangs past the deadline
			() => new Promise(() => {}), // cancelled while running
		];
		let i = 0;
		const run: RunFn = () => {
			const f = script[i++];
			if (!f) throw new Error("unexpected run");
			return f() as ReturnType<RunFn>;
		};
		const { base, post } = await start(run, {
			concurrency: 8,
			deadlineMs: 300,
		});
		const jobs: string[] = [];
		for (let k = 0; k < 7; k++)
			jobs.push(
				(
					await post(k % 2 ? IP : IP6, {
						guide: k === 2 ? LINK : CODE,
						mine: CODE,
						preset: k === 0 ? "mapping" : undefined,
					})
				).job,
			);
		const last = (await post(IP, { guide: CODE, mine: CODE })).job;
		jobs.push(last);
		await fetch(`${base}/api/report/${last}`, { method: "DELETE" });
		await settle(450);
		for (const j of jobs) await fetch(`${base}/api/report/${j}`);

		const lines = cap.out.join("").split("\n").filter(Boolean);
		expect(lines).toHaveLength(8);
		const recs = lines.map((l) => JSON.parse(l) as Record<string, unknown>);
		for (const r of recs)
			expect(Object.keys(r).sort()).toEqual(
				[
					"durationMs",
					"outcome",
					"peakRssMiB",
					"preset",
					"queueLen",
					"time",
					"treeVersion",
				].sort(),
			);
		expect(recs.map((r) => r.outcome).sort()).toEqual(
			[
				"ok",
				"bad_code",
				"bad_code",
				"too_heavy",
				"internal",
				"ok",
				"timeout",
				"cancelled",
			].sort(),
		);
		const okRecs = recs.filter((r) => r.outcome === "ok");
		expect(okRecs.map((r) => r.treeVersion).sort()).toEqual(
			[TREE, null].sort(),
		);
		expect(recs.find((r) => r.preset === "mapping")).toBeTruthy();
		expect(recs.every((r) => r.peakRssMiB === null)).toBe(true);
		expect(recs.every((r) => typeof r.durationMs === "number")).toBe(true);
		expect(recs.every((r) => !Number.isNaN(Date.parse(String(r.time))))).toBe(
			true,
		);

		const all = cap.out.join("") + cap.err.join("");
		const forbidden = [
			SECRET,
			CODE,
			CODE.slice(0, 24),
			CODE.slice(-24),
			LINK,
			"LinkIdQwErTy42",
			"pobb.in",
			IP,
			IP6,
			"2001:db8",
			...jobs,
		];
		for (const s of forbidden) expect(all).not.toContain(s);
	});

	test("[R-28] GET /api/health: workers busy, queue, pins, today's global count", async () => {
		capture();
		const { base, post } = await start(() => new Promise(() => {}), {
			concurrency: 1,
		});
		await post(IP, { guide: CODE, mine: CODE });
		await post(IP6, { guide: CODE, mine: CODE });
		const h = (await (await fetch(`${base}/api/health`)).json()) as Record<
			string,
			unknown
		>;
		expect(h).toEqual({
			ok: true,
			running: 1,
			queue: 1,
			today: 2,
			turnstileSiteKey: null,
			pins: {
				pob2: PINS.pob2?.commit,
				luajit: PINS.luajit?.commit,
			},
		});
		expect(JSON.stringify(h)).not.toContain(IP);
	});
});
