/**
 * R-29: Cloudflare Turnstile, verified by the server before the quota. Only `secret` and `response`
 * go to siteverify (never the IP). The token and siteverify's answer are never logged or echoed.
 */
export const SITEVERIFY_URL =
	"https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const TURNSTILE_ACTION = "report";
export const MAX_TOKEN_LEN = 2048;
export const SITEVERIFY_TIMEOUT_MS = 5000;

export interface TurnstileOptions {
	secret: string;
	siteKey: string;
	/** When set, siteverify's `hostname` must be one of these. */
	hostnames?: string[];
	/** Injectable for tests; default: global fetch. */
	fetch?: typeof fetch;
	/** Default 5000. */
	timeoutMs?: number;
}

export type TurnstileVerdict = "ok" | "captcha" | "unavailable";

/**
 * TURNSTILE_SECRET + TURNSTILE_SITEKEY (+ optional TURNSTILE_HOSTNAMES, comma list).
 * Both unset: off (undefined). One only, or none with NODE_ENV=production: throws.
 */
export function turnstileOptionsFromEnv(
	env: NodeJS.ProcessEnv = process.env,
): TurnstileOptions | undefined {
	const secret = env.TURNSTILE_SECRET?.trim() || undefined;
	const siteKey = env.TURNSTILE_SITEKEY?.trim() || undefined;
	if (secret && siteKey) {
		const hostnames = (env.TURNSTILE_HOSTNAMES ?? "")
			.split(",")
			.map((s) => s.trim().toLowerCase())
			.filter(Boolean);
		if (hostnames.length === 0 && env.NODE_ENV === "production")
			throw new Error(
				"NODE_ENV=production with Turnstile requires TURNSTILE_HOSTNAMES: without it, tokens solved on other sites would pass.",
			);
		return {
			secret,
			siteKey,
			...(hostnames.length ? { hostnames } : {}),
		};
	}
	if (secret || siteKey)
		throw new Error(
			"Turnstile config is incomplete: set both TURNSTILE_SECRET and TURNSTILE_SITEKEY, or neither.",
		);
	if (env.NODE_ENV === "production")
		throw new Error(
			"NODE_ENV=production requires TURNSTILE_SECRET and TURNSTILE_SITEKEY: a public server never runs without the check.",
		);
	return undefined;
}

/** Checks one widget token. Never throws; never carries the token or Cloudflare's answer out. */
export async function verifyTurnstile(
	opts: TurnstileOptions,
	token: unknown,
): Promise<TurnstileVerdict> {
	if (
		typeof token !== "string" ||
		token.length === 0 ||
		token.length > MAX_TOKEN_LEN
	)
		return "captcha";
	const f = opts.fetch ?? fetch;
	const ms = opts.timeoutMs ?? SITEVERIFY_TIMEOUT_MS;
	const ctl = new AbortController();
	let timer: NodeJS.Timeout | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => {
			ctl.abort();
			reject(new Error("timeout"));
		}, ms);
	});
	try {
		const body = await Promise.race([
			(async () => {
				const r = await f(SITEVERIFY_URL, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ secret: opts.secret, response: token }),
					signal: ctl.signal,
				});
				if (!r.ok) throw new Error("status");
				return (await r.json()) as unknown;
			})(),
			timeout,
		]);
		if (typeof body !== "object" || body === null) return "unavailable";
		const b = body as Record<string, unknown>;
		if (b.success !== true || b.action !== TURNSTILE_ACTION) return "captcha";
		if (opts.hostnames) {
			const h = typeof b.hostname === "string" ? b.hostname.toLowerCase() : "";
			if (!opts.hostnames.includes(h)) return "captcha";
		}
		return "ok";
	} catch {
		return "unavailable";
	} finally {
		clearTimeout(timer);
	}
}
