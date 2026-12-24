import { afterEach, describe, expect, test, vi } from "vitest";
import { DecodeError, MAX_CODE_CHARS } from "../../src/decode.ts";
import { ResolveError, resolveBuildInput } from "../../src/input/resolve.ts";
import { runComparison } from "../../src/web/pipeline.ts";

const ok = (body: string) => new Response(body, { status: 200 });
const mockFetch = (
	impl: (url: string, init: RequestInit) => Promise<Response>,
) => {
	const f = vi.fn(impl);
	vi.stubGlobal("fetch", f);
	return f;
};

afterEach(() => vi.unstubAllGlobals());

describe("resolveBuildInput", () => {
	test("[R-25] plain code and XML pass through unchanged without fetching", async () => {
		const f = mockFetch(async () => ok("x"));
		expect(await resolveBuildInput("  eNqr-abc \n")).toBe("  eNqr-abc \n");
		expect(await resolveBuildInput("<PathOfBuilding2/>")).toBe(
			"<PathOfBuilding2/>",
		);
		expect(f).not.toHaveBeenCalled();
	});

	test.each([
		["https://pobb.in/AbC_-1", "https://pobb.in/AbC_-1/raw"],
		["  https://www.pobb.in/AbC/  ", "https://pobb.in/AbC/raw"],
		["https://pobb.in/AbC/raw", "https://pobb.in/AbC/raw"],
		[
			"https://pobb.in/u/some-user/AbC?x=1#frag",
			"https://pobb.in/u/some-user/AbC/raw",
		],
		["https://POBB.IN/u/u1/AbC/raw", "https://pobb.in/u/u1/AbC/raw"],
	])("[R-25] link %s builds raw URL", async (link, raw) => {
		const f = mockFetch(async () => ok("CODE"));
		expect(await resolveBuildInput(link)).toBe("CODE");
		expect(f).toHaveBeenCalledTimes(1);
		expect(f.mock.calls[0]?.[0]).toBe(raw);
	});

	test("[R-25] sends an identifying User-Agent and a timeout signal", async () => {
		const f = mockFetch(async () => ok("CODE"));
		await resolveBuildInput("https://pobb.in/AbC");
		const init = f.mock.calls[0]?.[1] as RequestInit;
		expect((init.headers as Record<string, string>)["User-Agent"]).toMatch(
			/^poe2-guide-check\/\S+ \(\+https:\/\/github\.com\/lurio84\/poe2-guide-check\)$/,
		);
		expect(init.signal).toBeInstanceOf(AbortSignal);
	});

	test("[R-25] the packaged tool sends its real version", async () => {
		// Same constant esbuild sets in the bundles; the zip used to send "unknown".
		vi.stubGlobal("__POE2GC_VERSION__", "9.8.7");
		const f = mockFetch(async () => ok("CODE"));
		await resolveBuildInput("https://pobb.in/AbC");
		const init = f.mock.calls[0]?.[1] as RequestInit;
		expect((init.headers as Record<string, string>)["User-Agent"]).toBe(
			"poe2-guide-check/9.8.7 (+https://github.com/lurio84/poe2-guide-check)",
		);
	});

	test.each([
		"https://example.com/AbC",
		"http://pobb.in/AbC",
		"https://pobb.in.evil.com/AbC",
		"https://user@pobb.in/AbC",
		"https://pobb.in/",
		"https://pobb.in/a/b/c/d",
		"ftp://pobb.in/AbC",
	])("[R-25] %s is rejected without fetching", async (link) => {
		const f = mockFetch(async () => ok("x"));
		await expect(resolveBuildInput(link)).rejects.toThrow(
			"Only pobb.in links are supported; paste the Path of Building code itself for other sites.",
		);
		expect(f).not.toHaveBeenCalled();
	});

	test("[R-25] 404 gives a plain message", async () => {
		mockFetch(async () => new Response("nope SECRETBODY", { status: 404 }));
		const err = await resolveBuildInput("https://pobb.in/AbC").catch((e) => e);
		expect(err).toBeInstanceOf(ResolveError);
		expect(err).toBeInstanceOf(DecodeError);
		expect(err.message).toMatch(/no build at that link/);
		expect(err.message).not.toContain("SECRETBODY");
	});

	test("[R-25] timeout gives a plain message and is not retried", async () => {
		const f = mockFetch(async () => {
			throw new DOMException("timed out", "TimeoutError");
		});
		await expect(resolveBuildInput("https://pobb.in/AbC")).rejects.toThrow(
			/did not answer within 10 seconds/,
		);
		expect(f).toHaveBeenCalledTimes(1);
	});

	test("[R-25] a network error is retried once, then reported", async () => {
		const f = mockFetch(async () => {
			throw new TypeError("fetch failed");
		});
		await expect(resolveBuildInput("https://pobb.in/AbC")).rejects.toThrow(
			/Could not reach pobb\.in/,
		);
		expect(f).toHaveBeenCalledTimes(2);
		const g = mockFetch(async (_u) => {
			if (g.mock.calls.length === 1) throw new TypeError("fetch failed");
			return ok("CODE");
		});
		expect(await resolveBuildInput("https://pobb.in/AbC")).toBe("CODE");
	});

	test("[R-25] a body over the code-size cap is refused, error never echoes it", async () => {
		const big = "Q".repeat(MAX_CODE_CHARS + 2048);
		mockFetch(async () => ok(big));
		const err = await resolveBuildInput("https://pobb.in/AbC").catch((e) => e);
		expect(err).toBeInstanceOf(ResolveError);
		expect(err.message).toMatch(/too large/);
		expect(err.message).not.toContain("QQQQ");
	});

	test("[R-25] web pipeline: a failed link is a DecodeError before any engine starts", async () => {
		mockFetch(async () => new Response("", { status: 404 }));
		await expect(
			runComparison({ guide: "https://pobb.in/AbC", mine: "x" }),
		).rejects.toBeInstanceOf(DecodeError);
		await expect(
			runComparison({ guide: "https://example.com/a", mine: "x" }),
		).rejects.toBeInstanceOf(ResolveError);
	});
});
