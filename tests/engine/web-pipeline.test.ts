import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DecodeError, MAX_CODE_CHARS } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { ParseError } from "../../src/parse.ts";
import { GGG_NOTICE } from "../../src/report/render.ts";
import { runComparison } from "../../src/web/pipeline.ts";

// R-21 target tests (written by Claude, 2026-12-10).

const guide = readFileSync("tests/fixtures/F1/guide.txt", "utf8").trim();
const mine = readFileSync("tests/fixtures/F1/user.txt", "utf8").trim();

const listing = (dir: string) => readdirSync(dir).sort();

afterEach(() => {
	vi.restoreAllMocks();
});

describe("web pipeline", () => {
	test("[R-21] F1 pinnacle-boss: html and json equal the CLI's, no file written, nothing printed", async () => {
		const outDir = mkdtempSync(join(tmpdir(), "poe2gc-r21-"));
		try {
			const cli = spawnSync(
				process.execPath,
				[
					"src/cli.ts",
					"tests/fixtures/F1/guide.txt",
					"tests/fixtures/F1/user.txt",
					"--preset",
					"pinnacle-boss",
					"--out",
					outDir,
				],
				{ encoding: "utf8", env: process.env },
			);
			expect(cli.status, cli.stderr).toBe(0);

			const tmpBefore = listing(tmpdir());
			const cwdBefore = listing(process.cwd());
			const out = vi.spyOn(process.stdout, "write");
			const err = vi.spyOn(process.stderr, "write");

			const res = await runComparison({ guide, mine, preset: "pinnacle-boss" });

			expect(out).not.toHaveBeenCalled();
			expect(err).not.toHaveBeenCalled();
			expect(listing(tmpdir())).toEqual(tmpBefore);
			expect(listing(process.cwd())).toEqual(cwdBefore);

			// No timestamp or path field is normalised: the outputs are compared as written.
			expect(res.html).toBe(readFileSync(join(outDir, "report.html"), "utf8"));
			expect(res.markdown).toBe(
				readFileSync(join(outDir, "report.md"), "utf8"),
			);
			expect(JSON.stringify(res.json)).toBe(
				readFileSync(join(outDir, "report.json"), "utf8"),
			);
			expect(res.notice).toBe(GGG_NOTICE);
		} finally {
			rmSync(outDir, { recursive: true, force: true });
		}
	}, 180_000);

	test("[R-21] an oversize code rejects with DecodeError before any engine is started", async () => {
		const shutdown = vi.spyOn(EngineHost.prototype, "shutdown");
		await expect(
			runComparison({ guide: "A".repeat(MAX_CODE_CHARS + 2048), mine }),
		).rejects.toBeInstanceOf(DecodeError);
		expect(shutdown).not.toHaveBeenCalled();
	});

	test("[R-21] the engine host is shut down when the comparison throws", async () => {
		const shutdown = vi.spyOn(EngineHost.prototype, "shutdown");
		await expect(
			runComparison({
				guide,
				mine,
				guideSets: { skills: "no such skill set" },
			}),
		).rejects.toBeInstanceOf(ParseError);
		expect(shutdown).toHaveBeenCalledTimes(1);
	}, 180_000);
});
