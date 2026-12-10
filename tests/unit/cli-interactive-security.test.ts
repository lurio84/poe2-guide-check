import { afterEach, describe, expect, test, vi } from "vitest";
import { openCommandFor } from "../../src/cli.ts";
import { ResolveError, resolveBuildInput } from "../../src/input/resolve.ts";

afterEach(() => vi.unstubAllGlobals());

describe("[R-26] hardening", () => {
	test("[R-26] a pobb.in redirect is not followed: typed error, one fetch", async () => {
		const f = vi.fn(
			async () =>
				new Response(null, {
					status: 302,
					headers: { location: "http://127.0.0.1/x" },
				}),
		);
		vi.stubGlobal("fetch", f);
		await expect(
			resolveBuildInput("https://pobb.in/AbC"),
		).rejects.toBeInstanceOf(ResolveError);
		expect(f).toHaveBeenCalledTimes(1);
		const init = f.mock.calls[0] as unknown as [string, RequestInit];
		expect(init[1].redirect).toBe("manual");
	});

	test.each(["https://pobb.in/raw", "https://pobb.in/u/bob/raw"])(
		"[R-26] %s (no build id) is rejected without fetching",
		async (link) => {
			const f = vi.fn(async () => new Response("x"));
			vi.stubGlobal("fetch", f);
			await expect(resolveBuildInput(link)).rejects.toBeInstanceOf(
				ResolveError,
			);
			expect(f).not.toHaveBeenCalled();
		},
	);

	test("[R-26] the opener uses argv only, never cmd, even with & and % in the path", () => {
		const p = "C:\\tools\\poe2&x\\100%\\reports\\1\\report.html";
		expect(openCommandFor(p, "win32")).toEqual({
			cmd: "explorer.exe",
			args: [p],
		});
		expect(openCommandFor(p, "linux").cmd).toBe("xdg-open");
	});
});
