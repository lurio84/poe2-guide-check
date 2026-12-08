import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..");

/** Runtime dir: pinned PoB2 clone + luajit.exe. Worktrees point POE2GC_RUNTIME at the main checkout's. */
export function runtimePaths() {
	const bundledRuntime = resolve(here, "..", "runtime");
	const runtime =
		process.env.POE2GC_RUNTIME ??
		(existsSync(bundledRuntime) ? bundledRuntime : join(repoRoot, "runtime"));
	const exe = process.platform === "win32" ? "luajit.exe" : "luajit";
	const stagedBridge = join(runtime, "lua", "bridge.lua");
	const bridge = existsSync(stagedBridge)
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
