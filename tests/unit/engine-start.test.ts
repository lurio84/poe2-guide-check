import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";

afterEach(() => vi.unstubAllEnvs());

describe("[R-04b] an engine that cannot start", () => {
	test("[R-04b] shutdown returns even when it is called before the failed start is reported", async () => {
		vi.stubEnv("POE2GC_RUNTIME", join(import.meta.dirname, "no-runtime"));
		const host = new EngineHost();
		const code = await host.shutdown();
		expect(code).not.toBe(0);
		expect(host.startError?.message).toMatch(/^spawn .*ENOENT$/);
		expect(await host.shutdown()).toBe(code);
	}, 5_000);

	test("[R-04b] a call fails with -32001 and startError says why", async () => {
		vi.stubEnv("POE2GC_RUNTIME", join(import.meta.dirname, "no-runtime"));
		const host = new EngineHost();
		await expect(host.call("ping")).rejects.toMatchObject({ code: -32001 });
		expect(host.startError).toBeInstanceOf(Error);
		await host.shutdown();
	}, 5_000);
});
