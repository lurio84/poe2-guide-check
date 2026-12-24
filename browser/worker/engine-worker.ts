// Dedicated Web Worker implementing browser/page/protocol.md.
// Runs the full poe2-guide-check TS pipeline + Lua 5.2 WASM PoB2 engine in-browser.

import type { PresetName } from "../../src/config/presets.ts";
import type { EngineHost } from "../../src/engine/host.ts";
import { applyGuideSets } from "../../src/guide-sets.ts";
import { BuildFileGuideError } from "../../src/input/build-file-guide.ts";
import { ParseError } from "../../src/parse.ts";
import {
	type ArtManifest,
	NO_ART,
	parseArtManifest,
	type ReportArt,
} from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, reportJson } from "../../src/report/render.ts";
import { UnsupportedTreeVersionError } from "../../src/version.ts";
import {
	UnsupportedMainSkillWeaponSetError,
	UnsupportedWeaponSetError,
} from "../../src/weapon-set-format.ts";
import createLuaEngine from "../dist/lua_engine.mjs";
import {
	BrowserWasmEngineHost,
	type CreateLuaEngineFn,
	type MeasureStep,
} from "./browser-wasm-host.ts";
import {
	buildFileErrorCode,
	classifyGuide,
	compareGuide,
	GuideSetChoiceError,
	readGuideSets,
	readGuideStages,
	STAGE_ADVICE,
} from "./guide-input.ts";
import {
	type ArtUse,
	artFilesUsed,
	artPath,
	fetchReportArt,
} from "./report-art.ts";
import { DecodeError, decodeShareCode } from "./shims/decode.ts";
import {
	ENGINE_MEMORY_LIMIT,
	ENGINE_TIMEOUT,
	EngineError,
} from "./shims/host.ts";
import { registerVfs, registerVfsText } from "./shims/vfs.ts";
import { treeRefusalFields } from "./tree-refusal.ts";

declare const __POE2GC_ASSET_HASH__: string;
declare const __POE2GC_POB2_COMMIT__: string;

type Stage = "download" | "boot" | "load" | "measure" | "render";
type PresetArg = "pinnacle-boss" | "mapping" | "none";

interface RunMessage {
	type: "run";
	guide: string;
	user: string;
	preset?: PresetArg;
	/** R-19: the guide's sets to compare; left out = the guide's active sets. */
	guideSets?: unknown;
}

/** R-19: asks which stages a guide holds. */
interface StagesMessage {
	type: "stages";
	id: number;
	guide: string;
}

interface CancelMessage {
	type: "cancel";
}

type WorkerInMessage = RunMessage | StagesMessage | CancelMessage;

const CACHE_NAME = `poe2gc-assets-${typeof __POE2GC_ASSET_HASH__ === "string" ? __POE2GC_ASSET_HASH__ : "dev"}`;
const VALID_PRESETS = new Set<PresetArg>(["pinnacle-boss", "mapping", "none"]);

// The worker is reused across runs: the downloaded assets and the booted engine
// stay here, so later runs skip the download, the unpack and the PoB boot.
// Recycle (page terminates the worker) after RECYCLE_RUNS reports or when the
// wasm heap, which never shrinks, passes RECYCLE_BYTES. Measured in Chromium:
// the heap stays flat (about 1.1 GiB) over 8 consecutive reports in one worker,
// so these are safety ceilings, not a per-run cost.
const RECYCLE_RUNS = 8;
const RECYCLE_BYTES = 1536 * 1024 * 1024;

let cancelled = false;
let running = false;
let runsServed = 0;
let activeHost: BrowserWasmEngineHost | null = null;
let assets: {
	wasmBinary: Uint8Array;
	vfsEntries: Array<[string, Uint8Array]>;
} | null = null;

// Game art manifest, kept per worker once it loads (a failed load is retried next run).
let artManifest: ArtManifest | null = null;
// Art files fetched by earlier runs in this worker (file -> bytes).
const artBytes = new Map<string, Uint8Array>();
// How many art files are fetched at once.
const ART_CONCURRENCY = 6;

let assetCache: Promise<Cache | null> | null = null;
function getAssetCache(): Promise<Cache | null> {
	assetCache ??= openAssetCache();
	return assetCache;
}

function post(msg: Record<string, unknown>): void {
	(self as unknown as { postMessage(m: unknown): void }).postMessage(msg);
}

// Last measure counts, repeated on step events so every progress message is complete.
let measureDone = 0;
let measureTotal = 0;

function emitProgress(
	stage: Stage,
	done: number,
	total: number,
	label?: string,
): void {
	if (cancelled) return;
	if (stage === "measure") {
		measureDone = done;
		measureTotal = total;
	}
	const msg: Record<string, unknown> = { type: "progress", stage, done, total };
	if (label !== undefined) msg.label = label;
	post(msg);
}

function emitMeasureStep(step: MeasureStep, units: number): void {
	if (cancelled) return;
	post({
		type: "progress",
		stage: "measure",
		done: measureDone,
		total: measureTotal,
		step,
		units,
	});
}

// Input mistakes leave the engine untouched, so the page may keep the worker.
const REUSABLE_ERRORS = new Set([
	"bad_code",
	"bad_request",
	"bad_set",
	"unsupported_tree",
	"weapon_set_3",
]);

function emitError(
	code: string,
	message: string,
	extra?: Record<string, unknown>,
): void {
	post({
		type: "error",
		code,
		message,
		reusable: REUSABLE_ERRORS.has(code),
		...extra,
	});
}

function dropHost(): void {
	const h = activeHost;
	activeHost = null;
	if (h) h.kill();
}

function assetUrl(file: string): string {
	const hash =
		typeof __POE2GC_ASSET_HASH__ === "string" ? __POE2GC_ASSET_HASH__ : "dev";
	return new URL(`${file}?v=${hash}`, self.location.href).href;
}

async function openAssetCache(): Promise<Cache | null> {
	try {
		if (typeof self.caches === "undefined") return null;
		const keys = await self.caches.keys();
		for (const k of keys) {
			if (k.startsWith("poe2gc-assets-") && k !== CACHE_NAME) {
				await self.caches.delete(k).catch(() => {});
			}
		}
		return await self.caches.open(CACHE_NAME);
	} catch {
		return null;
	}
}

async function fetchWithProgress(
	url: string,
	cache: Cache | null,
	onBytes: (delta: number, total: number) => void,
): Promise<Uint8Array> {
	if (cache) {
		try {
			const hit = await cache.match(url);
			if (hit?.ok) {
				const buf = new Uint8Array(await hit.arrayBuffer());
				onBytes(buf.byteLength, buf.byteLength);
				return buf;
			}
		} catch {
			// Fall through to network fetch
		}
	}

	let res: Response;
	try {
		res = await fetch(url);
	} catch (err) {
		throw new DownloadError(
			`Failed to fetch ${url}: ${err instanceof Error ? err.message : String(err)}`,
		);
	}
	if (!res.ok) {
		throw new DownloadError(`HTTP ${res.status} fetching ${url}`);
	}

	const headerLen = Number(res.headers.get("content-length") ?? "0");
	const total = Number.isFinite(headerLen) && headerLen > 0 ? headerLen : 0;

	let bytes: Uint8Array;
	if (res.body) {
		const reader = res.body.getReader();
		const chunks: Uint8Array[] = [];
		let received = 0;
		while (true) {
			if (cancelled) {
				await reader.cancel().catch(() => {});
				throw new Error("cancelled");
			}
			const { done, value } = await reader.read();
			if (done) break;
			chunks.push(value);
			received += value.byteLength;
			onBytes(value.byteLength, Math.max(total, received));
		}
		bytes = new Uint8Array(received);
		let offset = 0;
		for (const c of chunks) {
			bytes.set(c, offset);
			offset += c.byteLength;
		}
	} else {
		bytes = new Uint8Array(await res.arrayBuffer());
		onBytes(bytes.byteLength, bytes.byteLength);
	}

	if (cache) {
		try {
			await cache.put(
				url,
				new Response(bytes.slice().buffer, {
					headers: { "content-type": "application/octet-stream" },
				}),
			);
		} catch {
			// Cache quota exceeded or unavailable; ignore
		}
	}

	return bytes;
}

class DownloadError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "DownloadError";
	}
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
	const ds = new DecompressionStream("gzip");
	const writer = ds.writable.getWriter();
	const writePromise = writer
		.write(bytes as BufferSource)
		.then(() => writer.close())
		.catch(() => {});
	const reader = ds.readable.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			chunks.push(value);
			total += value.byteLength;
		}
	} finally {
		await writePromise;
	}
	const out = new Uint8Array(total);
	let offset = 0;
	for (const c of chunks) {
		out.set(c, offset);
		offset += c.byteLength;
	}
	return out;
}

function unpackDataPack(buf: Uint8Array): Array<[string, Uint8Array]> {
	if (
		buf.byteLength < 8 ||
		buf[0] !== 0x50 ||
		buf[1] !== 0x32 ||
		buf[2] !== 0x50 ||
		buf[3] !== 0x4b
	) {
		throw new DownloadError("Corrupt PoB2 data pack header");
	}
	const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	const decoder = new TextDecoder("utf-8");
	const count = view.getUint32(4, true);
	let pos = 8;
	const entries: Array<[string, Uint8Array]> = new Array(count);
	for (let i = 0; i < count; i++) {
		const pathLen = view.getUint16(pos, true);
		pos += 2;
		const path = decoder.decode(buf.subarray(pos, pos + pathLen));
		pos += pathLen;
		const contentLen = view.getUint32(pos, true);
		pos += 4;
		const content = buf.subarray(pos, pos + contentLen);
		pos += contentLen;
		entries[i] = [path, content];
	}
	return entries;
}

function classifyError(err: unknown): [string, string] {
	const msg = err instanceof Error ? err.message : String(err);
	if (err instanceof DecodeError) return ["bad_code", msg];
	if (err instanceof BuildFileGuideError) return [buildFileErrorCode(err), msg];
	if (err instanceof UnsupportedTreeVersionError)
		return ["unsupported_tree", msg];
	if (err instanceof UnsupportedWeaponSetError) return ["weapon_set_3", msg];
	if (err instanceof UnsupportedMainSkillWeaponSetError)
		return ["main_skill_weapon_set_3", msg];
	if (err instanceof GuideSetChoiceError) return ["bad_set", msg];
	if (err instanceof ParseError) {
		if (/guide .* (matches|ambiguous)/i.test(msg)) return ["bad_set", msg];
		return ["bad_code", msg];
	}
	if (err instanceof DownloadError) return ["download", msg];
	if (err instanceof EngineError) {
		if (err.code === ENGINE_TIMEOUT) return ["timeout", msg];
		if (err.code === ENGINE_MEMORY_LIMIT) return ["too_heavy", msg];
		return ["internal", msg];
	}
	if (/out of memory|allocation failed|oom/i.test(msg)) {
		return ["too_heavy", msg];
	}
	return ["internal", msg];
}

async function loadArtManifest(): Promise<ArtManifest | null> {
	if (artManifest) return artManifest;
	const cache = await getAssetCache();
	const bytes = await fetchWithProgress(
		assetUrl("art/manifest.json"),
		cache,
		() => {},
	);
	const m = parseArtManifest(JSON.parse(new TextDecoder().decode(bytes)));
	if (m) artManifest = m;
	return m;
}

/**
 * The art for this report: the files it reads, fetched from art/ (Cache API, then network), as one
 * short "render" sub-step. Any failure renders as before art existed (NO_ART); a single missing file
 * leaves only that slot on its placeholder.
 */
async function reportArt(
	manifestLoad: Promise<ArtManifest | null>,
	render: (art: ReportArt) => unknown,
): Promise<{
	art: ReportArt;
	use: ArtUse;
	files: number;
	failed: number;
	bytes: number;
}> {
	const none = {
		art: NO_ART,
		use: "none" as const,
		files: 0,
		failed: 0,
		bytes: 0,
	};
	try {
		const manifest = await manifestLoad;
		if (!manifest || cancelled) return none;
		const files = artFilesUsed(manifest, render);
		const label = "Adding the game art";
		emitProgress("render", 0, files.length, label);
		const cache = await getAssetCache();
		let fetched = 0;
		const res = await fetchReportArt(
			manifest,
			files,
			async (file) => {
				const known = artBytes.get(file);
				if (known) return known;
				const b = await fetchWithProgress(
					assetUrl(artPath(file)),
					cache,
					() => {},
				);
				artBytes.set(file, b);
				fetched += b.byteLength;
				return b;
			},
			{
				concurrency: ART_CONCURRENCY,
				isCancelled: () => cancelled,
				onFile: (done, total) => emitProgress("render", done, total, label),
			},
		);
		return { ...res, files: files.length, bytes: fetched };
	} catch {
		return none;
	}
}

async function handleRun(msg: RunMessage): Promise<void> {
	if (running) {
		emitError("internal", "A run is already in progress in this worker.");
		return;
	}
	running = true;
	try {
		await runOnce(msg);
	} finally {
		running = false;
	}
}

async function runOnce(msg: RunMessage): Promise<void> {
	cancelled = false;
	measureDone = 0;
	measureTotal = 0;

	if (
		typeof WebAssembly === "undefined" ||
		typeof DecompressionStream === "undefined"
	) {
		emitError(
			"unsupported_browser",
			"WebAssembly and DecompressionStream are required.",
		);
		return;
	}

	// A .build guide is sent unchanged (R-32d rule 2); only the emptiness check trims.
	const guideRaw = typeof msg.guide === "string" ? msg.guide : "";
	const userRaw = typeof msg.user === "string" ? msg.user.trim() : "";
	if (!guideRaw.trim() || !userRaw) {
		emitError("bad_request", "Both guide and character codes are required.");
		return;
	}

	const preset: PresetArg =
		msg.preset && VALID_PRESETS.has(msg.preset) ? msg.preset : "pinnacle-boss";

	// the guide as given, and with the chosen sets active (what a refusal is about)
	let guideXml = "";
	let comparedGuideXml = "";
	let userXml = "";
	try {
		// Decode share codes first so bad codes, and a guide set the guide does not have, fail fast
		// before any download
		const guideSets = readGuideSets(msg.guideSets);
		const guideInput = classifyGuide(guideRaw, userRaw, guideSets);
		if (guideInput.kind === "code") {
			guideXml = await decodeShareCode(guideInput.code);
			comparedGuideXml = applyGuideSets(guideXml, guideSets);
		}
		userXml = await decodeShareCode(userRaw);
		if (cancelled) return;

		// Stage 1: download wasm + data pack (cached in Cache API), once per worker
		if (!assets) {
			emitProgress("download", 0, 1);
			const cache = await getAssetCache();

			let wasmReceived = 0;
			let wasmTotal = 0;
			let packReceived = 0;
			let packTotal = 0;
			const reportDl = () => {
				const done = wasmReceived + packReceived;
				const total = Math.max(1, wasmTotal + packTotal);
				emitProgress("download", Math.min(done, total), total);
			};

			const [wasmBinary, packGz] = await Promise.all([
				fetchWithProgress(assetUrl("lua_engine.wasm"), cache, (delta, tot) => {
					wasmReceived += delta;
					wasmTotal = Math.max(wasmTotal, tot);
					reportDl();
				}),
				fetchWithProgress(
					assetUrl("pob2-data.pack.gz"),
					cache,
					(delta, tot) => {
						packReceived += delta;
						packTotal = Math.max(packTotal, tot);
						reportDl();
					},
				),
			]);
			if (cancelled) return;

			const packRaw = await gunzip(packGz);
			const vfsEntries = unpackDataPack(packRaw);
			registerVfs(vfsEntries);
			if (typeof __POE2GC_POB2_COMMIT__ === "string") {
				registerVfsText(
					"/pins.json",
					JSON.stringify({ pob2: { commit: __POE2GC_POB2_COMMIT__ } }),
				);
			}
			assets = { wasmBinary, vfsEntries };
		}
		emitProgress("download", 1, 1);
		if (cancelled) return;

		// Stage 2: boot WASM + mount MEMFS + start Lua bridge (first run, or after a crash)
		let host = activeHost;
		if (host?.isAlive) {
			host.beginRun();
			emitProgress("boot", 3, 3);
		} else {
			dropHost();
			host = new BrowserWasmEngineHost({
				createLuaEngine: createLuaEngine as unknown as CreateLuaEngineFn,
				wasmBinary: assets.wasmBinary,
				vfsEntries: assets.vfsEntries,
				isCancelled: () => cancelled,
				onBootProgress: (done, total) => emitProgress("boot", done, total),
				onLoadProgress: (done, total) => emitProgress("load", done, total),
				onMeasureProgress: (done, total) =>
					emitProgress("measure", done, total),
				onMeasureStep: emitMeasureStep,
			});
			activeHost = host;
			try {
				await host.boot();
			} catch (err) {
				dropHost();
				throw err;
			}
		}
		if (cancelled) return;

		// The art manifest loads while the engine runs; it never fails the run.
		const manifestLoad = loadArtManifest().catch(() => null);

		try {
			// Stage 3 & 4: load builds & measure differences
			const compared = await compareGuide(
				host as unknown as EngineHost,
				guideInput.kind === "code"
					? { xml: guideXml }
					: { buildFile: guideInput.text },
				userXml,
				preset as "none" | PresetName,
				guideSets,
			);
			const { report, version } = compared;
			if (cancelled) return;

			// Stage 5: render report
			emitProgress("render", 0, 1);
			const full = {
				...buildFullReport(report, version),
				stageAdvice: STAGE_ADVICE,
			};
			const artStart = performance.now();
			const art = await reportArt(manifestLoad, (a) => renderHtml(full, a));
			if (cancelled) return;
			const artMs = Math.round(performance.now() - artStart);
			emitProgress("render", 0, 1);
			const html = renderHtml(full, art.art);
			const json = JSON.parse(JSON.stringify(reportJson(report, full)));
			const peakMemoryBytes = host.peakMemoryBytes;
			const memoryBytes = host.memoryBytes;
			runsServed += 1;
			const recycle =
				runsServed >= RECYCLE_RUNS || memoryBytes >= RECYCLE_BYTES;
			emitProgress("render", 1, 1);

			if (!cancelled) {
				post({
					type: "result",
					html,
					json,
					peakMemoryBytes,
					memoryBytes,
					runsServed,
					recycle,
					art: {
						use: art.use,
						files: art.files,
						failed: art.failed,
						bytes: art.bytes,
						ms: artMs,
					},
				});
			}
		} catch (err) {
			// Anything that failed mid-run may have left the engine in an
			// unknown state: boot a fresh one next time.
			dropHost();
			throw err;
		}
	} catch (err) {
		if (cancelled) return;
		const [code, message] = classifyError(err);
		// Which builds use an Early Access (0.x) or a refused 1.x tree, so the page can say so plainly.
		emitError(code, message, treeRefusalFields(err, comparedGuideXml, userXml));
	}
}

self.onmessage = (ev: MessageEvent<WorkerInMessage>) => {
	const m = ev.data;
	if (!m || typeof m !== "object") return;
	if (m.type === "cancel") {
		cancelled = true;
		if (activeHost) {
			activeHost.kill();
			activeHost = null;
		}
		return;
	}
	if (m.type === "stages") {
		void readGuideStages(m.guide).then((answer) =>
			post({ type: "stages", id: m.id, ...answer }),
		);
		return;
	}
	if (m.type === "run") {
		void handleRun(m);
	}
};
