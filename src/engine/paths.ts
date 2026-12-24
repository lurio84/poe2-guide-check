import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..");

declare const __POE2GC_VERSION__: string | undefined;

/** True in the release bundles (`dist/server.js`, `dist/cli.js`), which ship next to their `runtime/`. */
const isReleaseBundle = typeof __POE2GC_VERSION__ === "string";

/**
 * Runtime dir: pinned PoB2 clone + luajit.exe. Worktrees point POE2GC_RUNTIME at the main checkout's.
 * Every path is absolute, and a release bundle only loads its own package's files (R-04b).
 */
export function runtimePaths() {
	const bundledRuntime = resolve(here, "..", "runtime");
	const own = (path: string) => isReleaseBundle || existsSync(path);
	// An empty POE2GC_RUNTIME counts as unset.
	const runtime = process.env.POE2GC_RUNTIME
		? resolve(process.env.POE2GC_RUNTIME)
		: own(bundledRuntime)
			? bundledRuntime
			: join(repoRoot, "runtime");
	const exe = process.platform === "win32" ? "luajit.exe" : "luajit";
	const stagedBridge = join(runtime, "lua", "bridge.lua");
	const bridge = own(stagedBridge)
		? stagedBridge
		: join(repoRoot, "lua", "bridge.lua");
	return {
		runtime,
		pob2: join(runtime, "pob2"),
		bin: join(runtime, "bin"),
		luajit: join(runtime, "bin", exe),
		bridge,
		cwd: join(runtime, "pob2", "src"),
	};
}
