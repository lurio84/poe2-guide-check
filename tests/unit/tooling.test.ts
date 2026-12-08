import { execFileSync } from "node:child_process";
import { describe, expect, test } from "vitest";

describe("tooling", () => {
	test("protected-path script rejects an unknown mode", () => {
		expect(() =>
			execFileSync("node", ["scripts/check-protected.mjs", "--nope"], {
				stdio: "pipe",
			}),
		).toThrow();
	});
});
