// Browser WebAssembly EngineHost for running PoB2's Lua bridge inside a Web Worker.
// Mirrors browser/src/wasm-host.mjs without Node-only imports, plus progress & peak HEAP8 tracking.
import { UndoTokens } from "../../src/engine/undo-tokens.ts";
import { ParseError, parseBuild } from "../../src/parse.ts";
import {
	assertSupportedRawXmlTreeVersions,
	assertSupportedTreeVersions,
} from "../../src/version.ts";
import { normalizeWeaponSetFormat } from "../../src/weapon-set-format.ts";
import { ENGINE_MEMORY_LIMIT, EngineError } from "./shims/host.ts";

export interface EmscriptenModule {
	FS: {
		mkdirTree(path: string): void;
		writeFile(path: string, data: Uint8Array): void;
	};
	HEAP8: Int8Array;
	HEAPU8: Uint8Array;
	ccall(
		ident: string,
		returnType: string,
		argTypes: string[],
		args: unknown[],
	): number;
	lengthBytesUTF8(str: string): number;
	stringToUTF8(str: string, outPtr: number, maxBytesToWrite: number): void;
	_malloc(size: number): number;
	_free(ptr: number): void;
	_wasm_engine_send_line(ptr: number, len: number): number;
	_wasm_engine_destroy(): void;
	onProtoStdout?: (chunk: string) => void;
	onMeasureTick?: () => void;
	/** Set by the C side when the browser gave no more memory, also after a collection. */
	outOfMemory?: boolean;
}

export type CreateLuaEngineFn = (opts: {
	wasmBinary: Uint8Array;
	instantiateWasm?: (
		imports: WebAssembly.Imports,
		done: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
	) => unknown;
	print?: (text: string) => void;
	printErr?: (text: string) => void;
}) => Promise<EmscriptenModule>;

export interface BrowserWasmHostOptions {
	createLuaEngine: CreateLuaEngineFn;
	wasmBinary: Uint8Array;
	vfsEntries: ReadonlyArray<[string, Uint8Array]>;
	isCancelled?: () => boolean;
	onBootProgress?: (done: number, total: number) => void;
	onLoadProgress?: (done: number, total: number) => void;
	onMeasureProgress?: (done: number, total: number) => void;
	/**
	 * Start of a long engine step inside the measure stage, for finer page progress:
	 * "candidates" (listing the differences), "power" (`units` = measure ticks ahead),
	 * "loop" (one opaque loopMeasure pass over `units` differences).
	 */
	onMeasureStep?: (step: MeasureStep, units: number) => void;
}

export type MeasureStep = "candidates" | "power" | "loop";

function extractBuildId(params: unknown): { has: boolean; value: unknown } {
	if (params === null || typeof params !== "object" || !("buildId" in params)) {
		return { has: false, value: undefined };
	}
	const value = (params as { buildId?: unknown }).buildId;
	return { has: value !== undefined, value };
}

function cloneLoadParams(params: unknown): Record<string, unknown> {
	if (params === null || typeof params !== "object") return {};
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
	let info: ReturnType<typeof parseBuild>;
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

const DPS_KEYS = new Set(["FullDPS", "CombinedDPS", "TotalDPS"]);

export class BrowserWasmEngineHost {
	private readonly createLuaEngine: CreateLuaEngineFn;
	private readonly wasmBinary: Uint8Array;
	private readonly vfsEntries: ReadonlyArray<[string, Uint8Array]>;
	private readonly isCancelled: () => boolean;
	private readonly onBootProgress?: (done: number, total: number) => void;
	private readonly onLoadProgress?: (done: number, total: number) => void;
	private readonly onMeasureProgress?: (done: number, total: number) => void;
	private readonly onMeasureStep?: (step: MeasureStep, units: number) => void;

	private mod: EmscriptenModule | null = null;
	private alive = false;
	/** What ended the engine. Every later call gets it too: a caller that cleans up after the failure would
	 * otherwise start another engine and hide it behind an error of its own ("unknown token"). */
	private fatal: EngineError | null = null;
	private isShutdown = false;
	private nextId = 0;
	private nextBuildId = 0;
	private loadedBuildId: number | null = null;
	private builds = new Map<number, Record<string, unknown>>();
	private undoTokens = new UndoTokens();
	private queue: Promise<unknown> = Promise.resolve();
	private stderrTail = "";
	private stdoutCarry = "";
	private pendingResponses = new Map<
		number,
		{
			id: number;
			result?: unknown;
			error?: { code: number; message: string; data?: unknown };
		}
	>();

	peakMemoryBytes = 0;
	private loadCount = 0;
	private measureActive = false;
	private measureDone = 0;
	private measureTotal = 0;
	/** What compareCandidates found to measure, until the first comparePower starts on it. */
	private toMeasure: { changes: number; hasDps: boolean } | null = null;

	constructor(opts: BrowserWasmHostOptions) {
		this.createLuaEngine = opts.createLuaEngine;
		this.wasmBinary = opts.wasmBinary;
		this.vfsEntries = opts.vfsEntries;
		this.isCancelled = opts.isCancelled ?? (() => false);
		this.onBootProgress = opts.onBootProgress;
		this.onLoadProgress = opts.onLoadProgress;
		this.onMeasureProgress = opts.onMeasureProgress;
		this.onMeasureStep = opts.onMeasureStep;
	}

	get pid(): number {
		return -1;
	}

	recordMemory(): void {
		if (this.mod) {
			const bytes = this.mod.HEAP8.buffer.byteLength;
			if (bytes > this.peakMemoryBytes) {
				this.peakMemoryBytes = bytes;
			}
		}
	}

	get isAlive(): boolean {
		return this.alive && this.mod !== null && !this.isShutdown;
	}

	/** Current WebAssembly linear memory size (it never shrinks). */
	get memoryBytes(): number {
		return this.mod ? this.mod.HEAP8.buffer.byteLength : 0;
	}

	/**
	 * Reset the per-run host bookkeeping so a booted engine can serve another
	 * report. The Lua side needs no reset: every comparison starts with `load`,
	 * which replaces the loaded build.
	 */
	beginRun(): void {
		this.loadCount = 0;
		this.measureActive = false;
		this.measureDone = 0;
		this.measureTotal = 0;
		this.toMeasure = null;
		this.builds.clear();
		this.undoTokens = new UndoTokens();
		this.loadedBuildId = null;
		this.pendingResponses.clear();
	}

	async boot(): Promise<void> {
		if (this.alive && this.mod) return;
		this.onBootProgress?.(0, 3);

		this.stderrTail = "";
		this.stdoutCarry = "";
		this.pendingResponses.clear();

		// If compiling the wasm fails, the glue never hears about it (done is never called), so its
		// promise would stay pending forever: race it against the compile error.
		let failCompile: (e: unknown) => void = () => {};
		const compileFailed = new Promise<never>((_, reject) => {
			failCompile = reject;
		});
		const created = this.createLuaEngine({
			wasmBinary: this.wasmBinary,
			// The glue fetches lua_engine.wasm itself even when wasmBinary is set (it only uses
			// wasmBinary as a fallback after that fetch). Compile the bytes the worker already
			// downloaded (versioned URL) so the glue never makes a second, unversioned request.
			instantiateWasm: (imports, done) => {
				WebAssembly.instantiate(
					this.wasmBinary as Uint8Array<ArrayBuffer>,
					imports,
				).then((r) => done(r.instance, r.module), failCompile);
				return {};
			},
			print: (text: string) => {
				this.stderrTail = `${this.stderrTail}${text}\n`.slice(-4000);
			},
			printErr: (text: string) => {
				this.stderrTail = `${this.stderrTail}${text}\n`.slice(-4000);
			},
		});
		created.catch(() => {}); // a late rejection after the race is settled is not unhandled
		const mod = await Promise.race([created, compileFailed]);

		mod.onProtoStdout = (chunk: string) => {
			this.stdoutCarry += chunk;
			let nl = this.stdoutCarry.indexOf("\n");
			while (nl !== -1) {
				const line = this.stdoutCarry.slice(0, nl).replace(/\r$/, "");
				this.stdoutCarry = this.stdoutCarry.slice(nl + 1);
				try {
					const msg = JSON.parse(line) as {
						id?: number;
						result?: unknown;
						error?: { code: number; message: string; data?: unknown };
					};
					if (msg && typeof msg === "object" && typeof msg.id === "number") {
						this.pendingResponses.set(msg.id, {
							id: msg.id,
							result: msg.result,
							error: msg.error,
						});
					}
				} catch {
					// Ignore non-JSON lines on stdout
				}
				nl = this.stdoutCarry.indexOf("\n");
			}
		};

		mod.onMeasureTick = () => {
			this.recordMemory();
			if (!this.measureActive) return;
			this.measureDone += 1;
			if (this.measureDone > this.measureTotal) {
				this.measureTotal = this.measureDone;
			}
			this.onMeasureProgress?.(this.measureDone, this.measureTotal);
		};

		this.mod = mod;
		this.recordMemory();
		this.onBootProgress?.(1, 3);

		try {
			this.mount(mod);
			this.recordMemory();
			this.onBootProgress?.(2, 3);
			this.startLua(mod);
		} catch (err) {
			// Without memory, Emscripten's file system and its C side throw plain objects, not Errors
			throw err instanceof Error
				? err
				: new EngineError(
						ENGINE_MEMORY_LIMIT,
						`not enough memory to start Path of Building (${JSON.stringify(err)})`,
					);
		}
		this.alive = true;
		this.loadedBuildId = null;
		this.onBootProgress?.(3, 3);
	}

	private startLua(mod: EmscriptenModule): void {
		const rc = mod.ccall(
			"wasm_engine_init",
			"number",
			["string", "string", "string", "string", "string"],
			[
				"/app/prelude.lua",
				"/app/lua/bridge.lua",
				"/pob2",
				"/runtime",
				"/pob2/src",
			],
		);
		this.recordMemory();

		if (mod.outOfMemory)
			throw this.die(
				ENGINE_MEMORY_LIMIT,
				"not enough memory to start Path of Building",
			);
		if (rc !== 0) {
			this.alive = false;
			throw new EngineError(
				-32001,
				`WASM engine failed to initialize (rc=${rc})\n${this.stderrTail.slice(-2000)}`,
			);
		}
	}

	/** Writes the data pack's files into Emscripten's in-memory file system. */
	private mount(mod: EmscriptenModule): void {
		const createdDirs = new Set<string>(["/"]);
		const ensureDir = (dirPath: string) => {
			if (createdDirs.has(dirPath)) return;
			mod.FS.mkdirTree(dirPath);
			createdDirs.add(dirPath);
		};
		ensureDir("/runtime");
		ensureDir("/pob2/src");
		for (const [vfsPath, bytes] of this.vfsEntries) {
			const idx = vfsPath.lastIndexOf("/");
			if (idx > 0) ensureDir(vfsPath.slice(0, idx));
			mod.FS.writeFile(vfsPath, bytes);
		}
	}

	async ready(): Promise<void> {
		await this.boot();
	}

	kill(): void {
		this.isShutdown = true;
		this.alive = false;
		this.loadedBuildId = null;
		if (this.mod) {
			try {
				this.mod._wasm_engine_destroy();
			} catch {
				// ignore
			}
			this.mod = null;
		}
	}

	private die(code: number, what: string): EngineError {
		this.alive = false;
		this.loadedBuildId = null;
		this.fatal = new EngineError(
			code,
			`${what}\n${this.stderrTail.slice(-2000)}`,
		);
		return this.fatal;
	}

	private sendRaw(
		method: string,
		params: unknown,
		allowDuringShutdown = false,
	): Promise<unknown> {
		if (this.isCancelled() && !allowDuringShutdown) {
			return Promise.reject(new EngineError(-32001, "cancelled"));
		}
		if (this.isShutdown && !allowDuringShutdown) {
			return Promise.reject(
				new EngineError(-32001, "engine has been shut down"),
			);
		}
		if (!this.alive || !this.mod) {
			return Promise.reject(
				new EngineError(
					-32001,
					`engine is not running\n${this.stderrTail.slice(-2000)}`,
				),
			);
		}

		const id = ++this.nextId;
		const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params });
		const mod = this.mod;
		const byteLen = mod.lengthBytesUTF8(payload);
		const ptr = mod._malloc(byteLen + 1);
		if (!ptr) {
			return Promise.reject(
				this.die(ENGINE_MEMORY_LIMIT, `not enough memory to send ${method}`),
			);
		}

		let rc: number;
		const wasMeasure = method === "comparePower";
		if (wasMeasure) this.measureActive = true;
		try {
			mod.stringToUTF8(payload, ptr, byteLen + 1);
			rc = mod._wasm_engine_send_line(ptr, byteLen);
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			const isOom =
				mod.outOfMemory || /memory|oom|out of bounds|allocation/i.test(msg);
			return Promise.reject(
				this.die(
					isOom ? ENGINE_MEMORY_LIMIT : -32001,
					`WASM trap during ${method}: ${msg}`,
				),
			);
		} finally {
			if (wasMeasure) this.measureActive = false;
			mod._free(ptr);
			this.recordMemory();
		}

		const response = this.pendingResponses.get(id);
		this.pendingResponses.delete(id);

		// Path of Building catches errors, also running out of memory: whatever it answered after that
		// may lack a part, so it is not used
		if (mod.outOfMemory)
			return Promise.reject(
				this.die(ENGINE_MEMORY_LIMIT, `not enough memory during ${method}`),
			);

		if (rc === 1) {
			this.alive = false;
			this.loadedBuildId = null;
		} else if (rc < 0) {
			return Promise.reject(
				this.die(-32001, `WASM engine crashed during ${method} (rc=${rc})`),
			);
		}

		if (!response) {
			return Promise.reject(
				new EngineError(
					-32001,
					`WASM engine produced no response for ${method} (id=${id})\n${this.stderrTail.slice(-2000)}`,
				),
			);
		}

		if (response.error) {
			const data = response.error.data;
			if (
				data !== null &&
				typeof data === "object" &&
				(data as { rollbackFailed?: unknown }).rollbackFailed === true
			) {
				this.loadedBuildId = null;
			}
			const msg =
				response.error.code === -32000
					? `${response.error.message}\n--- stderr tail ---\n${this.stderrTail.slice(-2000)}`
					: `${response.error.code}: ${response.error.message}`;
			return Promise.reject(new EngineError(response.error.code, msg, data));
		}

		return Promise.resolve(response.result);
	}

	call<T = unknown>(method: string, params?: unknown): Promise<T> {
		const run = this.queue.then(() => this.callUnlocked(method, params));
		this.queue = run.catch(() => {});
		return run as Promise<T>;
	}

	private async loadBuild(params: unknown): Promise<Record<string, unknown>> {
		if (!this.alive) await this.boot();
		const loadParams = cloneLoadParams(params);
		this.loadedBuildId = null;
		this.loadCount += 1;
		this.onLoadProgress?.(Math.min(this.loadCount, 3), 3);
		const res = (await this.sendRaw("load", loadParams)) as Record<
			string,
			unknown
		>;
		const buildId = ++this.nextBuildId;
		this.builds.set(buildId, loadParams);
		if (this.alive) this.loadedBuildId = buildId;
		this.undoTokens.loaded(buildId);
		return { ...res, buildId };
	}

	private async ensureBuildLoaded(buildId: unknown): Promise<void> {
		if (typeof buildId !== "number" || !this.builds.has(buildId)) {
			throw new EngineError(-32001, `unknown buildId ${String(buildId)}`);
		}
		if (!this.alive) await this.boot();
		if (this.loadedBuildId !== buildId) {
			this.loadedBuildId = null;
			await this.sendRaw("load", this.builds.get(buildId));
			if (this.alive) this.loadedBuildId = buildId;
			this.undoTokens.loaded(buildId);
		}
	}

	private async callUnlocked(
		method: string,
		params: unknown,
	): Promise<unknown> {
		if (this.isCancelled()) {
			throw new EngineError(-32001, "cancelled");
		}
		if (this.isShutdown) {
			throw new EngineError(-32001, "engine has been shut down");
		}
		if (this.fatal) throw this.fatal;
		guardXmlTreeVersions(params);
		if (method === "load") return this.loadBuild(params);
		const { has, value: buildId } = extractBuildId(params);
		// R-06: this build is loaded again before its next call, so there is nothing left to undo.
		if (
			method === "restore" &&
			this.loadedBuildId === null &&
			this.undoTokens.take(params)
		)
			return { recalcMs: 0 };
		if (has) {
			await this.ensureBuildLoaded(buildId);
		} else if (!this.alive) {
			await this.boot();
		}

		if (method === "loopMeasure") {
			const units = (params as { units?: unknown[] } | null)?.units;
			const count = Array.isArray(units) ? units.length : 0;
			if (count > 0) {
				this.measureTotal += count;
				this.onMeasureProgress?.(this.measureDone, this.measureTotal);
				this.onMeasureStep?.("loop", count);
			}
			const res = await this.sendRaw(method, params).catch((err) => {
				// R-08-recover: the units left are counted again by the call that goes on.
				this.measureTotal -= count;
				throw err;
			});
			if (count > 0) {
				this.measureDone = Math.min(
					this.measureTotal,
					this.measureDone + count,
				);
				this.onMeasureProgress?.(this.measureDone, this.measureTotal);
			}
			return res;
		}

		if (method === "comparePower" && this.toMeasure) {
			const { changes, hasDps } = this.toMeasure;
			this.toMeasure = null;
			// `also`: DPS and EHP from the same calculations.
			const passes = hasDps && !(params as { also?: string }).also ? 2 : 1;
			this.measureDone = 0;
			this.measureTotal = Math.max(1, changes * passes);
			this.onMeasureProgress?.(0, this.measureTotal);
			this.onMeasureStep?.("power", this.measureTotal);
		}

		if (method === "compareCandidates") this.onMeasureStep?.("candidates", 0);
		const res = await this.sendRaw(method, params);
		this.undoTokens.answered(method, params, res);

		if (method === "compareCandidates" && res && typeof res === "object") {
			const cands = (res as { candidates?: Array<{ evaluated?: boolean }> })
				.candidates;
			const sidebar = (res as { sidebar?: string[] }).sidebar;
			const evalCount = Array.isArray(cands)
				? cands.filter((c) => c.evaluated).length
				: 0;
			const averageMode =
				(res as { averageMode?: boolean }).averageMode === true;
			const hasDps =
				averageMode ||
				(Array.isArray(sidebar) && sidebar.some((s) => DPS_KEYS.has(s)));
			this.toMeasure = { changes: evalCount, hasDps };
		}

		return res;
	}

	async shutdown(): Promise<number> {
		this.isShutdown = true;
		if (this.alive && this.mod) {
			await this.sendRaw("shutdown", undefined, true).catch(() => {});
		}
		if (this.mod) {
			try {
				this.mod._wasm_engine_destroy();
			} catch {
				// ignore
			}
			this.mod = null;
		}
		this.alive = false;
		return 0;
	}
}
