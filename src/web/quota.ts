/**
 * R-27: daily quota for the web API. Counts live only in memory. A client is the HMAC-SHA256 of its
 * IP (IPv6 cut to /64) under a random secret that is replaced at 00:00 UTC, so yesterday's keys can
 * no longer be tied to an IP. The IP itself is never stored.
 */
import { createHmac, randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { isIP } from "node:net";

const DAY_MS = 86_400_000;

export interface QuotaOptions {
	/** Accepted jobs per client per UTC day. Default 3. */
	perClient?: number;
	/** Accepted jobs per UTC day for the whole server. Default 200. */
	global?: number;
	/**
	 * Without a usable CF-Connecting-IP header: "reject" answers 400 (production),
	 * "local" counts the request under one fixed key (local demo). Default "reject".
	 */
	missingIp?: "reject" | "local";
	/** Injectable clock (ms since epoch). */
	now?: () => number;
	/** Injectable secret source; called once per UTC day. */
	secret?: () => Buffer;
}

/** A consumed slot; refunding it after its day ended does nothing. */
export interface QuotaTicket {
	readonly day: number;
	readonly key: string;
}

export type QuotaResult =
	| { ok: true; ticket: QuotaTicket }
	| {
			ok: false;
			reason: "client" | "global";
			/** Next 00:00 UTC, ISO 8601. */
			resetAt: string;
			/** Whole seconds until then (at least 1). */
			retryAfterSec: number;
	  }
	| { ok: false; reason: "no_ip" };

/** Numbers from the environment: WEB_QUOTA_PER_CLIENT, WEB_QUOTA_GLOBAL, WEB_MISSING_IP (reject|local). */
export function quotaOptionsFromEnv(
	env: NodeJS.ProcessEnv = process.env,
): QuotaOptions {
	const num = (v: string | undefined, d: number) => {
		const n = Number(v);
		return v !== undefined && v !== "" && Number.isInteger(n) && n >= 0 ? n : d;
	};
	const production = env.NODE_ENV === "production";
	const m = env.WEB_MISSING_IP;
	return {
		perClient: num(env.WEB_QUOTA_PER_CLIENT, 3),
		global: num(env.WEB_QUOTA_GLOBAL, 200),
		missingIp:
			m === "reject" || m === "local" ? m : production ? "reject" : "local",
	};
}

/** Expands an IPv6 address to 8 groups; undefined if it is not one. */
function ipv6Groups(ip: string): number[] | undefined {
	let s = ip;
	let tail: number[] = [];
	const v4 = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
	if (v4) {
		const [a, b, c, d] = v4.slice(2).map(Number) as [
			number,
			number,
			number,
			number,
		];
		tail = [(a << 8) | b, (c << 8) | d];
		const head = v4[1] as string;
		// keep a "::" that ends the head; drop the single ":" that joins it to the IPv4 part
		s = head.endsWith("::") ? head : head.slice(0, -1);
	}
	const want = 8 - tail.length;
	const halves = s.split("::");
	if (halves.length > 2) return undefined;
	const parse = (h: string) =>
		h === "" ? [] : h.split(":").map((g) => Number.parseInt(g, 16));
	let groups: number[];
	if (halves.length === 2) {
		const a = parse(halves[0] as string);
		const b = parse(halves[1] as string);
		const fill = want - a.length - b.length;
		if (fill < 0) return undefined;
		groups = [...a, ...new Array<number>(fill).fill(0), ...b];
	} else groups = parse(s);
	groups = [...groups, ...tail];
	if (groups.length !== 8 || groups.some((g) => !(g >= 0 && g <= 0xffff)))
		return undefined;
	return groups;
}

/** The string a client is keyed by: an IPv4 address, or an IPv6 /64 prefix. Undefined if not an IP. */
export function clientId(raw: string | undefined): string | undefined {
	if (raw === undefined) return undefined;
	const ip = raw.trim().replace(/%.*$/, "");
	const kind = isIP(ip);
	if (kind === 4) return ip;
	if (kind !== 6) return undefined;
	const g = ipv6Groups(ip);
	if (!g) return undefined;
	// IPv4-mapped (::ffff:a.b.c.d) is the IPv4 client itself
	if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff)
		return [
			(g[6] as number) >> 8,
			(g[6] as number) & 255,
			(g[7] as number) >> 8,
			(g[7] as number) & 255,
		].join(".");
	return `${g
		.slice(0, 4)
		.map((x) => x.toString(16))
		.join(":")}::/64`;
}

/**
 * The client IP, from CF-Connecting-IP only. Trusted only because the origin publishes no port and
 * the Cloudflare tunnel is the only way in; X-Forwarded-For and the socket address are ignored.
 */
export function requestIp(req: IncomingMessage): string | undefined {
	const h = req.headers["cf-connecting-ip"];
	return typeof h === "string" ? h : undefined;
}

export class Quota {
	readonly perClient: number;
	readonly global: number;
	private readonly missingIp: "reject" | "local";
	private readonly now: () => number;
	private readonly newSecret: () => Buffer;
	private day = Number.NaN;
	private secret: Buffer = Buffer.alloc(0);
	private counts = new Map<string, number>();
	private total = 0;
	/** Clients that already used their one refund today. */
	private refunded = new Set<string>();

	constructor(opts: QuotaOptions = {}) {
		this.perClient = opts.perClient ?? 3;
		this.global = opts.global ?? 200;
		this.missingIp = opts.missingIp ?? "reject";
		this.now = opts.now ?? Date.now;
		this.newSecret = opts.secret ?? (() => randomBytes(32));
		this.rotate();
	}

	/** Replaces the secret and clears every count when the UTC day changed. Called by every method. */
	rotate(): void {
		const d = Math.floor(this.now() / DAY_MS);
		if (d === this.day) return;
		this.day = d;
		this.secret = this.newSecret();
		this.counts = new Map();
		this.total = 0;
		this.refunded = new Set();
	}

	/** Next 00:00 UTC, ISO 8601. */
	resetAt(): string {
		this.rotate();
		return new Date((this.day + 1) * DAY_MS).toISOString();
	}

	/** Accepted jobs today, all clients. */
	today(): number {
		this.rotate();
		return this.total;
	}

	/** The HMAC key for a client IP today; exported for tests (old keys must not repeat). */
	keyFor(ip: string | undefined): string | undefined {
		this.rotate();
		const id = clientId(ip);
		if (id === undefined)
			return this.missingIp === "local" ? "local" : undefined;
		return createHmac("sha256", this.secret).update(id).digest("base64url");
	}

	/** Like consume, but takes nothing: whether a slot is free right now (R-29, before siteverify). */
	peek(ip: string | undefined): QuotaResult {
		const key = this.keyFor(ip);
		if (key === undefined) return { ok: false, reason: "no_ip" };
		if (this.total >= this.global) return this.refused("global");
		if ((this.counts.get(key) ?? 0) >= this.perClient)
			return this.refused("client");
		return { ok: true, ticket: { day: this.day, key } };
	}

	/** Takes one slot for this IP, or says why not. */
	consume(ip: string | undefined): QuotaResult {
		const key = this.keyFor(ip);
		if (key === undefined) return { ok: false, reason: "no_ip" };
		if (this.total >= this.global) return this.refused("global");
		const n = this.counts.get(key) ?? 0;
		if (n >= this.perClient) return this.refused("client");
		this.counts.set(key, n + 1);
		this.total++;
		return { ok: true, ticket: { day: this.day, key } };
	}

	private refused(reason: "client" | "global"): QuotaResult {
		const end = (this.day + 1) * DAY_MS;
		return {
			ok: false,
			reason,
			resetAt: new Date(end).toISOString(),
			retryAfterSec: Math.max(1, Math.ceil((end - this.now()) / 1000)),
		};
	}

	/**
	 * Gives a slot back (server-side failure), at most once per client per UTC day; the global count
	 * is refunded under the same cap. A ticket from an earlier day is ignored.
	 */
	refund(t: QuotaTicket): void {
		this.rotate();
		if (t.day !== this.day) return;
		if (this.refunded.has(t.key)) return;
		const n = this.counts.get(t.key) ?? 0;
		if (n <= 0) return;
		this.refunded.add(t.key);
		if (n === 1) this.counts.delete(t.key);
		else this.counts.set(t.key, n - 1);
		this.total = Math.max(0, this.total - 1);
	}
}
