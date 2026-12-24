import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import {
	getDefaultEnvironment,
	StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const PACKAGE_SCRIPT = resolve("scripts/package-release.mjs");
const NODE_WIN_PIN_PATH = resolve("packaging/node-win.json");
const CLI_ENTRY = resolve("src/cli.ts");
const F4_GUIDE = resolve("tests/fixtures/F4/guide.txt");
const F4_USER = resolve("tests/fixtures/F4/user.txt");

const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf8")) as {
	name: string;
	version: string;
};

const devRuntime = resolve(process.env.POE2GC_RUNTIME ?? "runtime");
const luajitName = process.platform === "win32" ? "luajit.exe" : "luajit";
const hasRuntime =
	existsSync(join(devRuntime, "bin", luajitName)) &&
	existsSync(join(devRuntime, "pob2", "src", "Launch.lua"));

function extractZip(archivePath: string, destDir: string): void {
	if (process.platform === "win32") {
		const ps = [
			"$ErrorActionPreference = 'Stop'",
			"Add-Type -AssemblyName System.IO.Compression.FileSystem",
			`[System.IO.Compression.ZipFile]::ExtractToDirectory('${archivePath.replaceAll("'", "''")}', '${destDir.replaceAll("'", "''")}')`,
		].join("; ");
		execFileSync(
			"powershell.exe",
			["-NoProfile", "-NonInteractive", "-Command", ps],
			{ encoding: "utf8", timeout: 180_000 },
		);
		return;
	}
	execFileSync("unzip", ["-q", archivePath, "-d", destDir], {
		encoding: "utf8",
		timeout: 180_000,
	});
}

type ManifestJson = {
	manifest_version: string;
	name: string;
	version: string;
	server: {
		type: string;
		entry_point: string;
		mcp_config: {
			command: string;
			args: string[];
			env?: Record<string, string>;
		};
	};
	compatibility?: {
		platforms?: string[];
		runtimes?: { node?: string };
	};
};

describe.skipIf(!hasRuntime || process.platform !== "win32")(
	"[local] release packaging (.mcpb and CLI .zip)",
	() => {
		let workRoot = "";
		let outDir = "";
		let zipExtracted = "";
		let mcpbExtracted = "";
		let mcpbArchive = "";
		let zipArchive = "";

		beforeAll(() => {
			workRoot = mkdtempSync(join(tmpdir(), "poe2gc-release-test-"));
			outDir = join(workRoot, "out");
			zipExtracted = join(workRoot, "zip-extracted");
			mcpbExtracted = join(workRoot, "mcpb-extracted");

			const res = spawnSync(process.execPath, [PACKAGE_SCRIPT, outDir], {
				encoding: "utf8",
				env: { ...process.env, POE2GC_RUNTIME: devRuntime },
				timeout: 360_000,
			});
			expect(res.status, `${res.stdout}\n${res.stderr}`).toBe(0);

			const baseName = `${pkg.name}-${pkg.version}-win32`;
			mcpbArchive = join(outDir, `${baseName}.mcpb`);
			zipArchive = join(outDir, `${baseName}.zip`);
			expect(existsSync(mcpbArchive)).toBe(true);
			expect(existsSync(zipArchive)).toBe(true);

			extractZip(zipArchive, zipExtracted);
			extractZip(mcpbArchive, mcpbExtracted);
		}, 420_000);

		afterAll(() => {
			if (workRoot && existsSync(workRoot)) {
				rmSync(workRoot, { recursive: true, force: true });
			}
		}, 120_000);

		test("[local] THIRD_PARTY_NOTICES.md is included in both .mcpb and .zip", () => {
			const zipNotice = join(zipExtracted, "THIRD_PARTY_NOTICES.md");
			const mcpbNotice = join(mcpbExtracted, "THIRD_PARTY_NOTICES.md");
			expect(existsSync(zipNotice)).toBe(true);
			expect(existsSync(mcpbNotice)).toBe(true);

			for (const p of [zipNotice, mcpbNotice]) {
				const text = readFileSync(p, "utf8");
				expect(text).toContain("Path of Building Community");
				expect(text).toContain("LuaJIT");
				expect(text).toContain("base64.lua");
				expect(text).toContain("@modelcontextprotocol/server");
				expect(text).toContain("zod");
			}
		});

		test("[local] [R-26-ship] both archives carry the licences and no picture of Path of Building's window", () => {
			for (const dir of [zipExtracted, mcpbExtracted]) {
				for (const file of [
					"LICENSE",
					"runtime/pob2/LICENSE.md",
					"runtime/pob2/runtime/lua/base64.lua",
				])
					expect(statSync(join(dir, file)).size, file).toBeGreaterThan(0);
				const pictures = readdirSync(join(dir, "runtime"), {
					recursive: true,
					encoding: "utf8",
				}).filter((f) => /\.(png|jpg|dds|zst)$/i.test(f));
				expect(pictures).toEqual([]);
			}
		});

		test("[local] [R-26-ship] the zip has a start file with the version, which poe2gc.cmd --version prints too", () => {
			const text = readFileSync(join(zipExtracted, "START HERE.txt"), "utf8");
			expect(text).toMatch(/^PoE2 Guide Check \S+\r\n/);
			expect(text.split("\r\n")[0]).toBe(`PoE2 Guide Check ${pkg.version}`);
			expect(text).toContain("Double-click poe2gc.cmd");
			expect(text).toContain("https://github.com/lurio84/poe2-guide-check");
			const res = spawnSync(
				process.env.ComSpec ?? "cmd.exe",
				["/d", "/c", join(zipExtracted, "poe2gc.cmd"), "--version"],
				{ encoding: "utf8", timeout: 60_000 },
			);
			expect(res.status, res.stderr).toBe(0);
			expect(res.stdout).toMatch(/^poe2-guide-check (\S+) \(/);
			expect(res.stdout).toContain(` ${pkg.version} (Path of Building 2 `);
		});

		test("[local] zip ships the MCP server and a poe2gc-mcp.cmd launcher that prints nothing", () => {
			expect(existsSync(join(zipExtracted, "dist", "server.js"))).toBe(true);
			const cmdPath = join(zipExtracted, "poe2gc-mcp.cmd");
			expect(existsSync(cmdPath)).toBe(true);
			const cmd = readFileSync(cmdPath, "utf8");
			expect(cmd).toMatch(/POE2GC_RUNTIME=%~dp0runtime/);
			expect(cmd).toContain("dist\\server.js");
			expect(cmd).not.toMatch(/\becho\s+(?!off)/i);
		});

		test("[local] [R-26] launchers guard against running outside the extracted zip", () => {
			const cli = readFileSync(join(zipExtracted, "poe2gc.cmd"), "utf8");
			expect(cli).toContain('if not exist "%~dp0node\\node.exe"');
			expect(cli).toContain("Extract the zip first");
			expect(cli).toMatch(/pause\r\n\s*exit \/b 1/);
			const mcp = readFileSync(join(zipExtracted, "poe2gc-mcp.cmd"), "utf8");
			expect(mcp).toContain('if not exist "%~dp0node\\node.exe"');
			expect(mcp).toContain(">&2");
			expect(mcp).toContain("exit /b 1");
			expect(mcp).not.toMatch(/\bpause\b/i);
		});

		test("[local] assets/art (report art and its manifest) ships in both .mcpb and .zip", () => {
			for (const dir of [zipExtracted, mcpbExtracted]) {
				const manifest = join(dir, "assets", "art", "manifest.json");
				expect(existsSync(manifest), manifest).toBe(true);
				const m = JSON.parse(readFileSync(manifest, "utf8")) as {
					frames: Record<string, string>;
				};
				for (const f of Object.values(m.frames))
					expect(existsSync(join(dir, "assets", "art", f)), f).toBe(true);
			}
		});

		test.skipIf(!existsSync(F4_GUIDE) || !existsSync(F4_USER))(
			"[local] report.html from the extracted zip embeds the shipped art and references nothing over the network",
			() => {
				const out = join(workRoot, "f4-zip-art");
				const cleanEnv = { ...process.env };
				delete cleanEnv.POE2GC_RUNTIME;
				const res = spawnSync(
					process.env.ComSpec ?? "cmd.exe",
					[
						"/d",
						"/c",
						join(zipExtracted, "poe2gc.cmd"),
						F4_GUIDE,
						F4_USER,
						"--out",
						out,
					],
					{ encoding: "utf8", env: cleanEnv, timeout: 300_000 },
				);
				expect(res.status, res.stderr).toBe(0);
				const html = readFileSync(join(out, "report.html"), "utf8");
				expect(html).toMatch(/url\(data:image\/webp;base64,/);
				expect(html).not.toMatch(/https?:\/\//i);
			},
			300_000,
		);

		test.skipIf(!existsSync(F4_GUIDE) || !existsSync(F4_USER))(
			"[local] extracted zip poe2gc.cmd on F4 exits 0 and matches dev CLI report.json",
			() => {
				const outZip = join(workRoot, "f4-zip");
				const outDev = join(workRoot, "f4-dev");
				const launcher = join(zipExtracted, "poe2gc.cmd");
				expect(existsSync(launcher)).toBe(true);

				const cleanEnv = { ...process.env };
				delete cleanEnv.POE2GC_RUNTIME;

				const zipRes = spawnSync(
					process.env.ComSpec ?? "cmd.exe",
					["/d", "/c", launcher, F4_GUIDE, F4_USER, "--out", outZip],
					{
						encoding: "utf8",
						env: cleanEnv,
						timeout: 300_000,
					},
				);
				expect(zipRes.status, zipRes.stderr).toBe(0);
				expect(zipRes.stderr).toBe("");

				const devRes = spawnSync(
					process.execPath,
					[CLI_ENTRY, F4_GUIDE, F4_USER, "--out", outDev],
					{
						encoding: "utf8",
						env: { ...process.env, POE2GC_RUNTIME: devRuntime },
						timeout: 300_000,
					},
				);
				expect(devRes.status, devRes.stderr).toBe(0);

				const zipReport = JSON.parse(
					readFileSync(join(outZip, "report.json"), "utf8"),
				) as unknown;
				const devReport = JSON.parse(
					readFileSync(join(outDev, "report.json"), "utf8"),
				) as unknown;
				expect(zipReport).toEqual(devReport);
			},
			300_000,
		);

		test("[local] extracted .mcpb server initializes with package.json version and lists compare_builds", async () => {
			const manifestPath = join(mcpbExtracted, "manifest.json");
			expect(existsSync(manifestPath)).toBe(true);
			const manifest = JSON.parse(
				readFileSync(manifestPath, "utf8"),
			) as ManifestJson;

			expect(manifest.name).toBe(pkg.name);
			expect(manifest.version).toBe(pkg.version);
			expect(manifest.server.type).toBe("node");
			expect(manifest.compatibility?.platforms).toEqual(["win32"]);
			expect(manifest.compatibility?.runtimes?.node).toBe(">=20");

			const dirnameToken = "${" + "__dirname}";
			const substitute = (s: string) =>
				s.replaceAll(dirnameToken, mcpbExtracted);
			const args = manifest.server.mcp_config.args.map(substitute);
			const manifestEnv: Record<string, string> = {};
			for (const [k, v] of Object.entries(
				manifest.server.mcp_config.env ?? {},
			)) {
				manifestEnv[k] = substitute(v);
			}
			expect(manifestEnv.POE2GC_RUNTIME).toBe(`${mcpbExtracted}/runtime`);

			const client = new Client({
				name: "poe2gc-mcpb-test",
				version: "0.0.0",
			});
			const transport = new StdioClientTransport({
				command: process.execPath,
				args,
				env: {
					...getDefaultEnvironment(),
					...manifestEnv,
				},
				stderr: "pipe",
			});
			try {
				await client.connect(transport);
				expect(client.getServerVersion()).toEqual({
					name: "poe2-guide-check",
					version: pkg.version,
				});
				const { tools } = await client.listTools();
				expect(tools.some((t) => t.name === "compare_builds")).toBe(true);
			} finally {
				await client.close().catch(() => {});
			}
		}, 60_000);

		test.skipIf(!existsSync(F4_GUIDE) || !existsSync(F4_USER))(
			"[local] extracted zip bundles pinned node.exe and runs poe2gc.cmd on F4 with stripped PATH",
			() => {
				const extractedDir = join(workRoot, "zip-stripped-path");
				extractZip(zipArchive, extractedDir);

				const nodeBin = join(extractedDir, "node", "node.exe");
				expect(existsSync(nodeBin)).toBe(true);

				const nodePin = JSON.parse(readFileSync(NODE_WIN_PIN_PATH, "utf8")) as {
					version: string;
					sha256: string;
				};
				const actualSha256 = createHash("sha256")
					.update(readFileSync(nodeBin))
					.digest("hex");
				expect(actualSha256).toBe(nodePin.sha256.toLowerCase());

				const outZip = join(workRoot, "f4-zip-stripped");
				const outDev = join(workRoot, "f4-dev-stripped");
				const launcher = join(extractedDir, "poe2gc.cmd");
				expect(existsSync(launcher)).toBe(true);

				const systemRoot = process.env.SystemRoot ?? "C:\\Windows";
				const strippedEnv: NodeJS.ProcessEnv = {};
				for (const [k, v] of Object.entries(process.env)) {
					const upper = k.toUpperCase();
					if (upper === "PATH" || upper === "POE2GC_RUNTIME") continue;
					strippedEnv[k] = v;
				}
				strippedEnv.PATH = `${systemRoot}\\System32;${systemRoot}`;

				const zipRes = spawnSync(
					process.env.ComSpec ?? "cmd.exe",
					["/d", "/c", launcher, F4_GUIDE, F4_USER, "--out", outZip],
					{
						encoding: "utf8",
						env: strippedEnv,
						timeout: 300_000,
					},
				);
				expect(zipRes.status, zipRes.stderr).toBe(0);
				expect(zipRes.stderr).toBe("");

				const devRes = spawnSync(
					process.execPath,
					[CLI_ENTRY, F4_GUIDE, F4_USER, "--out", outDev],
					{
						encoding: "utf8",
						env: { ...process.env, POE2GC_RUNTIME: devRuntime },
						timeout: 300_000,
					},
				);
				expect(devRes.status, devRes.stderr).toBe(0);

				const zipReport = JSON.parse(
					readFileSync(join(outZip, "report.json"), "utf8"),
				) as unknown;
				const devReport = JSON.parse(
					readFileSync(join(outDev, "report.json"), "utf8"),
				) as unknown;
				expect(zipReport).toEqual(devReport);
			},
			300_000,
		);
	},
);
