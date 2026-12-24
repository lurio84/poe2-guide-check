import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";
import {
	DownloadError,
	type DownloadOptions,
	download,
	downloadAll,
	isAsset,
	isPicture,
} from "../../browser/worker/download.ts";
import {
	GuideSetChoiceError,
	UnsupportedBuildFileError,
} from "../../browser/worker/guide-input.ts";
import { errorCode } from "../../browser/worker/run-errors.ts";
import { EngineError } from "../../browser/worker/shims/host.ts";
import { ParseError } from "../../src/parse.ts";

// R-38 (spec/R-38.md): downloads of the browser app and what a failed run is called. The clicks and
// the real engine are in browser/scripts/app-flow.mjs.

const GOOD = new TextEncoder().encode("the engine");
const BAD = new TextEncoder().encode("<html>blocked by your network</html>");
const facts = {
	size: GOOD.byteLength,
	sha256: createHash("sha256").update(GOOD).digest("hex"),
};
const URL_ = "https://example.test/engine.wasm?v=1";

/** A Cache with one map behind it. */
function fakeCache(entries: Record<string, Uint8Array> = {}) {
	const held = new Map(Object.entries(entries));
	return {
		held,
		match: async (url: string) => {
			const b = held.get(url);
			return b && new Response(b as BodyInit);
		},
		put: async (url: string, res: Response) => {
			held.set(url, new Uint8Array(await res.arrayBuffer()));
		},
		delete: async (url: string) => held.delete(url),
	};
}
/** A fetch that answers each call with the next item; it records the cache mode of each call. */
function fakeFetch(...answers: Array<() => Response | Promise<Response>>) {
	const modes: Array<RequestCache | undefined> = [];
	const fetch = async (_url: unknown, init?: RequestInit) => {
		modes.push(init?.cache);
		const answer = answers[modes.length - 1];
		if (!answer) throw new Error("one request too many");
		const res = await answer();
		init?.signal?.throwIfAborted();
		return res;
	};
	return { modes, fetch: fetch as typeof globalThis.fetch };
}
const ok = (b: Uint8Array) => () => new Response(b as BodyInit);
const down = () => () => Promise.reject(new TypeError("Failed to fetch"));
/** A body that sends `first` and then stays open until the request is aborted. */
const stalled = (first: Uint8Array) => () =>
	new Response(
		new ReadableStream({
			start: (c) => c.enqueue(first),
			pull: () => new Promise(() => {}),
		}),
	);

const run = (
	f: typeof globalThis.fetch,
	cache = fakeCache(),
	more: Partial<DownloadOptions> = {},
) =>
	download(URL_, {
		cache: cache as unknown as DownloadOptions["cache"],
		check: isAsset(facts),
		stallMs: 1000,
		fetch: f,
		...more,
	});

describe("R-38 downloads", () => {
	test("[R-38] files side by side report their bytes together, out of the total", async () => {
		const other = new TextEncoder().encode("the data pack");
		const files = [
			[URL_, facts],
			[
				"https://example.test/pack.gz",
				{
					size: other.byteLength,
					sha256: createHash("sha256").update(other).digest("hex"),
				},
			],
		] as const;
		const total = GOOD.byteLength + other.byteLength;
		const { fetch } = fakeFetch(ok(GOOD), ok(BAD), ok(other));
		const seen: Array<[number, number]> = [];
		const got = await downloadAll(
			files,
			{ cache: null, stallMs: 1000, fetch },
			(...bytes) => seen.push(bytes),
		);
		expect(got).toEqual([GOOD, other]);
		expect(seen[0]).toEqual([0, total]);
		expect(seen).toContainEqual([GOOD.byteLength, total]);
		expect(seen.at(-1)).toEqual([total, total]);
		// the damaged copy is longer than the file: never more than the total
		expect(Math.max(...seen.map(([received]) => received))).toBe(total);
	});

	test("[R-38] a damaged file is never cached, and one in the cache is replaced", async () => {
		const cache = fakeCache();
		const always = fakeFetch(ok(BAD), ok(BAD));
		await expect(run(always.fetch, cache)).rejects.toMatchObject({
			name: "DownloadError",
			damaged: true,
		});
		expect(cache.held.size).toBe(0);
		// the retry goes past the browser's own cache, which may be what holds the damaged copy
		expect(always.modes).toEqual(["default", "reload"]);

		const poisoned = fakeCache({ [URL_]: BAD });
		const later = fakeFetch(ok(GOOD));
		expect(await run(later.fetch, poisoned)).toEqual(GOOD);
		expect(poisoned.held.get(URL_)).toEqual(GOOD);

		// from then on nothing is downloaded
		expect(await run(fakeFetch().fetch, poisoned)).toEqual(GOOD);
	});

	test("[R-38] a lost connection is tried once more, then it is a download error", async () => {
		const once = fakeFetch(down(), ok(GOOD));
		const bytes: number[] = [];
		const onRetry = vi.fn();
		expect(
			await run(once.fetch, fakeCache(), {
				onBytes: (n) => bytes.push(n),
				onRetry,
			}),
		).toEqual(GOOD);
		expect(onRetry).toHaveBeenCalledTimes(1);
		expect(bytes).toEqual([0, GOOD.byteLength]);

		for (const answer of [down(), () => new Response("", { status: 503 })]) {
			const err = await run(fakeFetch(answer, answer).fetch).catch((e) => e);
			expect(err).toBeInstanceOf(DownloadError);
			expect(errorCode(err)).toBe("download");
		}
	});

	test("[R-38] a download that stops sending is given up after the limit, both times", async () => {
		vi.useFakeTimers();
		try {
			const f = fakeFetch(stalled(GOOD.slice(0, 3)), stalled(GOOD.slice(0, 3)));
			// a real fetch ends its body when it is aborted
			const aborting = (async (url: string, init?: RequestInit) => {
				const res = await f.fetch(url, init);
				const reader = (res.body as ReadableStream<Uint8Array>).getReader();
				return new Response(
					new ReadableStream({
						start(c) {
							init?.signal?.addEventListener("abort", () =>
								c.error(new DOMException("aborted", "AbortError")),
							);
						},
						async pull(c) {
							const { value } = await reader.read();
							if (value) c.enqueue(value);
						},
					}),
				);
			}) as typeof globalThis.fetch;
			const bytes: number[] = [];
			const result = run(aborting, fakeCache(), {
				onBytes: (n) => bytes.push(n),
			}).catch((e) => e);
			await vi.advanceTimersByTimeAsync(2500);
			const err = await result;
			expect(err).toBeInstanceOf(DownloadError);
			expect((err as Error).message).toContain("nothing arrived for 1 s");
			expect(bytes).toEqual([3, 0, 3]);
		} finally {
			vi.useRealTimers();
		}
	});

	test("[R-38] a cancelled download is not tried again", async () => {
		const stop = new AbortController();
		const f = fakeFetch(() => {
			stop.abort();
			return new Response("");
		}, ok(GOOD));
		await expect(
			run(f.fetch, fakeCache(), { signal: stop.signal }),
		).rejects.toBeInstanceOf(DownloadError);
		expect(f.modes).toHaveLength(1);
	});

	test("[R-38] a broken cache is no cache", async () => {
		const broken = {
			match: () => Promise.reject(new Error("no storage")),
			put: () => Promise.reject(new Error("quota")),
			delete: () => Promise.reject(new Error("no storage")),
		} as unknown as ReturnType<typeof fakeCache>;
		expect(await run(fakeFetch(ok(GOOD)).fetch, broken)).toEqual(GOOD);
	});

	test("[R-38] a picture is a WebP or a PNG by its first bytes", () => {
		const frame = readFileSync("assets/art/ui/itemsheaderuniqueleft.webp");
		expect(isPicture(frame)).toBe(true);
		expect(isPicture(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(
			true,
		);
		expect(isPicture(BAD)).toBe(false);
		expect(isPicture(new Uint8Array())).toBe(false);
	});
});

describe("R-38 what a failed run is called", () => {
	test("[R-38] out of memory has its own code, however it is said", () => {
		for (const err of [
			new EngineError(-32000, "not enough memory\n--- stderr tail ---\nx.dds"),
			new EngineError(-32003, "WASM malloc failed for request payload"),
			new RangeError("Out of memory"),
			new RangeError("Array buffer allocation failed"),
			new RangeError("WebAssembly.instantiate(): Out of memory: wasm memory"),
			new Error("could not allocate memory"),
		])
			expect(errorCode(err), err.message).toBe("too_heavy");
		// a missing word is not a memory problem
		expect(errorCode(new EngineError(-32000, "room for more"))).toBe(
			"internal",
		);
	});

	test("[R-38] each kind of failure keeps its own code", () => {
		const codes: Array<[unknown, string]> = [
			[new DownloadError("x", true), "download_damaged"],
			[new DownloadError("out of memory"), "download"],
			[
				new UnsupportedBuildFileError("unknown gem id 'x'"),
				"unsupported_build_file",
			],
			[new GuideSetChoiceError("x"), "bad_set"],
			[new ParseError("x"), "bad_code"],
			[new EngineError(-32002, "x"), "timeout"],
			[new WebAssembly.CompileError("x"), "unsupported_browser"],
			["a plain string", "internal"],
		];
		for (const [err, code] of codes) expect(errorCode(err)).toBe(code);
	});
});
