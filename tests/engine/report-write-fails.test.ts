import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import { runCli } from "../../src/cli.ts";
import { handleCompareBuilds, shutdownEngine } from "../../src/mcp/compare.ts";
import { reportPathsFor } from "../../src/mcp/report-paths.ts";

// R-12-error and R-26: the comparison works and a report file cannot be written (a folder has its name).

const TMP = mkdtempSync(join(tmpdir(), "poe2gc-write-"));
const file = (side: string) => `tests/fixtures/F5/${side}.txt`;
const code = (side: string) => readFileSync(file(side), "utf8");
afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});
afterAll(async () => {
	await shutdownEngine();
	rmSync(TMP, { recursive: true, force: true });
});

test("[R-26] the CLI names the report file and says it is a write", async () => {
	mkdirSync(join(TMP, "out", "report.md"), { recursive: true });
	const errs: string[] = [];
	vi.spyOn(process.stderr, "write").mockImplementation((c) => {
		errs.push(String(c));
		return true;
	});
	const args = [file("guide"), file("user"), "--preset", "none"];
	expect(await runCli([...args, "--out", join(TMP, "out")])).toBe(1);
	expect(errs.join("")).toBe(
		'Failed to write "report.md": it is a folder, not a file\n',
	);
}, 300_000);

test("[R-12] the MCP tool names the report file and says it is a write", async () => {
	for (const name of ["TEMP", "TMP", "TMPDIR"]) vi.stubEnv(name, TMP);
	const { mdPath } = reportPathsFor(code("guide"), code("user"), "none");
	expect(mdPath.startsWith(TMP)).toBe(true);
	mkdirSync(mdPath, { recursive: true });
	vi.spyOn(console, "error").mockImplementation(() => {});
	const res = await handleCompareBuilds(code("guide"), code("user"), "none");
	expect("isError" in res && res.isError).toBe(true);
	expect(res.content[0]?.text).toMatch(
		/^compare_builds failed: Failed to write "[0-9a-f]{16}\.md": it is a folder, not a file( |$)/,
	);
	expect(res.content[0]?.text).not.toContain("poe2gc-write-");
}, 300_000);
