// Dedicated Web Worker implementing browser/page/protocol.md.
// Runs the full poe2-guide-check TS pipeline + Lua 5.2 WASM PoB2 engine in-browser.

import { MainSkillNameError } from "../../src/compare/main-skill-choice.ts";
import type { PresetName } from "../../src/config/presets.ts";
import type { EngineHost } from "../../src/engine/host.ts";
import { applyGuideSets } from "../../src/guide-sets.ts";
import {
	type ArtManifest,
	NO_ART,
	parseArtManifest,
	type ReportArt,
} from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import { buildFullReport, reportJson } from "../../src/report/render.ts";
import { assertComparedTreeVersion } from "../../src/version.ts";
import createLuaEngine from "../dist/lua_engine.mjs";
import {
	BrowserWasmEngineHost,
	type CreateLuaEngineFn,
	type MeasureStep,
} from "./browser-wasm-host.ts";
import {
	type AssetFacts,
	DownloadError,
	download,
	downloadAll,
	isAsset,
	isPicture,
	readAll,
} from "./download.ts";
import {
	classifyGuide,
	compareGuide,
	readGuideSets,
	readGuideStages,
	STAGE_ADVICE,
} from "./guide-input.ts";
import {
	type GemSkills,
	readMainSkill,
	readPlayerSkills,
} from "./player-skills.ts";
import {
	type ArtUse,
	artFilesUsed,
	artPath,
	fetchReportArt,
} from "./report-art.ts";
import { errorCode } from "./run-errors.ts";
import { decodeShareCode } from "./shims/decode.ts";
import { registerVfs, registerVfsText } from "./shims/vfs.ts";
import { treeRefusalFields } from "./tree-refusal.ts";

declare const __POE2GC_ASSET_HASH__: string;
declare const __POE2GC_POB2_COMMIT__: string;
/** Size and SHA-256 of the two engine files this worker was built with (build-app.mjs). */
declare const __POE2GC_WASM__: AssetFacts;
declare const __POE2GC_PACK__: AssetFacts;
/** The skills each gem grants, from the pinned Path of Building (build-app.mjs). */
declare const __POE2GC_GEM_SKILLS__: GemSkills;

type Stage = "download" | "boot" | "load" | "measure" | "render";
type PresetArg = "pinnacle-boss" | "mapping" | "none";

interface RunMessage {
	type: "run";
	guide: string;
	user: string;
	preset?: PresetArg;
	/** R-19: the guide's sets to compare; left out = the guide's active sets. */
	guideSets?: unknown;
	/** R-17w: the player's skill to compare on; left out = the one their code was saved with. */
	mainSkill?: unknown;
}

/** R-19: asks which stages a guide holds. */
interface StagesMessage {
	type: "stages";
	id: number;
	guide: string;
}

/** R-17w: asks which skills a player's code holds. */
interface SkillsMessage {
	type: "skills";
	id: number;
	user: string;
}

interface CancelMessage {
	type: "cancel";
}

type WorkerInMessage =
	| RunMessage
	| StagesMessage
	| SkillsMessage
	| CancelMessage;

const CACHE_NAME = `poe2gc-assets-${typeof __POE2GC_ASSET_HASH__ === "string" ? __POE2GC_ASSET_HASH__ : "dev"}`;
const VALID_PRESETS = new Set<PresetArg>(["pinnacle-boss", "mapping", "none"]);

// The worker is reused across runs: the downloaded assets and the booted engine
// stay here, so later runs skip the download, the unpack and the PoB boot.
// Recycle (page terminates the worker) after RECYCLE_RUNS reports or when the
// wasm heap, which never shrinks, passes RECYCLE_BYTES. The engine keeps it near
// 610-730 MiB (spec/R-38.md, Memory), so these are safety ceilings, not a per-run
// cost: only a build whose own data needs more leaves such a heap behind.
const RECYCLE_RUNS = 8;
const RECYCLE_BYTES = 1024 * 1024 * 1024;

let cancelled = false;
let running = false;
let runAbort = new AbortController(); // stops the downloads of a cancelled run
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

// A download is given up after this long without a byte, then tried once more (download.ts).
const STALL_MS = 20_000;
// The report waits this long for its pictures, no longer; each picture has a shorter limit of its own.
const ART_MS = 10_000;
const ART_STALL_MS = 4_000;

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
	"bad_skill",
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

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
	const packed = new Response(bytes as BodyInit).body;
	return readAll(
		(packed as ReadableStream<BufferSource>).pipeThrough(
			new DecompressionStream("gzip"),
		) as ReadableStream<Uint8Array>,
	);
}

function unpackDataPack(buf: Uint8Array): Array<[string, Uint8Array]> {
	if (
		buf.byteLength < 8 ||
		buf[0] !== 0x50 ||
		buf[1] !== 0x32 ||
		buf[2] !== 0x50 ||
		buf[3] !== 0x4b
	) {
		throw new DownloadError("Corrupt PoB2 data pack header", true);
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

function readArtManifest(bytes: Uint8Array): ArtManifest | null {
	try {
		return parseArtManifest(JSON.parse(new TextDecoder().decode(bytes)));
	} catch {
		return null;
	}
}

async function loadArtManifest(): Promise<ArtManifest | null> {
	if (artManifest) return artManifest;
	const bytes = await download(assetUrl("art/manifest.json"), {
		cache: await getAssetCache(),
		check: (b) => readArtManifest(b) !== null,
		stallMs: STALL_MS,
		signal: runAbort.signal,
	});
	artManifest = readArtManifest(bytes);
	return artManifest;
}

/** The wasm and the data pack, as one download with a total known from the start. */
async function downloadEngine(): Promise<[Uint8Array, Uint8Array]> {
	const files: Array<[string, AssetFacts]> = [
		[assetUrl("lua_engine.wasm"), __POE2GC_WASM__],
		[assetUrl("pob2-data.pack.gz"), __POE2GC_PACK__],
	];
	return (await downloadAll(
		files,
		{
			cache: await getAssetCache(),
			stallMs: STALL_MS,
			signal: runAbort.signal,
		},
		(received, total) => emitProgress("download", received, total),
	)) as [Uint8Array, Uint8Array];
}

const waitMs = (ms: number) =>
	new Promise<null>((r) => setTimeout(r, ms, null));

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
	const late = new AbortController();
	const stop = () => late.abort();
	const timer = setTimeout(stop, ART_MS);
	runAbort.signal.addEventListener("abort", stop);
	try {
		const manifest = await Promise.race([manifestLoad, waitMs(ART_MS)]);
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
				const b = await download(assetUrl(artPath(file)), {
					cache,
					check: isPicture,
					stallMs: ART_STALL_MS,
					signal: late.signal,
				});
				artBytes.set(file, b);
				fetched += b.byteLength;
				return b;
			},
			{
				concurrency: ART_CONCURRENCY,
				isCancelled: () => late.signal.aborted,
				onFile: (done, total) => emitProgress("render", done, total, label),
			},
		);
		return { ...res, files: files.length, bytes: fetched };
	} catch {
		return none;
	} finally {
		clearTimeout(timer);
		runAbort.signal.removeEventListener("abort", stop);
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
	runAbort = new AbortController();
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
		const mainSkill = readMainSkill(msg.mainSkill);
		const guideInput = classifyGuide(guideRaw, userRaw, guideSets);
		if (guideInput.kind === "code") {
			guideXml = await decodeShareCode(guideInput.code);
			comparedGuideXml = applyGuideSets(guideXml, guideSets);
		}
		userXml = await decodeShareCode(userRaw);
		if (cancelled) return;
		// R-34 item 7: an Early Access build is refused here too, not after the download
		if (comparedGuideXml !== "")
			assertComparedTreeVersion(comparedGuideXml, { label: "Guide build" });
		assertComparedTreeVersion(userXml, { label: "User build" });

		// Stage 1: download wasm + data pack (cached in Cache API), once per worker
		if (!assets) {
			const [wasmBinary, packGz] = await downloadEngine();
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
				mainSkill,
			);
			const { report, version } = compared;
			if (cancelled) return;

			// Stage 5: render report
			emitProgress("render", 0, 1);
			const full = {
				...buildFullReport(report, version, undefined, "app"),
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
		// Which builds use an Early Access (0.x) or a refused 1.x tree, so the page can say so plainly.
		emitError(
			errorCode(err),
			err instanceof Error ? err.message : String(err),
			{
				...treeRefusalFields(err, comparedGuideXml, userXml),
				...(err instanceof MainSkillNameError ? { skills: err.names } : {}),
			},
		);
	}
}

self.onmessage = (ev: MessageEvent<WorkerInMessage>) => {
	const m = ev.data;
	if (!m || typeof m !== "object") return;
	if (m.type === "cancel") {
		cancelled = true;
		runAbort.abort();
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
	if (m.type === "skills") {
		void readPlayerSkills(m.user, __POE2GC_GEM_SKILLS__).then((skills) =>
			post({ type: "skills", id: m.id, skills }),
		);
		return;
	}
	if (m.type === "run") {
		void handleRun(m);
	}
};
