import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EngineError } from "../../src/engine/host.ts";
import { UndoTokens } from "../../src/engine/undo-tokens.ts";
import { ParseError, parseBuild } from "../../src/parse.ts";
import {
	assertSupportedRawXmlTreeVersions,
	assertSupportedTreeVersions,
} from "../../src/version.ts";
import { normalizeWeaponSetFormat } from "../../src/weapon-set-format.ts";
import { mountPob2Files } from "./mount-pob2.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const browserRoot = resolve(here, "..");
const repoRoot = resolve(browserRoot, "..");

function extractBuildId(params) {
	if (params === null || typeof params !== "object" || !("buildId" in params)) {
		return { has: false, value: undefined };
	}
	const value = params.buildId;
	return { has: value !== undefined, value };
}

function cloneLoadParams(params) {
	if (params === null || typeof params !== "object") return params;
	const { buildId: _ignored, ...rest } = params;
	const out =
		rest.sets !== null && typeof rest.sets === "object"
			? { ...rest, sets: { ...rest.sets } }
			: { ...rest };
	if (typeof out.xml === "string") {
		out.xml = normalizeWeaponSetFormat(out.xml);
	}
	return out;
}

function guardXmlTreeVersions(params) {
	if (params === null || typeof params !== "object") return;
	const xml = params.xml;
	if (typeof xml !== "string") return;
	let info;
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

/**
 * In-process WebAssembly EngineHost exposing the same interface as native EngineHost,
 * speaking the same line-delimited JSON-RPC 2.0 protocol to lua/bridge.lua.
 */
export class WasmEngineHost {
	constructor(opts = {}) {
		this.callTimeoutMs = opts.callTimeoutMs ?? 120_000;
		this.maxMemoryBytes = opts.maxMemoryBytes ?? 4 * 1024 ** 3;
		this.runtimeDir = opts.runtimeDir;
		this.repoRoot = opts.repoRoot ?? repoRoot;
		this.wasmModulePath =
			opts.wasmModulePath ?? join(browserRoot, "dist", "lua_engine.mjs");

		this.mod = null;
		this.alive = false;
		this.isShutdown = false;
		this.nextId = 0;
		this.nextBuildId = 0;
		this.loadedBuildId = null;
		this.builds = new Map();
		this.undoTokens = new UndoTokens();
		this.queue = Promise.resolve();
		this.stderrTail = "";
		this.stdoutLines = [];
		this.stdoutCarry = "";
		this.pendingResponses = new Map();
		this.peakMemoryBytes = 0;
	}

	get pid() {
		return -1;
	}

	get currentMemoryBytes() {
		return this.mod ? this.mod.HEAPU8.byteLength : 0;
	}

	recordMemory() {
		if (this.mod) {
			const bytes = this.mod.HEAPU8.byteLength;
			if (bytes > this.peakMemoryBytes) this.peakMemoryBytes = bytes;
		}
	}

	async boot() {
		if (this.alive && this.mod) return;
		const modUrl = pathToFileURL(this.wasmModulePath).href;
		const { default: createLuaEngine } = await import(modUrl);

		this.stderrTail = "";
		this.stdoutCarry = "";
		this.pendingResponses.clear();

		const mod = await createLuaEngine({
			print: (text) => {
				// Any C-level stdout goes to stderrTail so protocol stdout stays clean.
				this.stderrTail = `${this.stderrTail}${text}\n`.slice(-4000);
			},
			printErr: (text) => {
				this.stderrTail = `${this.stderrTail}${text}\n`.slice(-4000);
			},
		});

		mod.onProtoStdout = (chunk) => {
			this.stdoutCarry += chunk;
			let nl = this.stdoutCarry.indexOf("\n");
			while (nl !== -1) {
				const line = this.stdoutCarry.slice(0, nl).replace(/\r$/, "");
				this.stdoutCarry = this.stdoutCarry.slice(nl + 1);
				this.stdoutLines.push(line);
				try {
					const msg = JSON.parse(line);
					if (msg && typeof msg === "object" && "id" in msg) {
						this.pendingResponses.set(msg.id, msg);
					}
				} catch {
					// Keep non-JSON lines in stdoutLines for diagnostics, same as EngineHost.
				}
				nl = this.stdoutCarry.indexOf("\n");
			}
		};

		this.mod = mod;
		const mounted = mountPob2Files(mod.FS, {
			runtimeDir: this.runtimeDir,
			repoRoot: this.repoRoot,
		});
		this.recordMemory();

		let rc;
		try {
			rc = mod.ccall(
				"wasm_engine_init",
				"number",
				["string", "string", "string", "string", "string"],
				[
					mounted.preludePath,
					mounted.bridgePath,
					mounted.pobRoot,
					mounted.runtimeDir,
					mounted.cwd,
				],
			);
		} catch (err) {
			this.alive = false;
			const msg =
				err && typeof err === "object" && "message" in err
					? String(err.message)
					: String(err);
			const protoTail = this.stdoutLines.slice(-5).join("\n");
			throw new EngineError(
				-32001,
				`WASM engine failed to initialize: ${msg}${protoTail ? `\n--- stdout ---\n${protoTail}` : ""}\n--- stderr ---\n${this.stderrTail.slice(-2000)}`,
			);
		}
		this.recordMemory();

		if (rc !== 0) {
			this.alive = false;
			const protoTail = this.stdoutLines.slice(-5).join("\n");
			throw new EngineError(
				-32001,
				`WASM engine failed to initialize (rc=${rc})${protoTail ? `\n--- stdout ---\n${protoTail}` : ""}\n--- stderr ---\n${this.stderrTail.slice(-2000)}`,
			);
		}
		this.alive = true;
		this.loadedBuildId = null;
	}

	async ready() {
		await this.boot();
	}

	kill() {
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

	sendRaw(method, params, allowDuringShutdown = false) {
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
				new EngineError(-32001, "WASM malloc failed for request payload"),
			);
		}

		let rc;
		try {
			mod.stringToUTF8(payload, ptr, byteLen + 1);
			rc = mod._wasm_engine_send_line(ptr, byteLen);
		} catch (err) {
			this.alive = false;
			this.loadedBuildId = null;
			const msg = err instanceof Error ? err.message : String(err);
			return Promise.reject(
				new EngineError(
					-32001,
					`WASM trap during ${method}: ${msg}\n${this.stderrTail.slice(-2000)}`,
				),
			);
		} finally {
			mod._free(ptr);
			this.recordMemory();
		}

		const response = this.pendingResponses.get(id);
		this.pendingResponses.delete(id);

		if (rc === 1) {
			this.alive = false;
			this.loadedBuildId = null;
		} else if (rc < 0) {
			this.alive = false;
			this.loadedBuildId = null;
			return Promise.reject(
				new EngineError(
					-32001,
					`WASM engine crashed during ${method} (rc=${rc})\n${this.stderrTail.slice(-2000)}`,
				),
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
				data.rollbackFailed === true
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

	call(method, params) {
		const run = this.queue.then(() => this.callUnlocked(method, params));
		this.queue = run.catch(() => {});
		return run;
	}

	async loadBuild(params) {
		if (!this.alive) await this.boot();
		const loadParams = cloneLoadParams(params);
		this.loadedBuildId = null;
		const res = await this.sendRaw("load", loadParams);
		const buildId = ++this.nextBuildId;
		this.builds.set(buildId, loadParams);
		if (this.alive) this.loadedBuildId = buildId;
		this.undoTokens.loaded(buildId);
		return { ...res, buildId };
	}

	async ensureBuildLoaded(buildId) {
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

	async callUnlocked(method, params) {
		if (this.isShutdown) {
			throw new EngineError(-32001, "engine has been shut down");
		}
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
		const res = await this.sendRaw(method, params);
		this.undoTokens.answered(method, params, res);
		return res;
	}

	async shutdown() {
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
