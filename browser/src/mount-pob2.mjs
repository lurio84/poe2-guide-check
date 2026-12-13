import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = resolve(here, "..", "..");

function walkLuaFiles(dir, out) {
	if (!existsSync(dir)) return;
	const entries = readdirSync(dir, { withFileTypes: true });
	for (const entry of entries) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			walkLuaFiles(full, out);
		} else if (entry.isFile() && entry.name.endsWith(".lua")) {
			out.push(full);
		}
	}
}

export function collectFilesToMount(runtimeDir, repoRoot) {
	const pob2Root = join(runtimeDir, "pob2");
	const pob2Src = join(pob2Root, "src");
	if (!existsSync(pob2Src)) {
		throw new Error(`PoB2 src directory not found: ${pob2Src}`);
	}

	const pairs = [];
	const addMapped = (hostPath, vfsPath) => {
		pairs.push([hostPath, vfsPath]);
	};

	// Top-level .lua files in runtime/pob2/src
	for (const entry of readdirSync(pob2Src, { withFileTypes: true })) {
		if (entry.isFile() && entry.name.endsWith(".lua")) {
			addMapped(join(pob2Src, entry.name), `/pob2/src/${entry.name}`);
		}
	}

	// Classes, Modules, Data (all .lua)
	for (const sub of ["Classes", "Modules", "Data"]) {
		const files = [];
		walkLuaFiles(join(pob2Src, sub), files);
		for (const file of files) {
			const rel = relative(pob2Src, file).replace(/\\/g, "/");
			addMapped(file, `/pob2/src/${rel}`);
		}
	}

	// TreeData: top-level .lua plus every tree version from 0_4 up (PoB2 loads the newest
	// tree at startup, so a pin that adds a version must ship it; at 868135a that is 1_0).
	const treeDataDir = join(pob2Src, "TreeData");
	if (existsSync(treeDataDir)) {
		for (const entry of readdirSync(treeDataDir, { withFileTypes: true })) {
			if (entry.isFile() && entry.name.endsWith(".lua")) {
				addMapped(
					join(treeDataDir, entry.name),
					`/pob2/src/TreeData/${entry.name}`,
				);
			}
		}
		const versions = readdirSync(treeDataDir, { withFileTypes: true })
			.filter((e) => e.isDirectory() && /^\d+_\d+$/.test(e.name))
			.map((e) => e.name)
			.filter((name) => {
				const [major, minor] = name.split("_").map(Number);
				return major > 0 || minor >= 4;
			});
		for (const ver of versions) {
			const files = [];
			walkLuaFiles(join(treeDataDir, ver), files);
			for (const file of files) {
				const rel = relative(pob2Src, file).replace(/\\/g, "/");
				addMapped(file, `/pob2/src/${rel}`);
			}
		}
	}

	// runtime/pob2/runtime/lua (.lua)
	const pob2RuntimeLua = join(pob2Root, "runtime", "lua");
	const runtimeLuaFiles = [];
	walkLuaFiles(pob2RuntimeLua, runtimeLuaFiles);
	for (const file of runtimeLuaFiles) {
		const rel = relative(pob2RuntimeLua, file).replace(/\\/g, "/");
		addMapped(file, `/pob2/runtime/lua/${rel}`);
	}

	// Repo lua/ (bridge.lua, facts.lua, mutate.lua, config-signals.lua, vendor/*.lua)
	const repoLuaDir = join(repoRoot, "lua");
	const bridgeFiles = [];
	walkLuaFiles(repoLuaDir, bridgeFiles);
	for (const file of bridgeFiles) {
		const rel = relative(repoLuaDir, file).replace(/\\/g, "/");
		addMapped(file, `/app/lua/${rel}`);
	}

	// Lua 5.2 WASM prelude
	const preludePath = join(repoRoot, "browser", "lua", "prelude.lua");
	if (!existsSync(preludePath) || !statSync(preludePath).isFile()) {
		throw new Error(`WASM Lua prelude not found: ${preludePath}`);
	}
	addMapped(preludePath, "/app/prelude.lua");

	return pairs;
}

/**
 * Mounts PoB2 calc files, runtime/lua, repo lua/, and browser/lua/prelude.lua into Emscripten MEMFS.
 */
export function mountPob2Files(FS, opts = {}) {
	const repoRoot = opts.repoRoot ?? defaultRepoRoot;
	const runtimeDir =
		opts.runtimeDir ?? process.env.POE2GC_RUNTIME ?? join(repoRoot, "runtime");

	const files = collectFilesToMount(runtimeDir, repoRoot);
	const createdDirs = new Set(["/"]);
	const ensureDir = (dirPath) => {
		if (createdDirs.has(dirPath)) return;
		FS.mkdirTree(dirPath);
		createdDirs.add(dirPath);
	};

	ensureDir("/runtime");
	ensureDir("/pob2/src");

	let totalBytes = 0;
	for (const [hostPath, vfsPath] of files) {
		const idx = vfsPath.lastIndexOf("/");
		if (idx > 0) ensureDir(vfsPath.slice(0, idx));
		const buf = readFileSync(hostPath);
		totalBytes += buf.byteLength;
		FS.writeFile(vfsPath, buf);
	}

	return {
		fileCount: files.length,
		totalBytes,
		preludePath: "/app/prelude.lua",
		bridgePath: "/app/lua/bridge.lua",
		pobRoot: "/pob2",
		runtimeDir: "/runtime",
		cwd: "/pob2/src",
	};
}
