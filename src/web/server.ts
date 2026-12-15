/** R-23: HTTP API over the R-22 job runner. No logging; share codes never leave the request body. */
import { readFileSync } from "node:fs";
import {
	createServer as httpServer,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import { gzipSync } from "node:zlib";
import { DecodeError, decodeShareCode } from "../decode.ts";
import { isPobbinLink } from "../input/resolve.ts";
import { Busy, type JobFailure, JobRunner } from "./jobs.ts";
import { attachJobLog, failureCode } from "./log.ts";
import type { RunComparisonInput } from "./pipeline.ts";
import {
	type Quota,
	type QuotaResult,
	type QuotaTicket,
	requestIp,
} from "./quota.ts";
import { type TurnstileOptions, verifyTurnstile } from "./turnstile.ts";

export const MAX_BODY_BYTES = 256 * 1024;
export const MAX_CODE_LEN = 128 * 1024;
export const DEFAULT_ORIGINS = [
	"https://lurio84.github.io",
	"http://localhost:9180",
	"http://127.0.0.1:9180",
];

const CODE_RE = /^[A-Za-z0-9+/=_-]+$/;
const PRESETS = new Set(["pinnacle-boss", "mapping", "none"]);
const SET_KINDS = new Set(["tree", "skills", "items", "config"]);

export interface ServerOptions {
	runner?: JobRunner;
	allowedOrigins?: string[];
	/** B5 plugs the quota in here. Return false to refuse (429 quota). Default: allow. */
	beforeEnqueue?: (
		req: IncomingMessage,
	) => boolean | undefined | Promise<boolean | undefined>;
	/** R-27: daily quota, checked after validation and before the queue. Default: none. */
	quota?: Quota;
	/**
	 * R-28: one JSON line per finished job (default writer: stdout) and the full health body
	 * (pins, today's global count). Default: off, so the R-23 server stays silent.
	 */
	log?: { write?: (line: string) => void };
	/** R-29: Turnstile check, after validation and before beforeEnqueue and the quota. Default: off. */
	turnstile?: TurnstileOptions;
}

const GENERIC: Record<string, string> = {
	bad_code: "The share code could not be read.",
	bad_request: "The request is not valid.",
	bad_set: "The requested guide set was not found.",
	unsupported_tree: "This build uses an unsupported passive tree version.",
	busy: "The server is busy, try again shortly.",
	timeout: "The comparison took too long and was stopped.",
	too_heavy: "The build needed more memory than the server allows.",
	quota: "Daily limit reached.",
	captcha: "The human check failed. Try again.",
	captcha_unavailable: "The human check is unavailable, try again shortly.",
	not_found: "Not found.",
	method_not_allowed: "Method not allowed.",
	payload_too_large: "Request body too large.",
	unsupported_media_type: "Send application/json.",
	internal: "Something went wrong on the server.",
};

/** R-23: in production an unset WEB_ALLOWED_ORIGINS allows no browser origin at all. */
export function originsFromEnv(env: NodeJS.ProcessEnv = process.env): string[] {
	const v = env.WEB_ALLOWED_ORIGINS;
	if (!v) return env.NODE_ENV === "production" ? [] : DEFAULT_ORIGINS;
	return v
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
}

/** R-24: the check page is self-contained (GGG notice and API base live in the file). */
function loadDemo(): string {
	return readFileSync(new URL("./demo.html", import.meta.url), "utf8");
}

/** R-28: the pinned PoB2 and LuaJIT commits, for /api/health. */
function loadPins(): Record<string, string> | null {
	try {
		const p = JSON.parse(
			readFileSync(new URL("../../pins.json", import.meta.url), "utf8"),
		) as Record<string, { commit?: unknown }>;
		const out: Record<string, string> = {};
		for (const [k, v] of Object.entries(p))
			if (typeof v?.commit === "string") out[k] = v.commit;
		return out;
	} catch {
		return null;
	}
}

/** The Vary already set on the response (Origin for CORS) plus one more token, without duplicates. */
function varyWith(res: ServerResponse, token: string): string {
	const cur = String(res.getHeader("Vary") ?? "")
		.split(",")
		.map((t) => t.trim())
		.filter(Boolean);
	if (!cur.some((t) => t.toLowerCase() === token.toLowerCase()))
		cur.push(token);
	return cur.join(", ");
}

class HttpError extends Error {
	readonly status: number;
	readonly code: string;
	readonly extra: Record<string, unknown>;
	readonly headers: Record<string, string>;
	constructor(
		status: number,
		code: string,
		extra: Record<string, unknown> = {},
		headers: Record<string, string> = {},
	) {
		super(code);
		this.status = status;
		this.code = code;
		this.extra = extra;
		this.headers = headers;
	}
}

const bad = (code = "bad_request") => new HttpError(400, code);

// Bytes drained after a 413 before the socket is dropped: answering while the client is still
// uploading and closing with unread data makes TCP send RST, so the client gets ECONNRESET
// instead of the 413 (reproduced under CPU load, 2026-12-15).
const MAX_DRAIN_BYTES = 4 * 1024 * 1024;

function readBody(req: IncomingMessage): Promise<string> {
	return new Promise((resolve, reject) => {
		let rejected = false;
		const tooBig = () => {
			if (rejected) return;
			rejected = true;
			let drained = 0;
			req.removeAllListeners("data");
			req.on("data", (c: Buffer) => {
				drained += c.length;
				if (drained > MAX_DRAIN_BYTES) req.destroy();
			});
			req.once("end", () => reject(new HttpError(413, "payload_too_large")));
			req.once("close", () => reject(new HttpError(413, "payload_too_large")));
			req.resume();
		};
		const len = Number(req.headers["content-length"]);
		if (len > MAX_BODY_BYTES) {
			tooBig();
			return;
		}
		const chunks: Buffer[] = [];
		let size = 0;
		req.on("data", (c: Buffer) => {
			size += c.length;
			if (size > MAX_BODY_BYTES) {
				chunks.length = 0;
				tooBig();
				return;
			}
			chunks.push(c);
		});
		req.on("end", () => {
			if (!rejected) resolve(Buffer.concat(chunks).toString("utf8"));
		});
		req.on("error", () => reject(bad()));
	});
}

function validate(body: unknown): RunComparisonInput {
	if (typeof body !== "object" || body === null || Array.isArray(body))
		throw bad();
	const b = body as Record<string, unknown>;
	for (const k of Object.keys(b))
		if (!["guide", "mine", "preset", "guideSets", "turnstileToken"].includes(k))
			throw bad();
	const code = (v: unknown): string => {
		if (typeof v !== "string" || v.length === 0 || v.length > MAX_CODE_LEN)
			throw bad();
		if (!CODE_RE.test(v) && !isPobbinLink(v)) throw bad("bad_code");
		return v;
	};
	const guide = code(b.guide);
	const mine = code(b.mine);
	const out: RunComparisonInput = { guide, mine };
	if (b.preset !== undefined) {
		if (typeof b.preset !== "string" || !PRESETS.has(b.preset)) throw bad();
		out.preset = b.preset as RunComparisonInput["preset"];
	}
	if (b.guideSets !== undefined) {
		const g = b.guideSets;
		if (typeof g !== "object" || g === null || Array.isArray(g)) throw bad();
		const entries = Object.entries(g);
		if (entries.length > 4) throw bad();
		for (const [k, v] of entries)
			if (!SET_KINDS.has(k) || typeof v !== "string" || v.length > 64)
				throw bad();
		out.guideSets = Object.fromEntries(entries);
	}
	try {
		// a pobb.in link is fetched and decoded by the pipeline; only plain codes are checked here
		if (!isPobbinLink(guide)) decodeShareCode(guide);
		if (!isPobbinLink(mine)) decodeShareCode(mine);
	} catch (e) {
		if (e instanceof DecodeError) throw bad("bad_code");
		throw e;
	}
	return out;
}

/** Maps a failed job (error class name + message) to a stable HTTP error. */
function failureToError(f: JobFailure): HttpError {
	const { status, code } = failureCode(f);
	return new HttpError(
		status,
		code,
		code === "unsupported_tree" ? { notice: f.message } : {},
	);
}

export function createServer(opts: ServerOptions = {}): Server {
	const runner = opts.runner ?? new JobRunner();
	const origins = new Set(opts.allowedOrigins ?? originsFromEnv());
	const before = opts.beforeEnqueue ?? (() => true);
	const demo = loadDemo();
	const quota = opts.quota;
	const ts = opts.turnstile;
	const pins = opts.log ? loadPins() : undefined;
	if (opts.log) attachJobLog(runner, opts.log.write);
	// R-27: the slot each accepted job took, so a server-side failure can give it back
	const tickets = new Map<string, QuotaTicket>();
	if (quota)
		runner.onFinish((f) => {
			const t = tickets.get(f.job);
			tickets.delete(f.job);
			if (t && f.serverFailure) quota.refund(t);
		});

	function send(
		res: ServerResponse,
		status: number,
		body?: unknown,
		headers: Record<string, string> = {},
	) {
		if (body === undefined) {
			res.writeHead(status, {
				"X-Content-Type-Options": "nosniff",
				...headers,
			});
			res.end();
			return;
		}
		const data = JSON.stringify(body);
		res.writeHead(status, {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			...headers,
		});
		res.end(data);
	}

	function sendError(res: ServerResponse, e: HttpError) {
		send(
			res,
			e.status,
			{
				error: e.code,
				message: GENERIC[e.code] ?? GENERIC.internal,
				...e.extra,
			},
			e.headers,
		);
	}

	/** R-29: a quota refusal as an HTTP error; used before siteverify (peek) and at consume. */
	function quotaError(q: Exclude<QuotaResult, { ok: true }>): HttpError {
		if (q.reason === "no_ip") return bad();
		return new HttpError(
			429,
			"quota",
			{ scope: q.reason, resetAt: q.resetAt },
			{ "Retry-After": String(q.retryAfterSec) },
		);
	}

	async function route(req: IncomingMessage, res: ServerResponse) {
		const url = new URL(req.url ?? "/", "http://x");
		const path = url.pathname;
		const m = req.method ?? "GET";

		if (path === "/" && m === "GET") {
			res.writeHead(200, {
				"Content-Type": "text/html; charset=utf-8",
				"Cache-Control": "no-store",
			});
			res.end(demo);
			return;
		}
		if (path === "/api/health" && m === "GET") {
			const h: Record<string, unknown> = { ok: true, ...runner.stats() };
			h.turnstileSiteKey = ts?.siteKey ?? null;
			if (opts.log) {
				h.pins = pins ?? null;
				h.today = quota ? quota.today() : null;
			}
			send(res, 200, h);
			return;
		}
		if (path === "/api/report") {
			if (m !== "POST") throw new HttpError(405, "method_not_allowed");
			const ct = String(req.headers["content-type"] ?? "").toLowerCase();
			if (!/^application\/json\s*(;|$)/.test(ct))
				throw new HttpError(415, "unsupported_media_type");
			const raw = await readBody(req);
			let parsed: unknown;
			try {
				parsed = JSON.parse(raw);
			} catch {
				throw bad();
			}
			const input = validate(parsed);
			if (ts && quota) {
				// R-29: siteverify is not free for us, so an exhausted quota or a missing IP never reaches it
				const p = quota.peek(requestIp(req));
				if (!p.ok) throw quotaError(p);
			}
			if (ts) {
				const token = (parsed as Record<string, unknown>).turnstileToken;
				const v = await verifyTurnstile(ts, token);
				if (v === "captcha") throw new HttpError(403, "captcha");
				if (v === "unavailable")
					throw new HttpError(
						503,
						"captcha_unavailable",
						{},
						{ "Retry-After": "10" },
					);
			}
			if ((await before(req)) === false) throw new HttpError(429, "quota");
			let ticket: QuotaTicket | undefined;
			if (quota) {
				const q = quota.consume(requestIp(req));
				if (!q.ok) throw quotaError(q);
				ticket = q.ticket;
			}
			try {
				const accepted = runner.submit(input);
				if (ticket) tickets.set(accepted.job, ticket);
				send(res, 202, accepted);
			} catch (e) {
				// busy before start, or any submit failure: the slot was not used
				if (ticket) quota?.refund(ticket);
				if (e instanceof Busy)
					throw new HttpError(503, "busy", {}, { "Retry-After": "30" });
				throw e;
			}
			return;
		}
		const jm = /^\/api\/report\/([A-Za-z0-9_-]{1,64})$/.exec(path);
		if (jm) {
			const id = jm[1] as string;
			if (m === "GET") {
				const st = runner.status(id);
				if (!st || st.state === "cancelled")
					throw new HttpError(404, "not_found");
				if (st.state === "failed")
					throw failureToError(st.failure ?? { name: "Error", message: "" });
				if (st.state === "done") {
					const r = runner.take(id);
					if (!r) throw new HttpError(404, "not_found");
					const h: Record<string, string> = {
						"Content-Type": "text/html; charset=utf-8",
						"Cache-Control": "no-store",
						// R-23: a document that may be a sandboxed download; never script-capable on our origin
						"Content-Security-Policy": "sandbox",
						"X-Content-Type-Options": "nosniff",
						Vary: varyWith(res, "Accept-Encoding"),
					};
					if (/\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""))) {
						h["Content-Encoding"] = "gzip";
						res.writeHead(200, h);
						res.end(gzipSync(r.html));
					} else {
						res.writeHead(200, h);
						res.end(r.html);
					}
					return;
				}
				const body: Record<string, unknown> = {
					state: st.state,
					elapsedMs: st.elapsedMs,
				};
				if (st.position !== undefined) body.position = st.position;
				send(res, 200, body);
				return;
			}
			if (m === "DELETE") {
				if (!runner.cancel(id)) throw new HttpError(404, "not_found");
				send(res, 204);
				return;
			}
			throw new HttpError(405, "method_not_allowed");
		}
		throw new HttpError(404, "not_found");
	}

	return httpServer((req, res) => {
		const origin = req.headers.origin;
		// R-23: every API answer depends on Origin, allowed or not, so caches must key on it
		res.setHeader("Vary", "Origin");
		if (origin && origins.has(origin)) {
			res.setHeader("Access-Control-Allow-Origin", origin);
			res.setHeader("Access-Control-Expose-Headers", "Retry-After");
		}
		if (req.method === "OPTIONS") {
			const h: Record<string, string> = { "Cache-Control": "no-store" };
			if (origin && origins.has(origin)) {
				h["Access-Control-Allow-Methods"] = "GET, POST, DELETE";
				h["Access-Control-Allow-Headers"] = "Content-Type";
				h["Access-Control-Max-Age"] = "600";
			}
			res.writeHead(204, h);
			res.end();
			return;
		}
		route(req, res).catch((e: unknown) => {
			const err = e instanceof HttpError ? e : new HttpError(500, "internal");
			if (res.headersSent) {
				res.end();
				return;
			}
			if (err.status === 413) res.setHeader("Connection", "close");
			sendError(res, err);
		});
	});
}
