import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../src/compare/report.ts";
import { decodeShareCode } from "../src/decode.ts";
import { EngineHost } from "../src/engine/host.ts";
import {
	parseSupportedTreeVersions,
	UnsupportedTreeVersionError,
} from "../src/version.ts";

const STAGE_SCRIPT = resolve("scripts/stage-runtime.mjs");
const SMOKE_SCRIPT = resolve("scripts/smoke.mjs");
const CLI_ENTRY = resolve("src/cli.ts");
// The 1.0 pairs (moved off the 0.5 F1-F3 on 2026-12-21).
const FIXTURE_PAIRS = ["F4", "F5", "F6", "F7"] as const;

// Measured staged size at PoB2 v0.27.0 fe64d19, last two TreeData versions: 46.8 MiB without the
// pictures of Path of Building's window (250.3 MiB with them, until 2026-12-24).
const MAX_STAGED_MIB = 60;

const devRuntime = resolve(process.env.POE2GC_RUNTIME ?? "runtime");
const luajitName = process.platform === "win32" ? "luajit.exe" : "luajit";
const hasRuntime =
	existsSync(join(devRuntime, "bin", luajitName)) &&
	existsSync(join(devRuntime, "pob2", "src", "Launch.lua"));

type FileSnapshot = { path: string; size: number; mtimeMs: number };

function snapshotDir(rootDir: string): {
	files: FileSnapshot[];
	totalBytes: number;
} {
	const files: FileSnapshot[] = [];
	let totalBytes = 0;
	const walk = (dir: string) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const full = join(dir, entry.name);
			if (entry.isDirectory()) {
				walk(full);
			} else if (entry.isFile()) {
				const st = statSync(full);
				totalBytes += st.size;
				files.push({
					path: relative(rootDir, full).replaceAll("\\", "/"),
					size: st.size,
					mtimeMs: st.mtimeMs,
				});
			}
		}
	};
	walk(rootDir);
	files.sort((a, b) => a.path.localeCompare(b.path));
	return { files, totalBytes };
}

function chmodTree(dir: string, readOnly: boolean): void {
	const dirMode = readOnly ? 0o555 : 0o755;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			if (!readOnly) chmodSync(full, dirMode);
			chmodTree(full, readOnly);
			if (readOnly) chmodSync(full, dirMode);
		} else if (entry.isFile()) {
			// Clear or restore only the write bits; keep exec bits (bin/luajit must stay runnable).
			const mode = statSync(full).mode & 0o777;
			chmodSync(full, readOnly ? mode & ~0o222 : mode | 0o200);
		}
	}
}

function setReadOnly(dir: string, readOnly: boolean): void {
	if (process.platform !== "win32") {
		chmodTree(dir, readOnly);
		return;
	}
	const flag = readOnly ? "+R" : "-R";
	const res = spawnSync("attrib", [flag, "/S"], {
		cwd: dir,
		encoding: "utf8",
		timeout: 120_000,
	});
	if (res.status !== 0) {
		throw new Error(
			`attrib ${flag} /S failed (exit ${res.status}): ${res.stderr}`,
		);
	}
}

function runCli(args: string[], runtimeDir: string) {
	return spawnSync(process.execPath, [CLI_ENTRY, ...args], {
		encoding: "utf8",
		env: { ...process.env, POE2GC_RUNTIME: runtimeDir },
		timeout: 300_000,
	});
}

describe.skipIf(!hasRuntime)("[local] staged release runtime", () => {
	let stagedDir = "";
	let outRoot = "";
	let initialSnapshot: FileSnapshot[] = [];
	let stagedBytes = 0;
	let stageStdout = "";

	beforeAll(() => {
		stagedDir = mkdtempSync(join(tmpdir(), "poe2gc-stage-rt-"));
		outRoot = mkdtempSync(join(tmpdir(), "poe2gc-stage-out-"));

		const stage = spawnSync(process.execPath, [STAGE_SCRIPT, stagedDir], {
			encoding: "utf8",
			env: { ...process.env, POE2GC_RUNTIME: devRuntime },
			timeout: 120_000,
		});
		expect(stage.status, stage.stderr).toBe(0);
		stageStdout = stage.stdout;

		setReadOnly(stagedDir, true);
		const snap = snapshotDir(stagedDir);
		initialSnapshot = snap.files;
		stagedBytes = snap.totalBytes;
	}, 180_000);

	afterAll(() => {
		if (stagedDir && existsSync(stagedDir)) {
			try {
				setReadOnly(stagedDir, false);
			} catch {
				// best-effort cleanup
			}
			rmSync(stagedDir, { recursive: true, force: true });
		}
		if (outRoot && existsSync(outRoot)) {
			rmSync(outRoot, { recursive: true, force: true });
		}
	}, 120_000);

	test(`[local] [R-26-ship] staged runtime size is under ${MAX_STAGED_MIB} MiB and excludes .git`, () => {
		expect(stagedBytes).toBeGreaterThan(0);
		expect(stagedBytes).toBeLessThan(MAX_STAGED_MIB * 2 ** 20);
		expect(existsSync(join(stagedDir, "pob2", ".git"))).toBe(false);
		expect(existsSync(join(stagedDir, "pob2", "PIN"))).toBe(true);
		expect(existsSync(join(stagedDir, "lua", "bridge.lua"))).toBe(true);
	});

	test("[local] [R-26-ship] every Path of Building file is staged except its window pictures and the older trees", () => {
		const src = join(devRuntime, "pob2", "src");
		const versions = parseSupportedTreeVersions(
			readFileSync(join(src, "GameVersions.lua"), "utf8"),
		);
		const older = versions.slice(0, -2).map((v) => `TreeData/${v}/`);
		const picture = /\.(png|jpg|dds\.zst)$/;
		const wanted = snapshotDir(src)
			.files.filter(
				({ path }) =>
					(/^[^/]+\.lua$/.test(path) ||
						/^(Classes|Data|Modules|TreeData)\//.test(path)) &&
					!older.some((dir) => path.startsWith(dir)) &&
					!picture.test(path),
			)
			.map(({ path, size }) => `${path} ${size}`);
		const staged = snapshotDir(join(stagedDir, "pob2", "src")).files.map(
			({ path, size }) => `${path} ${size}`,
		);
		expect(staged).toEqual(wanted);
		for (const v of versions.slice(-2))
			expect(
				existsSync(join(stagedDir, `pob2/src/TreeData/${v}/tree.lua`)),
			).toBe(true);
		const kinds = new Set(
			snapshotDir(stagedDir).files.map(({ path }) =>
				path.replace(/^.*\./, "").toLowerCase(),
			),
		);
		for (const kind of ["png", "jpg", "zst", "dds"])
			expect(kinds.has(kind), kind).toBe(false);
	});

	test("[local] staged TreeData holds exactly the last two tree versions and keeps non-version dirs", () => {
		const gameVersionsSrc = readFileSync(
			join(devRuntime, "pob2", "src", "GameVersions.lua"),
			"utf8",
		);
		const allVersions = parseSupportedTreeVersions(gameVersionsSrc);
		expect(allVersions.length).toBeGreaterThanOrEqual(2);
		const expectedVersions = allVersions.slice(-2);
		const allVersionSet = new Set(allVersions);

		const devTreeData = join(devRuntime, "pob2", "src", "TreeData");
		const stagedTreeData = join(stagedDir, "pob2", "src", "TreeData");

		const stagedVersionDirs = readdirSync(stagedTreeData, {
			withFileTypes: true,
		})
			.filter((e) => e.isDirectory() && allVersionSet.has(e.name))
			.map((e) => e.name)
			.sort();
		expect(stagedVersionDirs).toEqual([...expectedVersions].sort());

		const devNonVersionDirs = readdirSync(devTreeData, { withFileTypes: true })
			.filter((e) => e.isDirectory() && !allVersionSet.has(e.name))
			.map((e) => e.name)
			.sort();
		const stagedNonVersionDirs = readdirSync(stagedTreeData, {
			withFileTypes: true,
		})
			.filter((e) => e.isDirectory() && !allVersionSet.has(e.name))
			.map((e) => e.name)
			.sort();
		expect(stagedNonVersionDirs).toEqual(devNonVersionDirs);

		expect(stageStdout).toContain(expectedVersions.join(", "));
	});

	test("[local] [R-34-side] staged runtime refuses third-newest treeVersion while host stays usable for F4", async () => {
		const gameVersionsSrc = readFileSync(
			join(devRuntime, "pob2", "src", "GameVersions.lua"),
			"utf8",
		);
		const allVersions = parseSupportedTreeVersions(gameVersionsSrc);
		expect(allVersions.length).toBeGreaterThanOrEqual(3);
		const thirdNewest = allVersions[allVersions.length - 3] as string;

		const f4Guide = decodeShareCode(
			readFileSync(resolve("tests/fixtures/F4/guide.txt"), "utf8"),
		);
		const f4User = decodeShareCode(
			readFileSync(resolve("tests/fixtures/F4/user.txt"), "utf8"),
		);
		const oldGuide = f4Guide.replace(
			/treeVersion="[^"]*"/g,
			`treeVersion="${thirdNewest}"`,
		);

		const prevRuntime = process.env.POE2GC_RUNTIME;
		process.env.POE2GC_RUNTIME = stagedDir;
		const host = new EngineHost();
		try {
			const pidBefore = host.pid;
			await expect(
				host.call("load", { xml: oldGuide, name: "third-newest" }),
			).rejects.toThrow(UnsupportedTreeVersionError);
			await expect(compareReport(host, oldGuide, f4User)).rejects.toThrow(
				`The guide's passive tree was made for Early Access (${thirdNewest.replace("_", ".")}).`,
			);
			expect(host.pid).toBe(pidBefore);

			const loaded = await host.call<{ buildId: number; ok: boolean }>("load", {
				xml: f4Guide,
				name: "f4-guide",
			});
			expect(loaded.ok).toBe(true);
			const report = await compareReport(host, f4Guide, f4User);
			expect(report.dpsStat).toBeTruthy();
			expect(report.mainSkill.guide.gem).toBeTruthy();
			expect(host.pid).toBe(pidBefore);
		} finally {
			await host.shutdown();
			if (prevRuntime === undefined) delete process.env.POE2GC_RUNTIME;
			else process.env.POE2GC_RUNTIME = prevRuntime;
		}
	}, 180_000);

	test("[local] smoke check passes against staged read-only runtime without .git", () => {
		const res = spawnSync(process.execPath, [SMOKE_SCRIPT], {
			encoding: "utf8",
			env: { ...process.env, POE2GC_RUNTIME: stagedDir },
			timeout: 120_000,
		});
		expect(res.status, res.stderr).toBe(0);
		expect(res.stdout).toContain("smoke: OK");
	}, 120_000);

	for (const id of FIXTURE_PAIRS) {
		const guide = resolve(`tests/fixtures/${id}/guide.txt`);
		const user = resolve(`tests/fixtures/${id}/user.txt`);

		test.skipIf(!existsSync(guide) || !existsSync(user))(
			`[local] CLI on ${id} with staged read-only runtime matches dev runtime and writes nothing`,
			() => {
				const outStaged = join(outRoot, `${id}-staged`);
				const outDev = join(outRoot, `${id}-dev`);

				const stagedRes = runCli([guide, user, "--out", outStaged], stagedDir);
				expect(stagedRes.status, stagedRes.stderr).toBe(0);
				expect(stagedRes.stderr).toBe("");

				const devRes = runCli([guide, user, "--out", outDev], devRuntime);
				expect(devRes.status, devRes.stderr).toBe(0);
				expect(devRes.stderr).toBe("");

				const stagedJson = JSON.parse(
					readFileSync(join(outStaged, "report.json"), "utf8"),
				) as unknown;
				const devJson = JSON.parse(
					readFileSync(join(outDev, "report.json"), "utf8"),
				) as unknown;
				expect(stagedJson).toEqual(devJson);

				const after = snapshotDir(stagedDir).files;
				expect(after).toEqual(initialSnapshot);
			},
			300_000,
		);
	}
});
