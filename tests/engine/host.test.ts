import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

describe("engine host (R-04a)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	test("[R-04a] Inflate(Deflate(x)) == x through zlib FFI", async () => {
		const r = await host.call<{ inflateRoundTrip: boolean }>("selftest");
		expect(r.inflateRoundTrip).toBe(true);
	});

	test("[R-04a] Inflate rejects trailing and truncated input", async () => {
		const r = await host.call<{
			inflateRoundTripGzip: boolean;
			inflateRejectsTrailing: boolean;
			inflateRejectsTruncated: boolean;
		}>("selftest");
		expect(r.inflateRoundTripGzip).toBe(true);
		expect(r.inflateRejectsTrailing).toBe(true);
		expect(r.inflateRejectsTruncated).toBe(true);
	});

	test("[R-04a] calculates the default build", async () => {
		const r = await host.call<{ output: Record<string, number> }>("calc", {
			keys: ["Life", "TotalEHP"],
		});
		expect(r.output.Life).toBeGreaterThan(0);
		expect(r.output.TotalEHP).toBeGreaterThan(0);
	});

	test("[R-06] restore is LIFO: an older token is refused while a newer one is open", async () => {
		const a = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "probeA",
			value: true,
		});
		const b = await host.call<{ token: number }>("mutate", {
			kind: "config",
			key: "probeB",
			value: true,
		});
		await expect(host.call("restore", { token: a.token })).rejects.toThrow(
			/LIFO/,
		);
		await host.call("restore", { token: b.token });
		await host.call("restore", { token: a.token });
	});

	test("[R-04a] start waits for PoB's unique DB: no LoadItems pending, every unique loaded", async () => {
		// 3e926d2: a half-loaded unique DB changed item text under CPU load (F3 Hateforge LevelReq 50 vs 60).
		const s = (await host.call("stats")) as {
			loadItemsPending: boolean;
			uniqueDBLoading: boolean;
			uniqueCount: number;
		};
		expect(s.loadItemsPending).toBe(false);
		expect(s.uniqueDBLoading).toBe(false);
		expect(s.uniqueCount).toBeGreaterThan(500); // a floor, not a count: PoB2 ships far more uniques, and an exact count would move at every pin
	});

	test("[R-04a] unknown method returns -32601", async () => {
		await expect(host.call("nope")).rejects.toThrow(/-32601/);
	});
});

test("[R-04a] stdout carries only JSON-RPC, even when PoB logs during startup", () => {
	const p = runtimePaths();
	const r = spawnSync(p.luajit, [p.bridge, p.pob2, p.bin], {
		cwd: p.cwd,
		input:
			'{"jsonrpc":"2.0","id":1,"method":"ping"}\nnot json\n{"jsonrpc":"2.0","id":2,"method":"shutdown"}\n',
		encoding: "utf8",
		timeout: 120_000,
	});
	expect(r.status).toBe(0);
	expect(r.stderr).toMatch(/Startup time|missing node|Loading/); // PoB's own logging went to stderr
	const lines = r.stdout.split("\n").filter(Boolean);
	expect(lines).toHaveLength(3);
	for (const l of lines) expect(JSON.parse(l)).toHaveProperty("jsonrpc", "2.0");
	expect(JSON.parse(lines[1] ?? "{}").error.code).toBe(-32700);
});
