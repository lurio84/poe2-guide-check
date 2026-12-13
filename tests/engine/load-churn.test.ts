import { readFileSync } from "node:fs";
import { afterAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// Regression: alternating loads of builds with attribute overrides in ONE engine process used to
// get ~4x slower each time (state accumulating across loads) until the engine hung at 20+ GB.
const xmlOf = (rel: string) =>
	decodeShareCode(readFileSync(`tests/fixtures/${rel}`, "utf8"));

const LOADS = 24;
const PER_LOAD_MS = 8000;

describe("load churn (engine runaway)", () => {
	const host = new EngineHost();
	afterAll(async () => {
		await host.shutdown();
	});

	test(
		"alternating F1 guide/user loads stay bounded",
		async () => {
			const xmls = [xmlOf("F1/guide.txt"), xmlOf("F1/user.txt")];
			// Boot the engine before timing: PoB2 868135a also loads tree 1_0 at startup, and the
			// boot is not the per-load growth this test guards against.
			await host.call("ping");
			const times: number[] = [];
			for (let i = 0; i < LOADS; i++) {
				const t0 = performance.now();
				await host.call("load", { xml: xmls[i % 2], name: `churn${i}` });
				times.push(performance.now() - t0);
				const slow = Math.max(...times);
				if (slow > PER_LOAD_MS) break; // fail fast instead of waiting for a hang
			}
			const first = Math.max(times[0] ?? 0, times[1] ?? 0, 500);
			expect(times.length).toBe(LOADS);
			for (const t of times) {
				expect(t).toBeLessThan(PER_LOAD_MS);
				expect(t).toBeLessThan(first * 5);
			}
		},
		LOADS * PER_LOAD_MS,
	);
});
