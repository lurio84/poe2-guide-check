import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	statSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { buildSync } from "esbuild";
import { compareReport } from "../../src/compare/report.ts";
import type { CompareReport } from "../../src/compare/types.ts";
import type { PresetName } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

export type FixtureId = "F4" | "F5" | "F6" | "F7";

const CACHE_DIR = join(tmpdir(), "poe2gc-test-reports");
const STALE_LOCK_MS = 300_000;
const LOCK_POLL_MS = 200;

let sourceDigest: string | undefined;
let sharedHost: EngineHost | undefined;
let hostQueue: Promise<unknown> = Promise.resolve();
const inMemory = new Map<string, Promise<CompareReport>>();

function collectFiles(dir: string, out: string[]): void {
	if (!existsSync(dir)) return;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) collectFiles(full, out);
		else if (entry.isFile()) out.push(full);
	}
}

// Every source file that measuring a report can run, by its real imports. The code that only writes
// reports (src/report, src/mcp, src/cli...) is not among them: a changed text measures nothing new.
function measuringSources(): string[] {
	const { metafile } = buildSync({
		entryPoints: [
			"src/compare/report.ts",
			"src/engine/host.ts",
			"src/decode.ts",
		],
		bundle: true,
		metafile: true,
		write: false,
		outdir: "unused",
		platform: "node",
		format: "esm",
		packages: "external",
	});
	return Object.keys(metafile.inputs);
}

/**
 * The Path of Building commit in the runtime, as `init.ps1` (a git checkout) or `stage-runtime.mjs` (a PIN file) leaves
 * it. A copy with neither is told apart by its own manifest, which lists the hash of every file of a release.
 */
function pobCommit(pob2: string): string {
	const git = join(pob2, ".git");
	if (existsSync(git))
		// Not `-C`: inside a git hook GIT_DIR names this repository, and only `--git-dir` goes before it.
		return execFileSync("git", ["--git-dir", git, "rev-parse", "HEAD"], {
			encoding: "utf8",
		}).trim();
	const record = ["PIN", "manifest.xml"]
		.map((name) => join(pob2, name))
		.find((path) => existsSync(path));
	return record ? readFileSync(record, "utf8").trim() : "not recorded";
}

/** What measures a report: our sources, and the runtime they run on (`POE2GC_RUNTIME` or the default one). */
function getSourceDigest(): string {
	if (sourceDigest) return sourceDigest;
	const { runtime, pob2, bridge } = runtimePaths();
	const files = measuringSources();
	// A staged runtime brings its own lua/.
	collectFiles(relative(process.cwd(), dirname(bridge)), files);
	files.sort();
	const hash = createHash("sha256")
		.update(runtime)
		.update("\0")
		.update(pobCommit(pob2))
		.update("\0");
	for (const file of files) {
		hash.update(file.replaceAll("\\", "/"));
		hash.update("\0");
		hash.update(readFileSync(file));
		hash.update("\0");
	}
	if (existsSync("pins.json")) {
		hash.update("pins.json\0");
		hash.update(readFileSync("pins.json"));
	}
	sourceDigest = hash.digest("hex");
	return sourceDigest;
}

function cacheKey(
	guideXml: string,
	userXml: string,
	preset?: PresetName,
): string {
	const hash = createHash("sha256")
		.update(getSourceDigest())
		.update("\0")
		.update(guideXml)
		.update("\0")
		.update(userXml);
	if (preset) {
		hash.update("\0").update(preset);
	}
	return hash.digest("hex").slice(0, 32);
}

function readCached(cachePath: string): CompareReport | null {
	if (!existsSync(cachePath)) return null;
	try {
		return JSON.parse(readFileSync(cachePath, "utf8")) as CompareReport;
	} catch {
		return null;
	}
}

/** Writes the report whole and returns it as every later reader gets it (JSON has no Infinity, NaN or undefined). */
function writeAtomic(cachePath: string, report: CompareReport): CompareReport {
	const text = JSON.stringify(report);
	const tmpPath = `${cachePath}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
	writeFileSync(tmpPath, text, "utf8");
	try {
		renameSync(tmpPath, cachePath);
	} catch {
		try {
			unlinkSync(tmpPath);
		} catch {
			// ignore cleanup errors
		}
	}
	return JSON.parse(text) as CompareReport;
}

/** The PID in the lock; undefined when it cannot be read or names no process. */
export function lockOwner(lockPath: string): number | undefined {
	try {
		const text = readFileSync(lockPath, "utf8");
		const pid = /^[1-9]\d*$/.test(text) ? Number(text) : undefined;
		return Number.isSafeInteger(pid) ? pid : undefined;
	} catch {
		return undefined;
	}
}

function isRunning(pid: number): boolean {
	try {
		process.kill(pid, 0); // signal 0 only asks
		return true;
	} catch (err) {
		return (err as NodeJS.ErrnoException).code !== "ESRCH";
	}
}

/**
 * Takes the lock, or drops one left by a run that was killed: at once when its process is gone, else after
 * STALE_LOCK_MS (no readable PID, or a PID that another process has by now). Two waiters that drop it together
 * may both measure the report, which is written whole either way.
 */
export function tryAcquireLock(lockPath: string): boolean {
	try {
		writeFileSync(lockPath, String(process.pid), { flag: "wx" });
		return true;
	} catch (err) {
		const code = (err as NodeJS.ErrnoException).code;
		if (code !== "EEXIST") throw err;
		try {
			const age = Date.now() - statSync(lockPath).mtimeMs;
			const owner = lockOwner(lockPath);
			const gone = owner !== undefined && !isRunning(owner);
			if (gone || age > STALE_LOCK_MS) unlinkSync(lockPath);
		} catch {
			// lock disappeared between check and stat
		}
		return false;
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Waits one poll while the lock is there and prints whose it is, once per owner; returns what it said last. */
async function pollLock(
	lockPath: string,
	report: string,
	said?: string,
): Promise<string | undefined> {
	if (!existsSync(lockPath)) return said;
	const line = `waiting for lock of ${report}, pid ${lockOwner(lockPath) ?? "unknown"}`;
	if (line !== said) console.error(line);
	await sleep(LOCK_POLL_MS);
	return line;
}

function runOnSharedHost(
	guideXml: string,
	userXml: string,
	preset?: PresetName,
): Promise<CompareReport> {
	const next = hostQueue.then(async () => {
		sharedHost ??= new EngineHost();
		return compareReport(
			sharedHost,
			guideXml,
			userXml,
			preset ? { preset } : undefined,
		);
	});
	hostQueue = next.catch(() => {});
	return next;
}

async function computeOrLoad(
	id: FixtureId,
	preset?: PresetName,
): Promise<CompareReport> {
	const xmlOf = (side: "guide" | "user") =>
		decodeShareCode(readFileSync(`tests/fixtures/${id}/${side}.txt`, "utf8"));
	return pairReport(id, xmlOf("guide"), xmlOf("user"), preset);
}

/** The report of any pair, kept on disk like a fixture's: for one that several files read. `name` only names its files. */
export async function pairReport(
	name: string,
	guideXml: string,
	userXml: string,
	preset?: PresetName,
): Promise<CompareReport> {
	mkdirSync(CACHE_DIR, { recursive: true });
	const key = cacheKey(guideXml, userXml, preset);
	const suffix = preset ? `-${preset}` : "";
	const cachePath = join(CACHE_DIR, `${name}${suffix}-${key}.json`);
	const lockPath = join(CACHE_DIR, `${name}${suffix}-${key}.lock`);

	const hit = readCached(cachePath);
	if (hit) return hit;

	let said: string | undefined;
	while (true) {
		if (tryAcquireLock(lockPath)) {
			try {
				const recheck = readCached(cachePath);
				if (recheck) return recheck;
				const report = await runOnSharedHost(guideXml, userXml, preset);
				return writeAtomic(cachePath, report);
			} finally {
				try {
					unlinkSync(lockPath);
				} catch {
					// ignore
				}
			}
		}
		said = await pollLock(lockPath, `${name}${suffix}`, said);
		const ready = readCached(cachePath);
		if (ready) return ready;
	}
}

/**
 * Returns the default (forward-order) CompareReport for a fixture (optionally with a preset),
 * memoized per worker and on disk under os.tmpdir() keyed by sha256(measuring sources + lua/ + pins + runtime folder and
 * its Path of Building commit + guideXml + userXml [+ preset]). Whoever measures it gets the same parsed copy as the rest.
 */
export function fixtureReport(
	id: FixtureId,
	preset?: PresetName,
): Promise<CompareReport> {
	const memKey = preset ? `${id}:${preset}` : id;
	let p = inMemory.get(memKey);
	if (!p) {
		p = computeOrLoad(id, preset).catch((err) => {
			inMemory.delete(memKey);
			throw err;
		});
		inMemory.set(memKey, p);
	}
	return p;
}

/** Shuts down the worker-local EngineHost if one was started on a cache miss. */
export async function shutdownReportHost(): Promise<void> {
	const host = sharedHost;
	sharedHost = undefined;
	if (host) await host.shutdown();
}
