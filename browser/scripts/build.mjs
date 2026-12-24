import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const browserRoot = resolve(here, "..");
const luaDir = join(browserRoot, "vendor", "lua");
const utf8Dir = join(browserRoot, "vendor", "luautf8");
const outDir = join(browserRoot, "dist");
const outFile = join(outDir, "lua_engine.mjs");

function findEmcc() {
	if (process.env.EMCC) return process.env.EMCC;
	const emsdk =
		process.env.EMSDK || join(homedir(), "source", "tools", "emsdk");
	if (emsdk) {
		const candidate = join(
			emsdk,
			"upstream",
			"emscripten",
			process.platform === "win32" ? "emcc.exe" : "emcc",
		);
		if (existsSync(candidate)) return candidate;
	}
	return process.platform === "win32" ? "emcc.exe" : "emcc";
}

const luaSources = readdirSync(luaDir)
	.filter(
		(name) => name.endsWith(".c") && name !== "lua.c" && name !== "luac.c",
	)
	.sort()
	.map((name) => join(luaDir, name));

const sources = [
	...luaSources,
	join(utf8Dir, "lutf8lib.c"),
	join(browserRoot, "src", "wasm_host.c"),
];

mkdirSync(outDir, { recursive: true });

const emcc = findEmcc();
const args = [
	"-O3",
	"-flto",
	// an assert keeps the name of its source file: "browser/...", not a path of this machine
	`-ffile-prefix-map=${browserRoot}=browser`,
	"-sUSE_ZLIB=1",
	"-I",
	luaDir,
	"--no-entry",
	"-sMODULARIZE=1",
	"-sEXPORT_ES6=1",
	"-sENVIRONMENT=node,web,worker",
	"-sSTACK_SIZE=1MB",
	"-sALLOW_MEMORY_GROWTH=1",
	"-sMAXIMUM_MEMORY=4GB",
	"-sMALLOC=mimalloc",
	// a refused request of the C libraries is noticed too (wasm_host.c)
	"-Wl,--wrap=malloc,--wrap=calloc,--wrap=realloc",
	"-sFORCE_FILESYSTEM=1",
	"-sEXPORTED_FUNCTIONS=_wasm_engine_init,_wasm_engine_send_line,_wasm_engine_destroy,_malloc,_free",
	"-sEXPORTED_RUNTIME_METHODS=ccall,cwrap,FS,HEAP8,HEAPU8,UTF8ToString,stringToUTF8,lengthBytesUTF8",
	"-o",
	outFile,
	...sources,
];

console.error(
	`Building ${outFile} with ${emcc} (${sources.length} C files)...`,
);
execFileSync(emcc, args, { stdio: "inherit" });
console.error(`Built ${outFile}`);
