import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DecodeError, MAX_CODE_CHARS } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { ParseError } from "../../src/parse.ts";
import { GGG_NOTICE } from "../../src/report/render.ts";
import { runComparison } from "../../src/web/pipeline.ts";

// R-21 target tests (written by Claude, 2026-12-10).

const guide = readFileSync("tests/fixtures/F4/guide.txt", "utf8").trim();
const mine = readFileSync("tests/fixtures/F4/user.txt", "utf8").trim();

const listing = (dir: string) => readdirSync(dir).sort();

afterEach(() => {
	vi.restoreAllMocks();
});

describe("web pipeline", () => {
	test("[R-21] F4 pinnacle-boss: html and json equal the CLI's, nothing printed", async () => {
		const outDir = mkdtempSync(join(tmpdir(), "poe2gc-r21-"));
		// Aborted in finally so a timed-out run does not keep its engine alive into later tests
		// (engine run 49293727575: the orphan's shutdown() hit the next test's spy).
		const ac = new AbortController();
		try {
			const cli = spawnSync(
				process.execPath,
				[
					"src/cli.ts",
					"tests/fixtures/F4/guide.txt",
					"tests/fixtures/F4/user.txt",
					"--preset",
					"pinnacle-boss",
					"--out",
					outDir,
				],
				{ encoding: "utf8", env: process.env },
			);
			expect(cli.status, cli.stderr).toBe(0);

			const out = vi.spyOn(process.stdout, "write");
			const err = vi.spyOn(process.stderr, "write");

			const res = await runComparison(
				{ guide, mine, preset: "pinnacle-boss" },
				{ signal: ac.signal },
			);

			expect(out).not.toHaveBeenCalled();
			expect(err).not.toHaveBeenCalled();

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
			ac.abort();
			rmSync(outDir, { recursive: true, force: true });
		}
		// Two F1 compares in a row (CLI, then runComparison): 162.5 s on the green CI run
		// 49285392776, 180 s timeout hit on 49293727575 with the runner ~5 % slower.
	}, 360_000);

	test("[R-21] runComparison leaves an empty TEMP and an empty cwd untouched and prints nothing", () => {
		const tmp = mkdtempSync(join(tmpdir(), "poe2gc-r21-tmp-"));
		const cwd = mkdtempSync(join(tmpdir(), "poe2gc-r21-cwd-"));
		try {
			const mod = pathToFileURL(resolve("src/web/pipeline.ts")).href;
			const script = `import { readFileSync } from "node:fs";
const { runComparison } = await import(${JSON.stringify(mod)});
const r = await runComparison({ guide: readFileSync(process.env.G, "utf8"), mine: readFileSync(process.env.M, "utf8"), preset: "pinnacle-boss" });
if (!r.html || !r.json) process.exit(3);`;
			const res = spawnSync(
				process.execPath,
				["--input-type=module", "-e", script],
				{
					cwd,
					encoding: "utf8",
					env: {
						...process.env,
						TEMP: tmp,
						TMP: tmp,
						TMPDIR: tmp,
						G: resolve("tests/fixtures/F4/guide.txt"),
						M: resolve("tests/fixtures/F4/user.txt"),
					},
				},
			);
			expect(res.status, res.stderr).toBe(0);
			expect(res.stdout).toBe("");
			expect(res.stderr).toBe("");
			expect(listing(tmp)).toEqual([]);
			expect(listing(cwd)).toEqual([]);
		} finally {
			rmSync(tmp, { recursive: true, force: true });
			rmSync(cwd, { recursive: true, force: true });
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

	test("[R-22] aborting the signal rejects promptly and leaves no engine process", async () => {
		let pid = -1;
		const realKill = EngineHost.prototype.kill;
		vi.spyOn(EngineHost.prototype, "kill").mockImplementation(function (
			this: EngineHost,
		) {
			pid = this.pid;
			realKill.call(this);
		});
		const ctl = new AbortController();
		const started = Date.now();
		const p = runComparison({ guide, mine }, { signal: ctl.signal });
		const settled = p.then(
			() => "resolved",
			() => "rejected",
		);
		await new Promise((r) => setTimeout(r, 500));
		ctl.abort();
		expect(await settled).toBe("rejected");
		expect(Date.now() - started).toBeLessThan(10_000);
		expect(pid).toBeGreaterThan(0);
		const gone = () => {
			try {
				process.kill(pid, 0);
				return false;
			} catch {
				return true;
			}
		};
		for (let i = 0; i < 50 && !gone(); i++)
			await new Promise((r) => setTimeout(r, 100));
		expect(gone()).toBe(true);
	}, 30_000);
});
