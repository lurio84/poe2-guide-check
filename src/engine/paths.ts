import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..");

declare const __POE2GC_VERSION__: string | undefined;

/** True in the release bundles (`dist/server.js`, `dist/cli.js`), which ship next to their `runtime/`. */
const isReleaseBundle = typeof __POE2GC_VERSION__ === "string";

/** Says where it is by itself, whatever the current folder or drive is; `C:x` and `\x` do not. */
const isFullPath = (path: string) =>
	process.platform === "win32"
		? /^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(path)
		: isAbsolute(path);

/** POE2GC_RUNTIME, unless it is empty or, in a release bundle, depends on the current folder. */
function chosenRuntime(): string | undefined {
	const value = process.env.POE2GC_RUNTIME;
	if (!value || (isReleaseBundle && !isFullPath(value))) return undefined;
	return resolve(value);
}

/**
 * Runtime dir: pinned PoB2 clone + luajit.exe. Worktrees point POE2GC_RUNTIME at the main checkout's.
 * Every path is absolute, and a release bundle only loads its own package's files, or those of the
 * full path POE2GC_RUNTIME gives (R-04b).
 */
export function runtimePaths() {
	const bundledRuntime = resolve(here, "..", "runtime");
	const own = (path: string) => isReleaseBundle || existsSync(path);
	const runtime =
		chosenRuntime() ??
		(own(bundledRuntime) ? bundledRuntime : join(repoRoot, "runtime"));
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
