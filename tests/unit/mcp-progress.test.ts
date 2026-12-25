import type { ServerContext } from "@modelcontextprotocol/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { PROGRESS_EVERY_MS, withProgress } from "../../src/mcp/progress.ts";

// R-12-progress (spec/R-12.md): when progress is sent. The real stdio server: tests/engine/mcp-progress.test.ts.

const request = (progressToken?: string) => {
	const cancel = new AbortController();
	const sent: unknown[] = [];
	const ctx = {
		mcpReq: {
			signal: cancel.signal,
			...(progressToken !== undefined ? { _meta: { progressToken } } : {}),
			notify: async (n: unknown) => {
				sent.push(n);
			},
		},
	} as unknown as ServerContext;
	return { ctx, sent, cancel };
};

/** A piece of work that ends when the test says so. */
const pending = () => {
	let end!: (fail?: Error) => void;
	const work = new Promise<string>((resolve, reject) => {
		end = (fail) => (fail ? reject(fail) : resolve("done"));
	});
	return { work: () => work, end };
};

const note = (progress: number) => ({
	method: "notifications/progress",
	params: { progressToken: "t", progress },
});
const wait = (times: number) =>
	vi.advanceTimersByTimeAsync(times * PROGRESS_EVERY_MS);

describe("R-12-progress", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	test("[R-12] a token gets rising progress until the result, nothing after", async () => {
		const { ctx, sent } = request("t");
		const { work, end } = pending();
		const result = withProgress(ctx, work);
		await wait(3);
		end();
		expect(await result).toBe("done");
		await wait(3);
		expect(sent).toEqual([note(1), note(2), note(3)]);
	});

	test("[R-12] nothing without a token", async () => {
		const { ctx, sent } = request();
		const { work, end } = pending();
		const result = withProgress(ctx, work);
		await wait(3);
		end();
		await result;
		expect(sent).toEqual([]);
	});

	test("[R-12] nothing after the request is cancelled, or after an error", async () => {
		const cancelled = request("t");
		const first = pending();
		const a = withProgress(cancelled.ctx, first.work);
		await wait(1);
		cancelled.cancel.abort();
		await wait(3);
		expect(cancelled.sent).toEqual([note(1)]);
		first.end();
		await a;

		const failed = request("t");
		const second = pending();
		const b = withProgress(failed.ctx, second.work).catch(
			(e: Error) => e.message,
		);
		second.end(new Error("no"));
		expect(await b).toBe("no");
		await wait(3);
		expect(failed.sent).toEqual([]);
	});
});
