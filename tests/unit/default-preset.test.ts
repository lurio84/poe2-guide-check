import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

// Dynamic imports: the modules/exports do not exist before the implementation,
// and a static import would fail the whole file instead of each test.fails.
// biome-ignore lint/suspicious/noExplicitAny: module shape checked by the tests
const cli = (): Promise<any> => import("../../src/cli.ts");
// biome-ignore lint/suspicious/noExplicitAny: see above
const presets = (): Promise<any> => import("../../src/config/presets.ts");
// biome-ignore lint/suspicious/noExplicitAny: see above
const paths = (): Promise<any> => import("../../src/mcp/" + "report-paths.ts");

// R-10c (spec/R-10.md): the default scenario preset is pinnacle-boss.
const G = "guide-code";
const U = "user-code";

function hashPath(key: string): string {
	const hash = createHash("sha256").update(key).digest("hex").slice(0, 16);
	return join(tmpdir(), "poe2gc", `${hash}.json`);
}

describe("default preset (R-10c)", () => {
	test("[R-10] DEFAULT_PRESET is pinnacle-boss", async () => {
		const { DEFAULT_PRESET } = await presets();
		expect(DEFAULT_PRESET).toBe("pinnacle-boss");
	});

	test("[R-10] CLI without --preset uses the default", async () => {
		const { parseCliArgs } = await cli();
		const r = parseCliArgs(["g.txt", "m.txt"]);
		expect(r.kind).toBe("run");
		if (r.kind === "run") expect(r.preset).toBe("pinnacle-boss");
	});

	test("[R-10] CLI --preset none stays valid", async () => {
		const { parseCliArgs } = await cli();
		const r = parseCliArgs(["g.txt", "m.txt", "--preset", "none"]);
		expect(r.kind).toBe("run");
		if (r.kind === "run") expect(r.preset).toBe("none");
	});

	test("[R-10] CLI usage names the new default", async () => {
		const { USAGE } = await cli();
		expect(USAGE).toContain("default: pinnacle-boss");
		expect(USAGE).not.toContain("default: none");
	});

	test("[R-10] MCP path: omitted preset equals explicit pinnacle-boss", async () => {
		const { reportPathsFor } = await paths();
		expect(reportPathsFor(G, U)).toEqual(reportPathsFor(G, U, "pinnacle-boss"));
		expect(reportPathsFor(G, U).jsonPath).toBe(
			hashPath(`${G}\n${U}\npinnacle-boss`),
		);
	});

	test("[R-10] MCP path: explicit none keeps the old hash", async () => {
		const { reportPathsFor } = await paths();
		expect(reportPathsFor(G, U, "none").jsonPath).toBe(hashPath(`${G}\n${U}`));
		expect(reportPathsFor(G, U, "mapping").jsonPath).toBe(
			hashPath(`${G}\n${U}\nmapping`),
		);
	});
});
