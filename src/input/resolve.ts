/** R-25: accept a pobb.in link wherever a PoB2 share code is accepted. */
import { readFileSync } from "node:fs";
import { DecodeError, MAX_CODE_CHARS } from "../decode.ts";

/** Typed so callers that already map DecodeError to a bad-input answer (web 400/422) keep working. */
export class ResolveError extends DecodeError {}

const FETCH_TIMEOUT_MS = 10_000;
/** Longest input URL accepted before any request is made. */
export const MAX_URL_CHARS = 200;
const ONLY_POBBIN =
	"Only pobb.in links are supported; paste the Path of Building code itself for other sites.";
const ID = "[A-Za-z0-9_-]+";
const PATH_RE = new RegExp(`^/(?:u/${ID}/)?${ID}(?:/raw)?/?$`);

let cachedVersion: string | undefined;
function packageVersion(): string {
	if (cachedVersion === undefined) {
		try {
			const pkg = JSON.parse(
				readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
			) as { version?: string };
			cachedVersion = pkg.version ?? "unknown";
		} catch {
			cachedVersion = "unknown";
		}
	}
	return cachedVersion;
}

/** The pobb.in raw URL for a pobb.in link, undefined for text that is not a URL, throws for other URLs. */
function rawUrlFor(text: string): string | undefined {
	if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return undefined;
	if (text.length > MAX_URL_CHARS) throw new ResolveError(ONLY_POBBIN);
	if (text.length > MAX_URL_CHARS) throw new ResolveError(ONLY_POBBIN);
	let url: URL;
	try {
		url = new URL(text);
	} catch {
		throw new ResolveError(ONLY_POBBIN);
	}
	const host = url.hostname.toLowerCase();
	if (
		url.protocol !== "https:" ||
		(host !== "pobb.in" && host !== "www.pobb.in") ||
		url.username ||
		url.password ||
		url.port ||
		!PATH_RE.test(url.pathname) ||
		/^\/(?:u\/[^/]+\/)?raw\/?$/i.test(url.pathname)
	) {
		throw new ResolveError(ONLY_POBBIN);
	}
	const path = url.pathname.replace(/\/raw\/?$/, "").replace(/\/$/, "");
	return `https://pobb.in${path}/raw`;
}

/** True for a link resolveBuildInput accepts (a pobb.in build link); false for anything else, never throws. */
export function isPobbinLink(text: string): boolean {
	try {
		return rawUrlFor(text.trim()) !== undefined;
	} catch {
		return false;
	}
}

async function readCapped(res: Response): Promise<string> {
	const tooBig = () =>
		new ResolveError(
			`The pobb.in build is too large (limit ${MAX_CODE_CHARS / 1024} KiB).`,
		);
	const declared = Number(res.headers.get("content-length"));
	if (declared > MAX_CODE_CHARS + 1024) throw tooBig();
	if (!res.body) {
		const text = await res.text();
		if (text.length > MAX_CODE_CHARS + 1024) throw tooBig();
		return text;
	}
	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > MAX_CODE_CHARS + 1024) {
			await reader.cancel().catch(() => {});
			throw tooBig();
		}
		chunks.push(value);
	}
	return Buffer.concat(chunks).toString("utf8");
}

async function fetchOnce(rawUrl: string): Promise<string> {
	const res = await fetch(rawUrl, {
		headers: {
			"User-Agent": `poe2-guide-check/${packageVersion()} (+https://github.com/lurio84/poe2-guide-check)`,
		},
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		// never follow a redirect: it could lead to another host or an internal address
		redirect: "manual",
	});
	if (res.status >= 300 && res.status < 400) {
		throw new ResolveError(
			"pobb.in answered with a redirect, which is not followed. Paste the code instead.",
		);
	}
	if (res.status === 404) {
		throw new ResolveError(
			"pobb.in has no build at that link (404). Check the link.",
		);
	}
	if (!res.ok) {
		throw new ResolveError(`pobb.in answered with an error (${res.status}).`);
	}
	return readCapped(res);
}

/**
 * Plain text passes through unchanged. A pobb.in link is fetched (one request, one retry
 * only on a network error) and its body, the share code, is returned. Never echoes the code.
 */
export async function resolveBuildInput(text: string): Promise<string> {
	const trimmed = text.trim();
	const rawUrl = rawUrlFor(trimmed);
	if (rawUrl === undefined) return text;
	for (let attempt = 0; ; attempt++) {
		try {
			return await fetchOnce(rawUrl);
		} catch (err) {
			if (err instanceof ResolveError) throw err;
			const timedOut =
				err instanceof Error &&
				(err.name === "TimeoutError" || err.name === "AbortError");
			if (timedOut) {
				throw new ResolveError(
					"pobb.in did not answer within 10 seconds. Try again later or paste the code.",
				);
			}
			if (attempt === 1) {
				throw new ResolveError(
					"Could not reach pobb.in. Check your connection or paste the code.",
				);
			}
		}
	}
}
