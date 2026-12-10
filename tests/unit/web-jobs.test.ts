import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { DecodeError } from "../../src/decode.ts";
import { Busy, JobRunner, type RunFn, Timeout } from "../../src/web/jobs.ts";
import type { RunComparisonResult } from "../../src/web/pipeline.ts";

// R-22 tests (written by Claude, 2026-12-10). Fake engine and fake clock; no PoB.

const RES = { html: "h", json: {}, markdown: "m", notice: "n" };

interface Call {
	guide: string;
	killed: boolean;
	resolve: (r?: RunComparisonResult) => void;
	reject: (e: unknown) => void;
}

function fake() {
	const calls: Call[] = [];
	const run: RunFn = (input, { signal }) =>
		new Promise((resolve, reject) => {
			const c: Call = {
				guide: input.guide,
				killed: false,
				resolve: (r) => resolve(r ?? RES),
				reject,
			};
			signal.addEventListener("abort", () => {
				c.killed = true;
			});
			calls.push(c);
		});
	const at = (i: number): Call => {
		const c = calls[i];
		if (!c) throw new Error(`no call ${i}`);
		return c;
	};
	return { calls, run, at };
}

const inp = (g: string) => ({ guide: g, mine: "m" });
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe("[R-22] job runner", () => {
	test("[R-22] queue full -> Busy", () => {
		const f = fake();
		const r = new JobRunner({ run: f.run });
		for (let i = 0; i < 10; i++) r.submit(inp(`g${i}`));
		expect(() => r.submit(inp("x"))).toThrow(Busy);
		expect(f.calls).toHaveLength(2);
	});

	test("[R-22] FIFO order and positions", async () => {
		const f = fake();
		const r = new JobRunner({ run: f.run });
		const ids = [0, 1, 2, 3].map((i) => r.submit(inp(`g${i}`)));
		expect(ids.map((x) => x.position)).toEqual([0, 0, 1, 2]);
		expect(r.status(ids[0]?.job as string)?.state).toBe("running");
		expect(r.status(ids[3]?.job as string)).toMatchObject({
			state: "queued",
			position: 2,
		});
		f.at(1).resolve();
		await flush();
		expect(f.calls.map((c) => c.guide)).toEqual(["g0", "g1", "g2"]);
		expect(r.status(ids[3]?.job as string)?.position).toBe(1);
		f.at(0).resolve();
		await flush();
		expect(f.calls.map((c) => c.guide)).toEqual(["g0", "g1", "g2", "g3"]);
		expect(r.status(ids[1]?.job as string)?.state).toBe("done");
	});

	test("[R-22] deadline kills the engine and calls the refund hook", async () => {
		const f = fake();
		const hook = vi.fn();
		const r = new JobRunner({ run: f.run, onServerFailure: hook });
		const { job } = r.submit(inp("g"));
		await vi.advanceTimersByTimeAsync(149_999);
		expect(r.status(job)?.state).toBe("running");
		await vi.advanceTimersByTimeAsync(1);
		expect(r.status(job)).toMatchObject({
			state: "failed",
			failure: { name: "Timeout" },
		});
		expect(f.at(0).killed).toBe(true);
		expect(hook).toHaveBeenCalledExactlyOnceWith(job);
		expect(new Timeout(1).name).toBe("Timeout");
	});

	test("[R-22] engine crash calls the hook, bad input does not", async () => {
		const f = fake();
		const hook = vi.fn();
		const r = new JobRunner({ run: f.run, onServerFailure: hook });
		const bad = r.submit(inp("bad")).job;
		const crash = r.submit(inp("crash")).job;
		f.at(0).reject(new DecodeError("nope"));
		f.at(1).reject(new Error("engine exited with code 1"));
		await flush();
		expect(r.status(bad)?.state).toBe("failed");
		expect(r.status(crash)?.state).toBe("failed");
		expect(hook).toHaveBeenCalledExactlyOnceWith(crash);
	});

	test("[R-22] cancel a queued job and a running job", async () => {
		const f = fake();
		const hook = vi.fn();
		const r = new JobRunner({ run: f.run, onServerFailure: hook });
		const a = r.submit(inp("a")).job;
		r.submit(inp("b"));
		const c = r.submit(inp("c")).job;
		const d = r.submit(inp("d")).job;
		expect(r.cancel(c)).toBe(true);
		expect(r.status(c)?.state).toBe("cancelled");
		expect(r.status(d)?.position).toBe(1);
		expect(f.calls).toHaveLength(2);
		expect(r.cancel(a)).toBe(true);
		expect(f.at(0).killed).toBe(true);
		expect(r.status(a)?.state).toBe("cancelled");
		expect(f.calls.map((x) => x.guide)).toEqual(["a", "b", "d"]);
		expect(hook).not.toHaveBeenCalled();
	});

	test("[R-22] take returns the result once, then it is gone", async () => {
		const f = fake();
		const r = new JobRunner({ run: f.run });
		const { job } = r.submit(inp("g"));
		expect(r.take(job)).toBeUndefined();
		f.at(0).resolve();
		await flush();
		expect(r.take(job)).toEqual(RES);
		expect(r.take(job)).toBeUndefined();
		expect(r.status(job)).toBeUndefined();
	});

	test("[R-22] unfetched results and failures are dropped after 10 min", async () => {
		const f = fake();
		const r = new JobRunner({ run: f.run });
		const ok = r.submit(inp("a")).job;
		const ko = r.submit(inp("b")).job;
		f.at(0).resolve();
		f.at(1).reject(new DecodeError("x"));
		await flush();
		await vi.advanceTimersByTimeAsync(599_999);
		expect(r.status(ok)?.state).toBe("done");
		expect(r.status(ko)?.state).toBe("failed");
		await vi.advanceTimersByTimeAsync(1);
		expect(r.status(ok)).toBeUndefined();
		expect(r.status(ko)).toBeUndefined();
		expect(r.take(ok)).toBeUndefined();
	});

	test("[R-22] ids are 128-bit, unique, url-safe", () => {
		const f = fake();
		const r = new JobRunner({ run: f.run, maxQueued: 100 });
		const ids = new Set<string>();
		for (let i = 0; i < 50; i++) ids.add(r.submit(inp("g")).job);
		expect(ids.size).toBe(50);
		for (const id of ids) {
			expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
			expect(Buffer.from(id, "base64url")).toHaveLength(16);
		}
		expect(r.status("nope")).toBeUndefined();
	});

	test("[R-22] limits are constructor options", () => {
		const f = fake();
		const r = new JobRunner({ run: f.run, concurrency: 1, maxQueued: 1 });
		r.submit(inp("a"));
		r.submit(inp("b"));
		expect(() => r.submit(inp("c"))).toThrow(Busy);
	});
});
