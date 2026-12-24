#!/usr/bin/env node
// Builds JS bundles, stages the runtime, validates manifest.json, and packages .mcpb and .zip release archives.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { windowsProgram } from "../src/util/system-exe.ts";
import { buildBundles } from "./build.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stageScript = join(root, "scripts", "stage-runtime.mjs");
const manifestTemplatePath = join(root, "packaging", "manifest.template.json");
const nodeWinPinPath = join(root, "packaging", "node-win.json");
const noticesPath = join(root, "THIRD_PARTY_NOTICES.md");
const licensePath = join(root, "LICENSE");
// game art for report.html (R-11-html art); the CLI finds it as <package root>/assets/art
const artDir = join(root, "assets", "art");
const gameArtNoticePath = join(root, "packaging", "game-art-notice.md");

const LUAJIT_COPYRIGHT = `===============================================================================
LuaJIT -- a Just-In-Time Compiler for Lua. https://luajit.org/

Copyright (C) 2005-2026 Mike Pall. All rights reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.  IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

[ MIT license: https://www.opensource.org/licenses/mit-license.php ]

===============================================================================
[ LuaJIT includes code from Lua 5.1/5.2, which has this license statement: ]

Copyright (C) 1994-2012 Lua.org, PUC-Rio.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.  IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

===============================================================================
[ LuaJIT includes code from dlmalloc, which has this license statement: ]

This is a version (aka dlmalloc) of malloc/free/realloc written by
Doug Lea and released to the public domain, as explained at
https://creativecommons.org/licenses/publicdomain

===============================================================================`;

function fail(msg) {
	console.error(`package-release: FAIL: ${msg}`);
	process.exit(1);
}

// What both archives must hold; stage-runtime.mjs checks the rest of runtime/ itself.
const REQUIRED_FILES = [
	"LICENSE",
	"THIRD_PARTY_NOTICES.md",
	"dist/package.json",
	"dist/server.js",
	"assets/art/manifest.json",
	"runtime/lua/bridge.lua",
	"runtime/pob2/PIN",
	"runtime/pob2/LICENSE.md",
	"runtime/pob2/runtime/lua/base64.lua",
];
const REQUIRED_ZIP_FILES = [
	"START HERE.txt",
	"poe2gc.cmd",
	"poe2gc-mcp.cmd",
	"dist/cli.js",
	"node/node.exe",
];

/** The file a player opens first; CRLF, so that every Notepad shows its lines. */
function startHereText(pkg) {
	return [
		`PoE2 Guide Check ${pkg.version}`,
		"",
		"1. If you opened this from inside the zip, close it, right-click the zip and choose Extract All.",
		"2. Double-click poe2gc.cmd in the extracted folder.",
		"3. A window asks for the guide's Path of Building code and your character's. The report opens in your browser.",
		"",
		"poe2gc-mcp.cmd is only for AI assistants: opened by hand it shows an empty window.",
		"",
		`Help: ${pkg.repository.url.replace(/\.git$/, "")}`,
		"",
	].join("\r\n");
}

function checkLayout(dir, files) {
	for (const file of files) {
		const path = join(dir, file);
		if (!existsSync(path) || statSync(path).size === 0)
			fail(`${file} is missing from the package`);
	}
}

function sha256File(filePath) {
	const hash = createHash("sha256");
	hash.update(readFileSync(filePath));
	return hash.digest("hex");
}

function formatMiB(bytes) {
	return `${(bytes / 2 ** 20).toFixed(2)} MiB`;
}

function readNodeWinPin() {
	if (!existsSync(nodeWinPinPath)) {
		fail(`missing ${nodeWinPinPath}`);
	}
	const pin = JSON.parse(readFileSync(nodeWinPinPath, "utf8"));
	if (
		typeof pin.version !== "string" ||
		!pin.version ||
		typeof pin.url !== "string" ||
		!pin.url ||
		typeof pin.sha256 !== "string" ||
		!/^[0-9a-f]{64}$/i.test(pin.sha256)
	) {
		fail(`invalid ${nodeWinPinPath}`);
	}
	return {
		...pin,
		sha256: pin.sha256.toLowerCase(),
	};
}

async function ensureBundledNode(nodePin) {
	const cachedPath = join(root, ".cache", "node", nodePin.version, "node.exe");
	if (existsSync(cachedPath)) {
		const actual = sha256File(cachedPath);
		if (actual !== nodePin.sha256) {
			fail(
				`cached ${cachedPath} sha256 mismatch: expected ${nodePin.sha256}, got ${actual}`,
			);
		}
		return cachedPath;
	}

	mkdirSync(dirname(cachedPath), { recursive: true });
	let res;
	try {
		res = await fetch(nodePin.url);
	} catch (err) {
		fail(
			`failed to download ${nodePin.url}: ${err instanceof Error ? err.message : String(err)}`,
		);
	}
	if (!res.ok) {
		fail(
			`failed to download ${nodePin.url}: HTTP ${res.status} ${res.statusText}`,
		);
	}
	const data = Buffer.from(await res.arrayBuffer());
	const actual = createHash("sha256").update(data).digest("hex");
	if (actual !== nodePin.sha256) {
		fail(
			`downloaded ${nodePin.url} sha256 mismatch: expected ${nodePin.sha256}, got ${actual}`,
		);
	}
	const tmpPath = `${cachedPath}.${process.pid}.tmp`;
	writeFileSync(tmpPath, data);
	renameSync(tmpPath, cachedPath);
	return cachedPath;
}

async function fetchNodeLicense(nodePin) {
	const licenseUrl =
		nodePin.licenseUrl ??
		`https://raw.githubusercontent.com/nodejs/node/${nodePin.version}/LICENSE`;
	let res;
	try {
		res = await fetch(licenseUrl);
	} catch (err) {
		fail(
			`failed to download Node.js LICENSE from ${licenseUrl}: ${err instanceof Error ? err.message : String(err)}`,
		);
	}
	if (!res.ok) {
		fail(
			`failed to download Node.js LICENSE from ${licenseUrl}: HTTP ${res.status} ${res.statusText}`,
		);
	}
	return (await res.text()).replace(/\r\n/g, "\n").trim();
}

function bundledNpmPackages(metafile) {
	const names = new Set();
	for (const inputPath of Object.keys(metafile.inputs ?? {})) {
		const normalized = inputPath.replaceAll("\\", "/");
		const match = normalized.match(
			/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)\//,
		);
		if (match?.[1]) names.add(match[1]);
	}
	return [...names].sort().map((name) => {
		const pkgDir = join(root, "node_modules", ...name.split("/"));
		const pkgJson = JSON.parse(
			readFileSync(join(pkgDir, "package.json"), "utf8"),
		);
		const licenseFile = readdirSync(pkgDir).find((f) =>
			/^LICENSE(\.|$)/i.test(f),
		);
		const licenseText = licenseFile
			? readFileSync(join(pkgDir, licenseFile), "utf8").trim()
			: "(No LICENSE file found in package.)";
		return {
			name,
			version: pkgJson.version ?? "unknown",
			license: pkgJson.license ?? "unknown",
			licenseText,
		};
	});
}

/** The notices' section on the game art, which both archives ship. */
function gameArtNotice() {
	return readFileSync(gameArtNoticePath, "utf8").replace(/\r\n/g, "\n");
}

async function generateNoticesText(metafile, srcRuntime, nodePin) {
	const pins = JSON.parse(readFileSync(join(root, "pins.json"), "utf8"));
	const pob2Commit = pins.pob2?.commit ?? "unknown";
	const pob2Repo =
		pins.pob2?.repo ??
		"https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git";
	const pob2WebBase = pob2Repo.replace(/\.git$/, "");
	const luajitCommit = pins.luajit?.commit ?? "unknown";
	const luajitRepo =
		pins.luajit?.repo ?? "https://github.com/LuaJIT/LuaJIT.git";

	const pob2LicensePath = join(srcRuntime, "pob2", "LICENSE.md");
	if (!existsSync(pob2LicensePath)) {
		fail(`missing ${pob2LicensePath}`);
	}
	const pob2LicenseText = readFileSync(pob2LicensePath, "utf8")
		.replace(/\r\n/g, "\n")
		.trim();

	const base64Path = join(srcRuntime, "pob2", "runtime", "lua", "base64.lua");
	if (!existsSync(base64Path)) {
		fail(`missing ${base64Path}`);
	}
	const base64Header = readFileSync(base64Path, "utf8")
		.split(/\r?\n/)
		.slice(0, 2)
		.join("\n");

	const nodeLicenseText = await fetchNodeLicense(nodePin);
	const nodeLicenseWebUrl = `https://github.com/nodejs/node/blob/${nodePin.version}/LICENSE`;

	const npmPkgs = bundledNpmPackages(metafile);
	const npmSections = npmPkgs
		.map(
			(p) => `### ${p.name}@${p.version} (${p.license})

\`\`\`text
${p.licenseText.replace(/\r\n/g, "\n")}
\`\`\``,
		)
		.join("\n\n");

	return `# Third-Party Notices

This distribution of \`poe2-guide-check\` bundles the following third-party software.
The standalone CLI \`.zip\` archive bundles Node.js ${nodePin.version} (\`node/node.exe\`); the \`.mcpb\` archive uses the host's Node.js >= 20 runtime.

---

## 1. Path of Building Community (Path of Exile 2)

- Repository: ${pob2Repo}
- Pinned commit: \`${pob2Commit}\`
- Upstream license file: \`runtime/pob2/LICENSE.md\`

\`\`\`text
${pob2LicenseText}
\`\`\`

---

## 2. base64.lua (LGPL-2.0)

- Bundled path (complete unmodified source included): \`runtime/pob2/runtime/lua/base64.lua\`
- Upstream source: ${pob2WebBase}/blob/${pob2Commit}/runtime/lua/base64.lua
- Header notice from \`base64.lua\`:

\`\`\`lua
${base64Header}
\`\`\`

The full text of the GNU Library General Public License (LGPL-2.0) covering \`base64.lua\` is included in Section 1 above (under \`base64.lua:\` in Path of Building Community's \`LICENSE.md\`).

---

## 3. LuaJIT (MIT)

- Repository: ${luajitRepo}
- Pinned commit: \`${luajitCommit}\`
- Upstream copyright file: https://github.com/LuaJIT/LuaJIT/blob/${luajitCommit}/COPYRIGHT

\`\`\`text
${LUAJIT_COPYRIGHT}
\`\`\`

---

## 4. Bundled npm Dependencies

Generated from the esbuild bundle metafile (\`dist/server.js\` and \`dist/cli.js\`):

${npmSections}

---

## 5. Node.js (${nodePin.version}, MIT and bundled third-party licenses)

- Bundled in CLI \`.zip\` archive: \`node/node.exe\`
- Official binary: ${nodePin.url}
- Upstream license file: ${nodeLicenseWebUrl} (fetched from ${nodePin.licenseUrl})

~~~text
${nodeLicenseText}
~~~

---

${gameArtNotice()}`;
}

function renderManifest(pkg) {
	const template = JSON.parse(readFileSync(manifestTemplatePath, "utf8"));
	return {
		...template,
		version: pkg.version,
		description: pkg.description,
		repository: pkg.repository ?? template.repository,
		homepage: pkg.homepage ?? template.homepage,
		support: pkg.bugs?.url ?? template.support,
		license: pkg.license ?? template.license,
		keywords: pkg.keywords ?? template.keywords,
	};
}

function resolveMcpbCli() {
	const pkgPath = join(
		root,
		"node_modules",
		"@anthropic-ai",
		"mcpb",
		"package.json",
	);
	if (!existsSync(pkgPath)) {
		fail(
			"missing @anthropic-ai/mcpb in node_modules; run `npm ci` before packaging",
		);
	}
	const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
	const rel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.mcpb;
	if (typeof rel !== "string" || !rel) {
		fail(`missing bin entry in ${pkgPath}`);
	}
	return join(dirname(pkgPath), rel);
}

function runMcpb(args) {
	const res = spawnSync(process.execPath, [resolveMcpbCli(), ...args], {
		encoding: "utf8",
		timeout: 300_000,
	});
	if (res.status !== 0) {
		fail(
			`mcpb ${args[0]} failed (exit ${res.status}):\n${res.stdout}\n${res.stderr}`,
		);
	}
	return res.stdout;
}

function compressZip(sourceDir, destZip) {
	if (existsSync(destZip)) rmSync(destZip, { force: true });
	if (process.platform === "win32") {
		const ps = [
			"$ErrorActionPreference = 'Stop'",
			`Compress-Archive -Path (Join-Path '${sourceDir.replaceAll("'", "''")}' '*') -DestinationPath '${destZip.replaceAll("'", "''")}' -Force`,
		].join("; ");
		const powershell = windowsProgram(
			"System32\\WindowsPowerShell\\v1.0\\powershell.exe",
		);
		if (!powershell) fail("powershell.exe not found in the Windows folder");
		execFileSync(
			powershell,
			["-NoProfile", "-NonInteractive", "-Command", ps],
			{ stdio: "inherit", timeout: 300_000 },
		);
		return;
	}
	execFileSync("zip", ["-rq", destZip, "."], {
		cwd: sourceDir,
		stdio: "inherit",
		timeout: 300_000,
	});
}

async function main() {
	const rawArgs = process.argv.slice(2);
	const updateNotices = rawArgs.includes("--update-notices");
	const positionalArgs = rawArgs.filter((a) => !a.startsWith("--"));
	const outDir = resolve(positionalArgs[0] ?? join(root, "release"));
	const srcRuntime = resolve(
		process.env.POE2GC_RUNTIME ?? join(root, "runtime"),
	);

	const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
	const nodePin = readNodeWinPin();
	const distDir = join(root, "dist");

	// 1. Bundle JS entries with esbuild.
	const { serverPath, cliPath, metafile } = await buildBundles(distDir);

	if (updateNotices) {
		const noticesText = await generateNoticesText(
			metafile,
			srcRuntime,
			nodePin,
		);
		writeFileSync(noticesPath, noticesText, "utf8");
		console.log(`Updated ${noticesPath}`);
		if (positionalArgs.length === 0) {
			return;
		}
	}

	// Verify THIRD_PARTY_NOTICES.md exists and lists every bundled npm package and Node.js version.
	if (!existsSync(noticesPath)) {
		fail(
			`missing ${noticesPath}; run with --update-notices to generate it first`,
		);
	}
	const existingNotices = readFileSync(noticesPath, "utf8");
	for (const dep of bundledNpmPackages(metafile)) {
		if (!existingNotices.includes(`${dep.name}@${dep.version}`)) {
			fail(
				`THIRD_PARTY_NOTICES.md is missing bundled dependency ${dep.name}@${dep.version}; re-run with --update-notices`,
			);
		}
	}
	if (!existingNotices.includes(`Node.js (${nodePin.version}`)) {
		fail(
			`THIRD_PARTY_NOTICES.md is missing Node.js ${nodePin.version} notice; re-run with --update-notices`,
		);
	}
	if (!existingNotices.replace(/\r\n/g, "\n").includes(gameArtNotice())) {
		fail(
			"THIRD_PARTY_NOTICES.md is missing the game art notice; re-run with --update-notices",
		);
	}

	if (!existsSync(join(artDir, "manifest.json"))) {
		fail(
			`missing ${artDir}/manifest.json; build it with scripts/art/build.mjs`,
		);
	}

	const bundledNodePath = await ensureBundledNode(nodePin);

	mkdirSync(outDir, { recursive: true });
	const workDir = mkdtempSync(join(tmpdir(), "poe2gc-pkg-"));

	try {
		// 2. Stage runtime once into workDir/runtime.
		const stagedRuntime = join(workDir, "runtime");
		execFileSync(process.execPath, [stageScript, stagedRuntime], {
			env: { ...process.env, POE2GC_RUNTIME: srcRuntime },
			stdio: "inherit",
			timeout: 180_000,
		});

		const baseName = `${pkg.name}-${pkg.version}-win32`;
		const mcpbOut = join(outDir, `${baseName}.mcpb`);
		const zipOut = join(outDir, `${baseName}.zip`);

		// 3. Lay out .mcpb folder, validate manifest.json, and pack with @anthropic-ai/mcpb.
		const mcpbDir = join(workDir, "mcpb");
		mkdirSync(join(mcpbDir, "dist"), { recursive: true });
		const manifest = renderManifest(pkg);
		const manifestOutPath = join(mcpbDir, "manifest.json");
		writeFileSync(
			manifestOutPath,
			`${JSON.stringify(manifest, null, "\t")}\n`,
			"utf8",
		);
		copyFileSync(serverPath, join(mcpbDir, "dist", "server.js"));
		copyFileSync(
			join(distDir, "package.json"),
			join(mcpbDir, "dist", "package.json"),
		);
		copyFileSync(noticesPath, join(mcpbDir, "THIRD_PARTY_NOTICES.md"));
		copyFileSync(licensePath, join(mcpbDir, "LICENSE"));
		cpSync(stagedRuntime, join(mcpbDir, "runtime"), { recursive: true });
		cpSync(artDir, join(mcpbDir, "assets", "art"), { recursive: true });

		checkLayout(mcpbDir, REQUIRED_FILES);
		runMcpb(["validate", manifestOutPath]);
		if (existsSync(mcpbOut)) rmSync(mcpbOut, { force: true });
		runMcpb(["pack", mcpbDir, mcpbOut]);

		// 4. Lay out CLI .zip folder and compress.
		const zipDir = join(workDir, "zip");
		mkdirSync(join(zipDir, "dist"), { recursive: true });
		mkdirSync(join(zipDir, "node"), { recursive: true });
		copyFileSync(bundledNodePath, join(zipDir, "node", "node.exe"));
		writeFileSync(
			join(zipDir, "poe2gc.cmd"),
			'@echo off\r\nif not exist "%~dp0node\\node.exe" (\r\n  echo Extract the zip first: right-click it, choose Extract All, then double-click poe2gc.cmd in the extracted folder.\r\n  pause\r\n  exit /b 1\r\n)\r\n"%~dp0node\\node.exe" "%~dp0dist\\cli.js" %*\r\n',
			"utf8",
		);
		// stdio MCP launcher for clients other than Claude Desktop; stdout is MCP protocol only, so no echo
		writeFileSync(
			join(zipDir, "poe2gc-mcp.cmd"),
			'@echo off\r\nif not exist "%~dp0node\\node.exe" (\r\n  >&2 echo.Extract the zip first: right-click it, choose Extract All, then run poe2gc-mcp.cmd from the extracted folder.\r\n  exit /b 1\r\n)\r\nset "POE2GC_RUNTIME=%~dp0runtime"\r\n"%~dp0node\\node.exe" "%~dp0dist\\server.js" %*\r\n',
			"utf8",
		);
		writeFileSync(join(zipDir, "START HERE.txt"), startHereText(pkg), "utf8");
		copyFileSync(cliPath, join(zipDir, "dist", "cli.js"));
		copyFileSync(serverPath, join(zipDir, "dist", "server.js"));
		copyFileSync(
			join(distDir, "package.json"),
			join(zipDir, "dist", "package.json"),
		);
		copyFileSync(noticesPath, join(zipDir, "THIRD_PARTY_NOTICES.md"));
		copyFileSync(licensePath, join(zipDir, "LICENSE"));
		cpSync(artDir, join(zipDir, "assets", "art"), { recursive: true });
		renameSync(stagedRuntime, join(zipDir, "runtime"));

		checkLayout(zipDir, [...REQUIRED_FILES, ...REQUIRED_ZIP_FILES]);
		compressZip(zipDir, zipOut);

		// 5. Report archive paths, sizes, and SHA-256.
		for (const archivePath of [mcpbOut, zipOut]) {
			const size = statSync(archivePath).size;
			const sha256 = sha256File(archivePath);
			console.log(
				`ARCHIVE ${archivePath} size=${size} (${formatMiB(size)}) sha256=${sha256}`,
			);
		}
	} finally {
		rmSync(workDir, { recursive: true, force: true });
	}
}

await main();
