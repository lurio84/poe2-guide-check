import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build as esbuild } from "esbuild";
import { collectFilesToMount } from "../src/mount-pob2.mjs";
import { gemSkills } from "./gem-skills.ts";
import { licensesText } from "./licenses.ts";

const here = dirname(fileURLToPath(import.meta.url));
const browserRoot = resolve(here, "..");
const repoRoot = resolve(browserRoot, "..");
const distDir = join(browserRoot, "dist");
const appDir = join(distDir, "app");
const runtimeDir = process.env.POE2GC_RUNTIME ?? join(repoRoot, "runtime");

function fmtSize(bytes) {
	if (bytes >= 1024 * 1024) {
		return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
	}
	return `${(bytes / 1024).toFixed(1)} KiB`;
}

function buildDataPack(files) {
	const chunks = [];
	const header = Buffer.alloc(8);
	header.write("P2PK", 0, "ascii");
	header.writeUInt32LE(files.length, 4);
	chunks.push(header);

	let rawContentBytes = 0;
	for (const [hostPath, vfsPath] of files) {
		const pathBuf = Buffer.from(vfsPath, "utf8");
		const contentBuf = readFileSync(hostPath);
		rawContentBytes += contentBuf.byteLength;

		const pathLenBuf = Buffer.alloc(2);
		pathLenBuf.writeUInt16LE(pathBuf.byteLength, 0);
		const contentLenBuf = Buffer.alloc(4);
		contentLenBuf.writeUInt32LE(contentBuf.byteLength, 0);

		chunks.push(pathLenBuf, pathBuf, contentLenBuf, contentBuf);
	}

	const rawPack = Buffer.concat(chunks);
	const gzPack = gzipSync(rawPack, { level: 9 });
	return { rawPack, gzPack, rawContentBytes };
}

// 1. Ensure WASM build exists
const wasmJsPath = join(distDir, "lua_engine.mjs");
const wasmBinPath = join(distDir, "lua_engine.wasm");
if (!existsSync(wasmJsPath) || !existsSync(wasmBinPath)) {
	execFileSync(process.execPath, [join(here, "build.mjs")], {
		stdio: "inherit",
	});
}

// 2. Clean and create browser/dist/app/
rmSync(appDir, { recursive: true, force: true });
mkdirSync(appDir, { recursive: true });

// 3. Build data pack from the exact S1 file list
const filesToMount = collectFilesToMount(runtimeDir, repoRoot);
const { rawPack, gzPack } = buildDataPack(filesToMount);
const packOutPath = join(appDir, "pob2-data.pack.gz");
writeFileSync(packOutPath, gzPack);

// 4. Copy lua_engine.wasm and static page files
const wasmOutPath = join(appDir, "lua_engine.wasm");
copyFileSync(wasmBinPath, wasmOutPath);
const wasmRaw = readFileSync(wasmOutPath);
const wasmGz = gzipSync(wasmRaw, { level: 9 });

for (const pageFile of ["index.html", "mock-worker.js", "sample-report.html"]) {
	copyFileSync(join(browserRoot, "page", pageFile), join(appDir, pageFile));
}

// 4b. Copy the game art (assets/art: manifest.json and every file it names, same relative paths)
// to app/art/; the worker fetches only the files one report needs. Not re-encoded.
const artSrc = join(repoRoot, "assets", "art");
const artOut = join(appDir, "art");
const artHash = createHash("sha256");
let artBytes = 0;
const artFiles = [];
if (existsSync(join(artSrc, "manifest.json"))) {
	const manifestRaw = readFileSync(join(artSrc, "manifest.json"));
	const manifest = JSON.parse(manifestRaw.toString("utf8"));
	const named = new Set();
	const add = (f) => {
		if (typeof f === "string" && f) named.add(f);
	};
	for (const f of Object.values(manifest.frames ?? {})) add(f);
	for (const g of Object.values(manifest.gems ?? {})) add(g[2]);
	for (const f of Object.values(manifest.uniques ?? {})) add(f);
	for (const b of Object.values(manifest.bases ?? {})) add(b[2]);
	for (const list of Object.values(manifest.passives ?? {}))
		for (const e of list) add(e[2]);
	mkdirSync(artOut, { recursive: true });
	writeFileSync(join(artOut, "manifest.json"), manifestRaw);
	artHash.update(manifestRaw);
	artBytes += manifestRaw.byteLength;
	for (const f of [...named].sort()) {
		const from = resolve(artSrc, f);
		if (!from.startsWith(artSrc) || !existsSync(from)) {
			console.warn(`  art: ${f} is in the manifest but missing; skipped`);
			continue;
		}
		const to = join(artOut, f);
		mkdirSync(dirname(to), { recursive: true });
		copyFileSync(from, to);
		const b = readFileSync(to);
		artHash.update(f).update(b);
		artBytes += b.byteLength;
		artFiles.push(f);
	}
} else {
	console.warn(
		"  art: assets/art/manifest.json not found; the report renders without art",
	);
}

/** What the worker checks a download against (download.ts `isAsset`). */
const factsOf = (bytes) =>
	JSON.stringify({
		size: bytes.byteLength,
		sha256: createHash("sha256").update(bytes).digest("hex"),
	});

// Compute content hash for Cache API invalidation (engine assets and art share one cache)
const assetHash = createHash("sha256")
	.update(wasmRaw)
	.update(gzPack)
	.update(artHash.digest())
	.digest("hex")
	.slice(0, 12);

const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
const pins = JSON.parse(readFileSync(join(repoRoot, "pins.json"), "utf8"));

// 5. Bundle browser/worker/engine-worker.ts -> browser/dist/app/engine-worker.js
const vfsShimPath = join(browserRoot, "worker", "shims", "vfs.ts");
const pathsShimPath = join(browserRoot, "worker", "shims", "paths.ts");
const hostShimPath = join(browserRoot, "worker", "shims", "host.ts");
const globalsShimPath = join(browserRoot, "worker", "shims", "globals.ts");

const nodeShimPlugin = {
	name: "browser-node-shims",
	setup(build) {
		build.onResolve({ filter: /^(node:)?(fs|path|url|module)$/ }, () => ({
			path: vfsShimPath,
		}));
		build.onResolve(
			{ filter: /^(node:)?(crypto|child_process|os|readline)$/ },
			(args) => ({
				path: args.path,
				namespace: "empty-node-shim",
			}),
		);
		build.onLoad({ filter: /.*/, namespace: "empty-node-shim" }, () => ({
			contents: "export default {};",
			loader: "js",
		}));
		build.onResolve({ filter: /engine\/paths\.ts$/ }, () => ({
			path: pathsShimPath,
		}));
		build.onResolve({ filter: /engine\/host\.ts$/ }, () => ({
			path: hostShimPath,
		}));
	},
};

const workerOutPath = join(appDir, "engine-worker.js");
const { metafile } = await esbuild({
	metafile: true,
	entryPoints: [join(browserRoot, "worker", "engine-worker.ts")],
	bundle: true,
	format: "iife",
	platform: "browser",
	target: ["chrome113", "firefox113"],
	minify: true,
	inject: [globalsShimPath],
	plugins: [nodeShimPlugin],
	define: {
		"import.meta.url": "self.location.href",
		__POE2GC_VERSION__: JSON.stringify(pkg.version),
		__POE2GC_POB2_COMMIT__: JSON.stringify(
			pins.pob2?.commit ?? "60e8e7c4b761f12421c6b883e17cf6fa7a94ab65",
		),
		__POE2GC_ASSET_HASH__: JSON.stringify(assetHash),
		__POE2GC_WASM__: factsOf(wasmRaw),
		__POE2GC_PACK__: factsOf(gzPack),
		__POE2GC_GEM_SKILLS__: JSON.stringify(gemSkills(join(runtimeDir, "pob2"))),
	},
	outfile: workerOutPath,
});

const workerRaw = readFileSync(workerOutPath);

// 5a. The licence texts of what the app ships, linked in the page's footer
writeFileSync(
	join(appDir, "licenses.txt"),
	licensesText({ repoRoot, runtimeDir, metafile }),
);

// 5b. Cache-busting: the page loads the worker as engine-worker.js?v=<hash of the built worker>.
// The worker embeds the asset hash and fetches wasm/pack/art with ?v=<asset hash>, so one changed
// byte anywhere gives new URLs for all of them and an old worker is never paired with a new engine.
const workerHash = createHash("sha256")
	.update(workerRaw)
	.digest("hex")
	.slice(0, 12);
const indexPath = join(appDir, "index.html");
const indexSrc = readFileSync(indexPath, "utf8");
const workerRef = '"engine-worker.js"';
if (indexSrc.split(workerRef).length !== 2) {
	throw new Error(`index.html must contain ${workerRef} exactly once`);
}
writeFileSync(
	indexPath,
	indexSrc.replace(workerRef, `"engine-worker.js?v=${workerHash}"`),
);
const workerGz = gzipSync(workerRaw, { level: 9 });
const indexRaw = readFileSync(join(appDir, "index.html"));
const indexGz = gzipSync(indexRaw, { level: 9 });

const totalRaw =
	rawPack.byteLength +
	wasmRaw.byteLength +
	workerRaw.byteLength +
	indexRaw.byteLength;
const totalWireGz =
	gzPack.byteLength +
	wasmGz.byteLength +
	workerGz.byteLength +
	indexGz.byteLength;

console.log(
	`Built browser/dist/app/ (asset hash ${assetHash}, ${filesToMount.length} PoB2 files):`,
);
console.log(
	`  pob2-data.pack : raw ${fmtSize(rawPack.byteLength)} | gzip ${fmtSize(gzPack.byteLength)} (${gzPack.byteLength} B)`,
);
console.log(
	`  lua_engine.wasm: raw ${fmtSize(wasmRaw.byteLength)} | gzip ${fmtSize(wasmGz.byteLength)} (${wasmRaw.byteLength} B)`,
);
console.log(
	`  engine-worker.js: raw ${fmtSize(workerRaw.byteLength)} | gzip ${fmtSize(workerGz.byteLength)} (${workerRaw.byteLength} B)`,
);
console.log(
	`  index.html     : raw ${fmtSize(indexRaw.byteLength)} | gzip ${fmtSize(indexGz.byteLength)} (${indexRaw.byteLength} B)`,
);
console.log(
	`  art/           : ${artFiles.length} files + manifest, ${fmtSize(artBytes)} (fetched per report, not part of the total)`,
);
console.log(
	`  total          : raw ${fmtSize(totalRaw)} | gzip ${fmtSize(totalWireGz)}`,
);
console.log(
	`  on-disk app/   : ${fmtSize(statSync(packOutPath).size + statSync(wasmOutPath).size + statSync(workerOutPath).size + statSync(join(appDir, "index.html")).size)}`,
);
