// Downloads of the browser app (spec/R-38.md): a limit on silence, one retry, and a check before a
// file is used or cached, so a damaged one is never kept.

/** `damaged`: the file arrived but is not the one this page was built with (a filter page, a newer release). */
export class DownloadError extends Error {
	readonly damaged: boolean;
	constructor(message: string, damaged = false) {
		super(message);
		this.name = "DownloadError";
		this.damaged = damaged;
	}
}

/** What build-app.mjs knows of a file it published. */
export type AssetFacts = { size: number; sha256: string };

export interface DownloadOptions {
	cache: Pick<Cache, "match" | "put" | "delete"> | null;
	/** True when the bytes are the file that was asked for. */
	check: (bytes: Uint8Array) => boolean | Promise<boolean>;
	/** Gives an attempt up when no byte arrives for this long. */
	stallMs: number;
	/** Stops everything, retry included. */
	signal?: AbortSignal;
	/** Bytes received in the current attempt (back to 0 on the retry). */
	onBytes?: (received: number) => void;
	onRetry?: () => void;
	fetch?: typeof fetch;
}

const hex = (buf: ArrayBuffer) =>
	[...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** The check for a file whose size and SHA-256 are known (size alone where the page has no Web Crypto). */
export function isAsset(facts: AssetFacts) {
	return async (bytes: Uint8Array): Promise<boolean> => {
		if (bytes.byteLength !== facts.size) return false;
		const subtle = globalThis.crypto?.subtle;
		if (!subtle) return true;
		return (
			hex(await subtle.digest("SHA-256", bytes as BufferSource)) ===
			facts.sha256
		);
	};
}

/** The check for a report picture: a WebP or PNG by its first bytes. */
export function isPicture(bytes: Uint8Array): boolean {
	const text = (from: number, to: number) =>
		String.fromCharCode(...bytes.subarray(from, to));
	return (
		(text(0, 4) === "RIFF" && text(8, 12) === "WEBP") || text(1, 4) === "PNG"
	);
}

async function fromCache(
	url: string,
	{ cache, check, onBytes }: DownloadOptions,
): Promise<Uint8Array | undefined> {
	try {
		const hit = await cache?.match(url);
		if (!hit) return undefined;
		const bytes = new Uint8Array(await hit.arrayBuffer());
		if (hit.ok && (await check(bytes))) {
			onBytes?.(bytes.byteLength);
			return bytes;
		}
		await cache?.delete(url);
	} catch {
		// an unreadable cache is no cache
	}
	return undefined;
}

/** All chunks of a body as one array. */
export async function readAll(
	body: ReadableStream<Uint8Array>,
	onChunk?: (received: number) => void,
): Promise<Uint8Array> {
	const reader = body.getReader();
	const chunks: Uint8Array[] = [];
	let received = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value);
		received += value.byteLength;
		onChunk?.(received);
	}
	const out = new Uint8Array(received);
	let offset = 0;
	for (const c of chunks) {
		out.set(c, offset);
		offset += c.byteLength;
	}
	return out;
}

async function fetchOnce(
	url: string,
	mode: RequestCache,
	opts: DownloadOptions,
): Promise<Uint8Array> {
	const abort = new AbortController();
	const stop = () => abort.abort();
	if (opts.signal?.aborted) stop();
	opts.signal?.addEventListener("abort", stop);
	let stalled = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const wait = () => {
		const due = performance.now() + opts.stallMs;
		timer = setTimeout(() => {
			// late: the engine kept this thread busy, and bytes may be waiting behind this timer
			if (performance.now() - due > opts.stallMs / 4) return wait();
			stalled = true;
			stop();
		}, opts.stallMs);
	};
	wait();
	try {
		const res = await (opts.fetch ?? fetch)(url, {
			signal: abort.signal,
			cache: mode,
		});
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		if (!res.body) return new Uint8Array(await res.arrayBuffer());
		return await readAll(res.body as ReadableStream<Uint8Array>, (received) => {
			clearTimeout(timer);
			wait();
			opts.onBytes?.(received);
		});
	} catch (err) {
		const why = stalled
			? `nothing arrived for ${opts.stallMs / 1000} s`
			: err instanceof Error
				? err.message
				: String(err);
		throw new DownloadError(`${url}: ${why}`);
	} finally {
		clearTimeout(timer);
		opts.signal?.removeEventListener("abort", stop);
	}
}

/**
 * The file at `url`: from the cache, else from the network, twice at most. The second attempt goes
 * past the browser's own HTTP cache, which may hold the damaged copy. Only checked bytes are returned
 * and cached; every failure is a `DownloadError`.
 */
export async function download(
	url: string,
	opts: DownloadOptions,
): Promise<Uint8Array> {
	const cached = await fromCache(url, opts);
	if (cached) return cached;
	const attempt = async (mode: RequestCache) => {
		const bytes = await fetchOnce(url, mode, opts);
		if (!(await opts.check(bytes)))
			throw new DownloadError(`${url}: not the expected file`, true);
		return bytes;
	};
	let bytes: Uint8Array;
	try {
		bytes = await attempt("default");
	} catch (err) {
		if (opts.signal?.aborted) throw err;
		opts.onBytes?.(0);
		opts.onRetry?.();
		bytes = await attempt("reload");
	}
	try {
		await opts.cache?.put(
			url,
			new Response(bytes.slice().buffer, {
				headers: { "content-type": "application/octet-stream" },
			}),
		);
	} catch {
		// no room or no cache: the next visit downloads it again
	}
	return bytes;
}

/**
 * Several files side by side, each checked by its facts. `onBytes` gets the bytes received of all of
 * them (a file that starts again counts from 0) out of their total size.
 */
export async function downloadAll(
	files: ReadonlyArray<readonly [url: string, facts: AssetFacts]>,
	opts: Omit<DownloadOptions, "check" | "onBytes">,
	onBytes: (received: number, total: number) => void,
): Promise<Uint8Array[]> {
	const total = files.reduce((sum, [, facts]) => sum + facts.size, 0);
	const received = files.map(() => 0);
	const report = () =>
		onBytes(
			Math.min(
				total,
				received.reduce((a, b) => a + b, 0),
			),
			total,
		);
	report();
	return Promise.all(
		files.map(([url, facts], i) =>
			download(url, {
				...opts,
				check: isAsset(facts),
				onBytes: (n) => {
					received[i] = n;
					report();
				},
			}),
		),
	);
}
