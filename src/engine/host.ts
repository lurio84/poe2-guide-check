import {
	type ChildProcessWithoutNullStreams,
	execFile,
	spawn,
} from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createInterface } from "node:readline";
import { type BuildInfo, ParseError, parseBuild } from "../parse.ts";
import { windowsProgram } from "../util/system-exe.ts";
import {
	assertSupportedRawXmlTreeVersions,
	assertSupportedTreeVersions,
	newestSupportedTreeVersion,
} from "../version.ts";
import { normalizeWeaponSetFormat } from "../weapon-set-format.ts";
import { runtimePaths } from "./paths.ts";
import { UndoTokens } from "./undo-tokens.ts";

type RpcResponse = {
	id: number;
	result?: unknown;
	error?: { code: number; message: string; data?: unknown };
};

function extractBuildId(params: unknown): { has: boolean; value: unknown } {
	if (params === null || typeof params !== "object" || !("buildId" in params)) {
		return { has: false, value: undefined };
	}
	const value = (params as { buildId?: unknown }).buildId;
	return { has: value !== undefined, value };
}

function cloneLoadParams(params: unknown): unknown {
	if (params === null || typeof params !== "object") return params;
	const { buildId: _ignored, ...rest } = params as Record<string, unknown>;
	const out: Record<string, unknown> =
		rest.sets !== null && typeof rest.sets === "object"
			? { ...rest, sets: { ...(rest.sets as Record<string, unknown>) } }
			: { ...rest };
	if (typeof out.xml === "string") {
		out.xml = normalizeWeaponSetFormat(out.xml);
	}
	return out;
}

function guardXmlTreeVersions(params: unknown): void {
	if (params === null || typeof params !== "object") return;
	const xml = (params as { xml?: unknown }).xml;
	if (typeof xml !== "string") return;
	let info: BuildInfo;
	try {
		info = parseBuild(xml);
	} catch (err) {
		if (err instanceof ParseError) {
			assertSupportedRawXmlTreeVersions(xml);
			return;
		}
		throw err;
	}
	assertSupportedTreeVersions(info);
}

/** Error codes raised by the host itself (not by the bridge). */
export const ENGINE_TIMEOUT = -32002;
export const ENGINE_MEMORY_LIMIT = -32003;

export type EngineHostOptions = {
	/** Per-call timeout; on expiry the engine is killed and restarted lazily. Default 120 s. */
	callTimeoutMs?: number;
	/** Kill the engine while a call runs if its working set exceeds this. Default 4 GiB. */
	maxMemoryBytes?: number;
	/** Memory poll period while a call is pending. Default 1000 ms. */
	memoryPollMs?: number;
	/** Working-set probe (bytes, null if unknown); replaceable for tests. */
	memoryProbe?: (pid: number) => Promise<number | null>;
	/** Upper bound for one memory probe; a slower probe counts as "unknown". Default 10 s. */
	memoryProbeTimeoutMs?: number;
};

/** Upper bound for the Windows `tasklist` memory probe. */
export const TASKLIST_TIMEOUT_MS = 10_000;

type ExecFn = typeof execFile;

let missingTasklistReported = false;

/** Full path of `tasklist.exe`; throws (after one stderr line per process) when Windows has none. */
function tasklistProgram(): string {
	const program = windowsProgram("System32\\tasklist.exe");
	if (program !== undefined) return program;
	if (process.platform === "win32" && !missingTasklistReported) {
		missingTasklistReported = true;
		console.error(
			"tasklist.exe not found in the Windows folder: the engine's memory limit is not checked.",
		);
	}
	throw new Error("tasklist.exe not found");
}

/**
 * Resolves to `promise`'s value, or to null if it rejects or has not settled within
 * `timeoutMs`. The timer is unref'd so a hung probe never keeps the process alive.
 */
function boundedProbe(
	promise: Promise<number | null>,
	timeoutMs: number,
): Promise<number | null> {
	return new Promise((resolve) => {
		const timer = setTimeout(() => resolve(null), timeoutMs);
		timer.unref();
		promise.then(
			(v) => {
				clearTimeout(timer);
				resolve(v);
			},
			() => {
				clearTimeout(timer);
				resolve(null);
			},
		);
	});
}

/**
 * Working set in bytes from Windows' own `tasklist` (full path, run in its own folder), or null if
 * it is missing, fails, times out or hangs. Node has no call for another process's memory.
 * Never rejects and never takes longer than `timeoutMs` (plus the timer slack), so a
 * stuck probe cannot hold up a call.
 */
export async function tasklistWorkingSet(
	pid: number,
	opts: { exec?: ExecFn; timeoutMs?: number } = {},
): Promise<number | null> {
	const exec = opts.exec ?? execFile;
	const timeoutMs = opts.timeoutMs ?? TASKLIST_TIMEOUT_MS;
	try {
		const out = await new Promise<string>((resolve) => {
			const timer = setTimeout(() => resolve(""), timeoutMs);
			timer.unref();
			try {
				const program = tasklistProgram();
				exec(
					program,
					["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"],
					{ cwd: dirname(program), windowsHide: true, timeout: timeoutMs },
					(_e, stdout) => {
						clearTimeout(timer);
						resolve(String(stdout ?? ""));
					},
				);
			} catch {
				clearTimeout(timer);
				resolve("");
			}
		});
		const cells = out.trim().split('","');
		const kb = Number((cells[4] ?? "").replace(/\D/g, ""));
		return kb > 0 ? kb * 1024 : null;
	} catch {
		return null;
	}
}

/** Working set of a process in bytes: /proc on Linux, tasklist on Windows. */
async function defaultMemoryProbe(pid: number): Promise<number | null> {
	try {
		if (process.platform === "win32") return await tasklistWorkingSet(pid);
		const status = await readFile(`/proc/${pid}/status`, "utf8");
		const m = /VmRSS:\s+(\d+) kB/.exec(status);
		return m ? Number(m[1]) * 1024 : null;
	} catch {
		return null;
	}
}

export class EngineError extends Error {
	/** JSON-RPC error code; -32001 for host-side failures (R-04b). */
	readonly code: number;
	/** Optional structured JSON-RPC error data (e.g. rollback failure details). */
	readonly data?: unknown;

	constructor(code: number, message: string, data?: unknown) {
		super(message);
		this.name = "EngineError";
		this.code = code;
		if (data !== undefined) this.data = data;
	}
}

/** JSON-RPC client over the Lua bridge's stdio with build ids and crash recovery (R-04b). */
/** Bounds for state that would otherwise grow for the life of a long MCP session. */
export const MAX_STDOUT_LINES = 500;
export const MAX_REMEMBERED_BUILDS = 64;

/** R-32e: absent `treeVersion`, `fromBuildFile` gets the newest supported (held-out) version. */
function withDefaultTreeVersion(params: unknown): unknown {
	if (typeof params !== "object" || params === null) return params;
	const p = params as Record<string, unknown>;
	if (p.treeVersion !== undefined) return params;
	const treeVersion = newestSupportedTreeVersion();
	return treeVersion === undefined ? params : { ...p, treeVersion };
}

export class EngineHost {
	private proc!: ChildProcessWithoutNullStreams;
	private alive = false;
	private isShutdown = false;
	private nextId = 0;
	private nextBuildId = 0;
	private loadedBuildId: number | null = null;
	private builds = new Map<number, unknown>();
	private readonly undoTokens = new UndoTokens();
	private pending = new Map<number, (r: RpcResponse) => void>();
	private queue: Promise<unknown> = Promise.resolve();
	/** Why the current engine process could not be started, if it could not. */
	startError: Error | undefined;
	stderrTail = "";
	readonly stdoutLines: string[] = [];
	/** Read when each call is sent, so it can be changed between calls. */
	callTimeoutMs: number;
	maxMemoryBytes: number;
	private readonly memoryPollMs: number;
	private readonly memoryProbe: (pid: number) => Promise<number | null>;
	private readonly memoryProbeTimeoutMs: number;

	constructor(opts: EngineHostOptions = {}) {
		this.callTimeoutMs = opts.callTimeoutMs ?? 120_000;
		this.maxMemoryBytes = opts.maxMemoryBytes ?? 4 * 1024 ** 3;
		this.memoryPollMs = opts.memoryPollMs ?? 1000;
		this.memoryProbe = opts.memoryProbe ?? defaultMemoryProbe;
		this.memoryProbeTimeoutMs =
			opts.memoryProbeTimeoutMs ?? TASKLIST_TIMEOUT_MS;
		this.spawnProcess();
	}

	/** Kills the engine now; the next call restarts it (same path as a crash). */
	private killEngine(): void {
		this.alive = false;
		this.loadedBuildId = null;
		this.proc.kill();
	}

	private spawnProcess(): void {
		const p = runtimePaths();
		const proc = spawn(p.luajit, [p.bridge, p.pob2, p.bin], { cwd: p.cwd });
		this.proc = proc;
		this.alive = true;
		this.loadedBuildId = null;
		this.stderrTail = "";
		this.startError = undefined;
		// A missing exe or a crash must fail pending calls, not hang them until a test timeout.
		const failAll = (why: string) => {
			if (this.proc !== proc) return;
			this.alive = false;
			this.loadedBuildId = null;
			for (const resolve of this.pending.values()) {
				resolve({
					id: -1,
					error: {
						code: -32001,
						message: `${why}\n${this.stderrTail.slice(-2000)}`,
					},
				});
			}
			this.pending.clear();
		};
		proc.on("error", (e) => {
			if (this.proc === proc && proc.pid === undefined) this.startError = e;
			failAll(`engine failed to start: ${e.message}`);
		});
		proc.on("exit", (code) => failAll(`engine exited with code ${code}`));
		proc.stdin.on("error", () => {});
		proc.stderr.on("data", (d: Buffer) => {
			if (this.proc !== proc) return;
			this.stderrTail = (this.stderrTail + d.toString()).slice(-4000);
		});
		createInterface({ input: proc.stdout }).on("line", (line) => {
			if (this.proc !== proc) return;
			this.stdoutLines.push(line);
			if (this.stdoutLines.length > MAX_STDOUT_LINES) {
				this.stdoutLines.splice(0, this.stdoutLines.length - MAX_STDOUT_LINES);
			}
			let msg: RpcResponse;
			try {
				msg = JSON.parse(line) as RpcResponse;
			} catch {
				return; // non-protocol line: kept in stdoutLines so tests can catch it
			}
			this.pending.get(msg.id)?.(msg);
			this.pending.delete(msg.id);
		});
	}

	/** Hard-kills the engine now and rejects pending calls with an EngineError; idempotent, no restart. */
	kill(): void {
		this.isShutdown = true;
		if (this.alive) this.killEngine();
		for (const resolve of this.pending.values()) {
			resolve({
				id: -1,
				error: { code: -32001, message: "engine killed" },
			});
		}
		this.pending.clear();
	}

	/** Current engine process id. */
	get pid(): number {
		return this.proc.pid ?? -1;
	}

	private sendRaw<T>(
		method: string,
		params?: unknown,
		allowDuringShutdown = false,
	): Promise<T> {
		if (this.isShutdown && !allowDuringShutdown) {
			return Promise.reject(
				new EngineError(-32001, "engine has been shut down"),
			);
		}
		if (!this.alive || this.proc.stdin.destroyed || !this.proc.stdin.writable) {
			return Promise.reject(
				new EngineError(
					-32001,
					`engine is not running\n${this.stderrTail.slice(-2000)}`,
				),
			);
		}
		const id = ++this.nextId;
		const proc = this.proc;
		return new Promise<T>((resolve, reject) => {
			let timer: NodeJS.Timeout | undefined;
			let poll: NodeJS.Timeout | undefined;
			const stop = () => {
				clearTimeout(timer);
				clearInterval(poll);
			};
			const abort = (code: number, why: string) => {
				if (!this.pending.delete(id)) return;
				stop();
				const tail = this.stderrTail.slice(-2000);
				if (this.proc === proc) this.killEngine();
				reject(
					new EngineError(
						code,
						`${why}
${tail}`,
					),
				);
			};
			if (!allowDuringShutdown && this.callTimeoutMs > 0) {
				const limit = this.callTimeoutMs;
				timer = setTimeout(
					() =>
						abort(
							ENGINE_TIMEOUT,
							`${method} timed out after ${limit} ms; engine killed`,
						),
					limit,
				);
			}
			if (!allowDuringShutdown && this.maxMemoryBytes > 0 && proc.pid) {
				let probing = false;
				poll = setInterval(() => {
					if (probing) return;
					probing = true;
					// Bounded like the tasklist probe: a probe that never settles must not
					// leave `probing` stuck and so disable the cap for the rest of the call.
					let probe: Promise<number | null>;
					try {
						probe = this.memoryProbe(proc.pid as number);
					} catch (err) {
						probe = Promise.reject(err);
					}
					boundedProbe(probe, this.memoryProbeTimeoutMs)
						.then((bytes) => {
							if (bytes !== null && bytes > this.maxMemoryBytes) {
								abort(
									ENGINE_MEMORY_LIMIT,
									`${method}: engine working set ${Math.round(bytes / 2 ** 20)} MiB exceeds limit ${Math.round(this.maxMemoryBytes / 2 ** 20)} MiB; engine killed`,
								);
							}
						})
						.catch(() => {
							// A failed probe means "memory unknown", never a failed call.
						})
						.finally(() => {
							probing = false;
						});
				}, this.memoryPollMs);
			}
			this.pending.set(id, (r) => {
				stop();
				if (r.error) {
					const data = r.error.data;
					if (
						data !== null &&
						typeof data === "object" &&
						(data as { rollbackFailed?: unknown }).rollbackFailed === true
					) {
						// Engine state may be partially mutated; force a fresh load on the next buildId call.
						this.loadedBuildId = null;
					}
					const msg =
						r.error.code === -32000
							? `${r.error.message}\n--- stderr tail ---\n${this.stderrTail.slice(-2000)}`
							: `${r.error.code}: ${r.error.message}`;
					reject(new EngineError(r.error.code, msg, data));
				} else {
					resolve(r.result as T);
				}
			});
			const failWrite = (err: unknown) => {
				if (!this.pending.delete(id)) return;
				stop();
				const msg = err instanceof Error ? err.message : String(err);
				reject(
					new EngineError(
						-32001,
						`engine write failed: ${msg}\n${this.stderrTail.slice(-2000)}`,
					),
				);
			};
			try {
				this.proc.stdin.write(
					`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
					(err) => {
						if (err) failWrite(err);
					},
				);
			} catch (err) {
				failWrite(err);
			}
		});
	}

	call<T>(method: string, params?: unknown): Promise<T> {
		const run = this.queue.then(() => this.callUnlocked<T>(method, params));
		this.queue = run.catch(() => {});
		return run;
	}

	private async loadBuild<T>(params?: unknown): Promise<T> {
		if (!this.alive) this.spawnProcess();
		const loadParams = cloneLoadParams(params);
		this.loadedBuildId = null;
		const res = await this.sendRaw<Record<string, unknown>>("load", loadParams);
		const buildId = ++this.nextBuildId;
		this.builds.set(buildId, loadParams);
		while (this.builds.size > MAX_REMEMBERED_BUILDS) {
			const oldest = this.builds.keys().next().value;
			if (oldest === undefined) break;
			this.builds.delete(oldest);
			this.undoTokens.forget(oldest);
		}
		if (this.alive) this.loadedBuildId = buildId;
		this.undoTokens.loaded(buildId);
		return { ...res, buildId } as T;
	}

	private async ensureBuildLoaded(buildId: unknown): Promise<void> {
		if (typeof buildId !== "number" || !this.builds.has(buildId)) {
			throw new EngineError(-32001, `unknown buildId ${String(buildId)}`);
		}
		if (!this.alive) this.spawnProcess();
		if (this.loadedBuildId !== buildId) {
			this.loadedBuildId = null;
			await this.sendRaw("load", this.builds.get(buildId));
			if (this.alive) this.loadedBuildId = buildId;
			this.undoTokens.loaded(buildId);
		}
	}

	private async callUnlocked<T>(method: string, params?: unknown): Promise<T> {
		if (this.isShutdown) {
			throw new EngineError(-32001, "engine has been shut down");
		}
		if (method === "fromBuildFile") params = withDefaultTreeVersion(params);
		guardXmlTreeVersions(params);
		if (method === "load") return this.loadBuild<T>(params);
		const { has, value: buildId } = extractBuildId(params);
		// R-06: this build is loaded again before its next call, so there is nothing left to undo.
		if (
			method === "restore" &&
			this.loadedBuildId === null &&
			this.undoTokens.take(params)
		)
			return { recalcMs: 0 } as T;
		if (has) {
			await this.ensureBuildLoaded(buildId);
		} else if (!this.alive) {
			this.spawnProcess();
		}
		const res = await this.sendRaw<T>(method, params);
		this.undoTokens.answered(method, params, res);
		return res;
	}

	async shutdown(): Promise<number | null> {
		this.isShutdown = true;
		if (!this.alive) return this.proc.exitCode;
		const exited = new Promise<number | null>((r) => {
			const { proc } = this;
			proc.once("exit", (code) => r(code));
			// A program that never started sends "error" and no "exit".
			if (proc.pid === undefined) proc.once("error", () => r(proc.exitCode));
		});
		await this.sendRaw("shutdown", undefined, true).catch(() => {});
		return exited;
	}
}
