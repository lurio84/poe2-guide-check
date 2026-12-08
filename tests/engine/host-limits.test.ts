import type { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import {
	ENGINE_MEMORY_LIMIT,
	ENGINE_TIMEOUT,
	EngineError,
	EngineHost,
	tasklistWorkingSet,
} from "../../src/engine/host.ts";

const xml = decodeShareCode(
	readFileSync("tests/fixtures/F1/guide.txt", "utf8"),
);
// Microtasks only: the engine's reply needs an I/O turn, so it cannot arrive while we flush.
const flushMicrotasks = async () => {
	for (let i = 0; i < 200; i++) await Promise.resolve();
};
const fakeTimers = () =>
	vi.useFakeTimers({
		toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
	});
const hosts: EngineHost[] = [];
const make = (...a: ConstructorParameters<typeof EngineHost>) => {
	const h = new EngineHost(...a);
	hosts.push(h);
	return h;
};
afterEach(async () => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	for (const h of hosts.splice(0)) await h.shutdown();
});

describe("engine host limits", () => {
	test("a stuck call times out with a code, and queued calls still run", async () => {
		// Fake timers expire the limit before any I/O turn, so the engine cannot answer in
		// time however fast the machine is.
		const host = make({ callTimeoutMs: 100, maxMemoryBytes: 0 });
		const pidBefore = host.pid;
		fakeTimers();
		const stuck = host.call("load", { xml, name: "slow" });
		const stuckResult = stuck.catch((e: unknown) => e);
		const queued = host.call("ping");
		for (let i = 0; i < 50 && vi.getTimerCount() === 0; i++) {
			await flushMicrotasks();
		}
		expect(vi.getTimerCount()).toBe(1); // only the call timeout is armed
		vi.advanceTimersByTime(100);
		vi.useRealTimers();
		host.callTimeoutMs = 60_000; // later calls get the generous limit
		const err = await stuckResult;
		expect(err).toBeInstanceOf(EngineError);
		expect((err as EngineError).code).toBe(ENGINE_TIMEOUT);
		await expect(queued).resolves.toMatchObject({ pong: true });
		expect(host.pid).not.toBe(pidBefore);
	}, 60_000);

	test("exceeding the memory cap kills the engine with a code, then it recovers", async () => {
		// The probe always reports over the cap, so the kill does not race a real (slow,
		// machine-dependent) tasklist probe against the load.
		let over = true;
		const host = make({
			maxMemoryBytes: 20 * 2 ** 20,
			memoryPollMs: 20,
			memoryProbe: async () => (over ? 2 ** 40 : null),
		});
		const pidBefore = host.pid;
		const err = await host
			.call("load", { xml, name: "mem" })
			.catch((e: unknown) => e);
		expect(err).toBeInstanceOf(EngineError);
		expect((err as EngineError).code).toBe(ENGINE_MEMORY_LIMIT);
		over = false;
		host.maxMemoryBytes = 4 * 1024 ** 3;
		await expect(host.call("ping")).resolves.toMatchObject({ pong: true });
		expect(host.pid).not.toBe(pidBefore);
	}, 60_000);

	test.skipIf(process.platform !== "win32")(
		"the real tasklist probe reports a positive working set for a running engine",
		async () => {
			const host = make();
			await expect(host.call("ping")).resolves.toMatchObject({ pong: true });
			const bytes = await tasklistWorkingSet(host.pid);
			expect(bytes).not.toBeNull();
			expect(bytes as number).toBeGreaterThan(0);
		},
		60_000,
	);

	test("a hung tasklist probe resolves to null within its timeout", async () => {
		const hung = (() => undefined) as unknown as typeof execFile;
		const t0 = Date.now();
		await expect(
			tasklistWorkingSet(1, { exec: hung, timeoutMs: 50 }),
		).resolves.toBeNull();
		expect(Date.now() - t0).toBeLessThan(5000);
	});

	test("the tasklist probe timer does not keep the process alive", async () => {
		const spy = vi.spyOn(globalThis, "setTimeout");
		const hung = (() => undefined) as unknown as typeof execFile;
		await tasklistWorkingSet(1, { exec: hung, timeoutMs: 20 });
		const timers = spy.mock.results
			.filter((_r, i) => spy.mock.calls[i]?.[1] === 20)
			.map((r) => r.value as NodeJS.Timeout);
		expect(timers.length).toBeGreaterThan(0);
		for (const t of timers) expect(t.hasRef()).toBe(false);
	});

	test("a throwing or failing tasklist probe resolves to null", async () => {
		const boom = (() => {
			throw new Error("spawn failed");
		}) as unknown as typeof execFile;
		const failing = ((
			_c: string,
			_a: string[],
			_o: unknown,
			cb: (e: Error, out: string) => void,
		) => cb(new Error("ETIMEDOUT"), "")) as unknown as typeof execFile;
		await expect(
			tasklistWorkingSet(1, { exec: boom, timeoutMs: 50 }),
		).resolves.toBeNull();
		await expect(
			tasklistWorkingSet(1, { exec: failing, timeoutMs: 50 }),
		).resolves.toBeNull();
	});

	test("a rejecting or never-answering memory probe does not fail the call", async () => {
		for (const memoryProbe of [
			() => Promise.reject(new Error("probe broke")),
			() => new Promise<number | null>(() => {}),
		]) {
			const host = make({ memoryProbe, memoryPollMs: 20 });
			await expect(host.call("ping")).resolves.toMatchObject({ pong: true });
			const r = await host.call<{ buildId: number }>("load", { xml });
			expect(r.buildId).toBeGreaterThan(0);
		}
	}, 60_000);

	test("a memory probe that never settles is bounded, so later polls still enforce the cap", async () => {
		let calls = 0;
		let over = true;
		const memoryProbe = (): Promise<number | null> => {
			calls++;
			// First probe hangs forever; the next ones report far over the cap.
			return calls === 1
				? new Promise(() => {})
				: Promise.resolve(over ? 2 ** 40 : null);
		};
		const host = make({
			memoryProbe,
			memoryPollMs: 100,
			memoryProbeTimeoutMs: 50,
			callTimeoutMs: 0,
		});
		fakeTimers();
		const res = host
			.call("load", { xml, name: "probe" })
			.catch((e: unknown) => e);
		for (let i = 0; i < 50 && vi.getTimerCount() === 0; i++) {
			await flushMicrotasks();
		}
		vi.advanceTimersByTime(100); // poll 1: the probe hangs
		await flushMicrotasks();
		expect(calls).toBe(1);
		vi.advanceTimersByTime(100); // probe bound expires, then poll 2 runs
		await flushMicrotasks();
		vi.advanceTimersByTime(100);
		await flushMicrotasks();
		vi.useRealTimers();
		expect(calls).toBeGreaterThanOrEqual(2);
		const err = await res;
		expect(err).toBeInstanceOf(EngineError);
		expect((err as EngineError).code).toBe(ENGINE_MEMORY_LIMIT);
		over = false;
		await expect(host.call("ping")).resolves.toMatchObject({ pong: true });
	}, 60_000);
});
