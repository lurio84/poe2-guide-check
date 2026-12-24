#!/usr/bin/env node
// Stages a minimal, self-contained release runtime (bin/, pob2/, lua/, pob2/PIN) without .git, GUI-only
// assets or window textures, and fails if any other file of the staged folders is missing.
import { execFileSync } from "node:child_process";
import {
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { parseSupportedTreeVersions } from "../src/version.ts";

const root = resolve(import.meta.dirname, "..");
const srcRuntime = resolve(process.env.POE2GC_RUNTIME ?? join(root, "runtime"));
const outDir = resolve(process.argv[2] ?? join(root, "dist", "runtime"));

const BIN_FILES_WIN = [
	"luajit.exe",
	"lua51.dll",
	"lua-utf8.dll",
	"vcruntime140.dll",
	"luajit.commit",
];
const BIN_FILES_POSIX = ["luajit", "lua-utf8.so", "luajit.commit"];

const POB2_ROOT_FILES = ["manifest.xml", "LICENSE.md"];
const POB2_SRC_INCLUDED_DIRS = new Set([
	"Classes",
	"Data",
	"Modules",
	"TreeData",
]);
const POB2_RUNTIME_INCLUDED_DIRS = new Set(["lua"]);
const POB2_RUNTIME_FILES_WIN = ["zlib1.dll"];
// Pictures Path of Building draws in its own window (passive tree, gem icons): about 200 MiB. The
// engine opens some of them only to check they exist (PassiveTree.lua LoadImage) and reads none.
const WINDOW_TEXTURE_RE = /\.(dds\.zst|png|jpg)$/i;

function fail(msg) {
	console.error(`stage-runtime: FAIL: ${msg}`);
	process.exit(1);
}

function dirSizeBytes(dir) {
	let total = 0;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			total += dirSizeBytes(full);
		} else if (entry.isFile()) {
			total += statSync(full).size;
		}
	}
	return total;
}

function formatMiB(bytes) {
	return `${(bytes / 2 ** 20).toFixed(2)} MiB`;
}

/** Every file under `dir` as `/`-separated relative path -> size. */
function listFiles(dir, prefix = "", out = new Map()) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) listFiles(full, `${prefix}${entry.name}/`, out);
		else if (entry.isFile())
			out.set(`${prefix}${entry.name}`, statSync(full).size);
	}
	return out;
}

function isNested(parent, child) {
	const rel = relative(parent, child);
	return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

if (
	outDir === srcRuntime ||
	isNested(srcRuntime, outDir) ||
	isNested(outDir, srcRuntime)
) {
	fail(`outDir (${outDir}) must not overlap source runtime (${srcRuntime})`);
}

const srcBin = join(srcRuntime, "bin");
const srcPob2 = join(srcRuntime, "pob2");
const srcLua = join(root, "lua");

if (!existsSync(srcBin)) fail(`missing ${srcBin}`);
if (!existsSync(join(srcPob2, "src", "Launch.lua"))) {
	fail(`missing ${join(srcPob2, "src", "Launch.lua")}`);
}
if (!existsSync(join(srcLua, "bridge.lua"))) {
	fail(`missing ${join(srcLua, "bridge.lua")}`);
}

const pins = JSON.parse(readFileSync(join(root, "pins.json"), "utf8"));
const pinnedCommit = pins.pob2?.commit;
if (typeof pinnedCommit !== "string" || pinnedCommit.length === 0) {
	fail("pins.json missing pob2.commit");
}

if (existsSync(join(srcPob2, ".git"))) {
	const head = execFileSync("git", ["-C", srcPob2, "rev-parse", "HEAD"], {
		encoding: "utf8",
	}).trim();
	if (!head.startsWith(pinnedCommit)) {
		fail(`PoB2 at ${head}, pinned ${pinnedCommit}`);
	}
} else if (existsSync(join(srcPob2, "PIN"))) {
	const pin = readFileSync(join(srcPob2, "PIN"), "utf8").trim();
	if (!pin.startsWith(pinnedCommit)) {
		fail(`PoB2 PIN at ${pin}, pinned ${pinnedCommit}`);
	}
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// 1. Stage runtime/bin (minimal binaries/DLLs + luajit.commit).
const outBin = join(outDir, "bin");
mkdirSync(outBin, { recursive: true });
const binEntries = new Map(
	readdirSync(srcBin).map((name) => [name.toLowerCase(), name]),
);
const wantedBin =
	process.platform === "win32" ? BIN_FILES_WIN : BIN_FILES_POSIX;
for (const wanted of wantedBin) {
	const actual = binEntries.get(wanted.toLowerCase());
	if (!actual) fail(`missing required runtime/bin file: ${wanted}`);
	copyFileSync(join(srcBin, actual), join(outBin, actual));
}

// 2. Stage runtime/pob2 at directory granularity (never .git, never GUI-only assets).
const outPob2 = join(outDir, "pob2");
mkdirSync(outPob2, { recursive: true });

const excludedDirs = [];
for (const entry of readdirSync(srcPob2, { withFileTypes: true })) {
	if (!entry.isDirectory()) continue;
	if (entry.name !== "src" && entry.name !== "runtime") {
		excludedDirs.push({
			name: entry.name,
			bytes: dirSizeBytes(join(srcPob2, entry.name)),
		});
	}
}

for (const file of POB2_ROOT_FILES) {
	const srcFile = join(srcPob2, file);
	if (existsSync(srcFile)) {
		copyFileSync(srcFile, join(outPob2, file));
	}
}

// 2a. pob2/runtime: runtime/lua/ + zlib1.dll (exclude SimpleGraphic/ and GUI binaries/DLLs).
const srcPob2Runtime = join(srcPob2, "runtime");
const outPob2Runtime = join(outPob2, "runtime");
mkdirSync(outPob2Runtime, { recursive: true });
for (const entry of readdirSync(srcPob2Runtime, { withFileTypes: true })) {
	if (!entry.isDirectory()) continue;
	const full = join(srcPob2Runtime, entry.name);
	if (POB2_RUNTIME_INCLUDED_DIRS.has(entry.name)) {
		cpSync(full, join(outPob2Runtime, entry.name), { recursive: true });
	} else {
		excludedDirs.push({
			name: `runtime/${entry.name}`,
			bytes: dirSizeBytes(full),
		});
	}
}
if (process.platform === "win32") {
	const rtEntries = new Map(
		readdirSync(srcPob2Runtime).map((name) => [name.toLowerCase(), name]),
	);
	for (const wanted of POB2_RUNTIME_FILES_WIN) {
		const actual = rtEntries.get(wanted.toLowerCase());
		if (!actual) fail(`missing required pob2/runtime file: ${wanted}`);
		copyFileSync(join(srcPob2Runtime, actual), join(outPob2Runtime, actual));
	}
}

// 2b. pob2/src: root .lua files + included subdirs (Classes, Data, Modules, and last two TreeData versions).
const srcPob2Src = join(srcPob2, "src");
const outPob2Src = join(outPob2, "src");
mkdirSync(outPob2Src, { recursive: true });

const gameVersionsPath = join(srcPob2Src, "GameVersions.lua");
if (!existsSync(gameVersionsPath)) {
	fail(`missing ${gameVersionsPath}`);
}
const allTreeVersions = parseSupportedTreeVersions(
	readFileSync(gameVersionsPath, "utf8"),
);
if (allTreeVersions.length === 0) {
	fail(`could not parse treeVersionList from ${gameVersionsPath}`);
}
const stagedTreeVersions = allTreeVersions.slice(-2);
const allTreeVersionSet = new Set(allTreeVersions);
const stagedTreeVersionSet = new Set(stagedTreeVersions);

const copyWithoutTextures = (from, to) =>
	cpSync(from, to, {
		recursive: true,
		filter: (path) => !WINDOW_TEXTURE_RE.test(path),
	});

for (const entry of readdirSync(srcPob2Src, { withFileTypes: true })) {
	const full = join(srcPob2Src, entry.name);
	if (entry.isDirectory()) {
		if (entry.name === "TreeData") {
			const outTreeData = join(outPob2Src, "TreeData");
			mkdirSync(outTreeData, { recursive: true });
			for (const v of stagedTreeVersions) {
				if (!existsSync(join(full, v))) {
					fail(`missing TreeData/${v} in ${full}`);
				}
			}
			for (const tdEntry of readdirSync(full, { withFileTypes: true })) {
				const tdFull = join(full, tdEntry.name);
				if (tdEntry.isDirectory() && allTreeVersionSet.has(tdEntry.name)) {
					if (stagedTreeVersionSet.has(tdEntry.name)) {
						copyWithoutTextures(tdFull, join(outTreeData, tdEntry.name));
					} else {
						excludedDirs.push({
							name: `src/TreeData/${tdEntry.name}`,
							bytes: dirSizeBytes(tdFull),
						});
					}
				} else if (tdEntry.isDirectory()) {
					copyWithoutTextures(tdFull, join(outTreeData, tdEntry.name));
				} else if (tdEntry.isFile()) {
					copyFileSync(tdFull, join(outTreeData, tdEntry.name));
				}
			}
		} else if (POB2_SRC_INCLUDED_DIRS.has(entry.name)) {
			copyWithoutTextures(full, join(outPob2Src, entry.name));
		} else {
			excludedDirs.push({
				name: `src/${entry.name}`,
				bytes: dirSizeBytes(full),
			});
		}
	} else if (entry.isFile() && entry.name.endsWith(".lua")) {
		copyFileSync(full, join(outPob2Src, entry.name));
	}
}

// 2c. Fail if anything but a window texture or an older tree is missing from the staged src folders.
const inStagedFolder = (path) => {
	const [top, second, ...rest] = path.split("/");
	if (second === undefined) return top.endsWith(".lua");
	if (!POB2_SRC_INCLUDED_DIRS.has(top)) return false;
	const isTreeVersion =
		top === "TreeData" && rest.length > 0 && allTreeVersionSet.has(second);
	return !isTreeVersion || stagedTreeVersionSet.has(second);
};
const isWanted = (path) =>
	inStagedFolder(path) && !WINDOW_TEXTURE_RE.test(path);
const stagedFiles = listFiles(outPob2Src);
let textureBytes = 0;
for (const [path, bytes] of listFiles(srcPob2Src)) {
	if (!inStagedFolder(path)) continue;
	if (!isWanted(path)) textureBytes += bytes;
	else if (stagedFiles.get(path) !== bytes)
		fail(`pob2/src/${path} is missing or incomplete in the staged runtime`);
}
for (const path of stagedFiles.keys()) {
	if (!isWanted(path)) fail(`pob2/src/${path} must not be staged`);
}
for (const v of stagedTreeVersions) {
	if (!stagedFiles.has(`TreeData/${v}/tree.lua`)) {
		fail(`missing TreeData/${v}/tree.lua in ${srcPob2Src}`);
	}
}

// 2d. Pin file so smoke/tools work without .git.
writeFileSync(join(outPob2, "PIN"), `${pinnedCommit}\n`, "utf8");

// 3. Stage repo lua/ scripts.
cpSync(srcLua, join(outDir, "lua"), { recursive: true });

// 4. Report excluded directories and total staged size.
excludedDirs.sort((a, b) => b.bytes - a.bytes);
console.log(`Staged runtime -> ${outDir}`);
console.log(`Staged TreeData versions: ${stagedTreeVersions.join(", ")}`);
console.log("Excluded pob2 directories:");
for (const dir of excludedDirs) {
	console.log(`  - ${dir.name}: ${formatMiB(dir.bytes)} (${dir.bytes} bytes)`);
}
console.log(
	`Window textures left out: ${formatMiB(textureBytes)} (${textureBytes} bytes)`,
);
const totalBytes = dirSizeBytes(outDir);
console.log(
	`Total staged size: ${formatMiB(totalBytes)} (${totalBytes} bytes)`,
);
