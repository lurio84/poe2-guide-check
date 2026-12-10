import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";
import { GGG_NOTICE } from "../../src/report/render.ts";

// R-24 target tests (written by Claude, 2026-12-10): static checks on the web check page.

const HTML = readFileSync(
	new URL("../../src/web/demo.html", import.meta.url),
	"utf8",
);
const SCRIPT = /<script>([\s\S]*?)<\/script>/.exec(HTML)?.[1] ?? "";
const LINKS = new Set([
	"https://github.com/lurio84/poe2-guide-check",
	"https://lurio84.github.io/poe2-guide-check/",
]);

const CODE = "eNqrVkrOzytJzSvRUcrMS8tXslIqKs1VqgUAWdEHzQ".repeat(3);

type Listener = (e: unknown) => unknown;
/** Runs the page script against a minimal fake DOM and returns the fetch calls it made on submit. */
async function submitWith(apiMeta: string, guide = CODE) {
	const els = new Map<string, Record<string, unknown>>();
	const listeners = new Map<string, Listener>();
	const el = (id: string) => {
		let e = els.get(id);
		if (!e) {
			e = {
				id,
				value: "",
				hidden: false,
				disabled: false,
				textContent: "",
				className: "",
				classList: { toggle() {} },
				closest: () => ({ classList: { toggle() {} } }),
				setAttribute() {},
				focus() {},
				removeAttribute() {},
				addEventListener: (type: string, fn: Listener) =>
					listeners.set(`${id}:${type}`, fn),
			};
			els.set(id, e);
		}
		return e;
	};
	el("guide").value = guide;
	el("mine").value = ` ${CODE.slice(0, 50)}\n${CODE.slice(50)} `;
	el("preset").value = "pinnacle-boss";
	const calls: { url: string; init?: { body?: string } }[] = [];
	const ctx = {
		document: {
			body: { classList: { toggle() {} } },
			getElementById: el,
			querySelector: (sel: string) =>
				sel === 'meta[name="poe2gc-api"]'
					? { getAttribute: () => apiMeta }
					: null,
		},
		window: { scrollTo() {} },
		fetch: async (url: string, init?: { body?: string }) => {
			// R-29 exception: the page's one GET, /api/health (through the API base), is answered here
			// and not counted, so the assertions below stay about the POST
			if (/\/api\/health$/.test(url))
				return new Response(JSON.stringify({ turnstileSiteKey: null }));
			calls.push({ url, init });
			return new Response(JSON.stringify({ job: "j1", position: 1 }), {
				status: 202,
			});
		},
		setTimeout: () => 0,
		clearTimeout() {},
		setInterval: () => 0,
		clearInterval() {},
		Date,
		JSON,
		Object,
		String,
		Number,
		encodeURIComponent,
	};
	runInNewContext(SCRIPT, ctx);
	const submit = listeners.get("form:submit");
	expect(submit, "submit listener").toBeTypeOf("function");
	await submit?.({ preventDefault() {} });
	return calls;
}

describe("[R-24] web check page", () => {
	test("[R-24] carries the exact GGG notice and the two project links", () => {
		expect(HTML).toContain(GGG_NOTICE);
		for (const l of LINKS) expect(HTML).toContain(`href="${l}"`);
	});

	test("[R-24] report iframe is sandboxed with scripts only, filled by srcdoc", () => {
		const frames = HTML.match(/<iframe\b[^>]*>/g) ?? [];
		expect(frames).toHaveLength(1);
		expect(frames[0]).toContain('sandbox="allow-scripts"');
		expect(HTML).not.toMatch(
			/allow-same-origin|allow-top-navigation|allow-popups/,
		);
		expect(SCRIPT).toContain(".srcdoc = html");
	});

	test("[R-24] no external URLs except the two links; no CDN, no storage", () => {
		const urls = HTML.match(/https?:\/\/[^\s"'<>)]+/g) ?? [];
		// R-29 exception: the Turnstile script, loaded only when /api/health gives a site key
		const TURNSTILE_JS =
			"https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
		expect(urls.filter((u) => !LINKS.has(u) && u !== TURNSTILE_JS)).toEqual([]);
		expect(urls.filter((u) => u === TURNSTILE_JS)).toHaveLength(1);
		expect(HTML).not.toMatch(/<link\b(?![^>]*href="data:)/);
		expect(HTML).not.toMatch(/<script\b[^>]*\bsrc=/);
		expect(HTML).not.toMatch(/@import|url\(/);
		expect(SCRIPT).not.toMatch(
			/localStorage|sessionStorage|document\.cookie|history\.|location\./,
		);
	});

	test("[R-24] every request goes through the API base helper", () => {
		expect(HTML).toMatch(/<meta name="poe2gc-api" content="">/);
		const fetches = SCRIPT.match(/\bfetch\(/g) ?? [];
		expect(fetches).toHaveLength(1);
		expect(SCRIPT).toContain("fetch(API + path, init)");
	});

	test("[R-24] meta api base honoured; codes only in the POST body", async () => {
		const remote = await submitWith("https://api.example.test/");
		expect(remote).toHaveLength(1);
		const [c] = remote;
		expect(c?.url).toBe("https://api.example.test/api/report");
		const body = JSON.parse(c?.init?.body ?? "{}");
		expect(body).toEqual({
			guide: CODE,
			mine: CODE,
			preset: "pinnacle-boss",
		});
		expect(c?.url).not.toContain("eNqr");
		const local = await submitWith("");
		expect(local[0]?.url).toBe("/api/report");
	});

	test("[R-24] links and garbage are caught before submit", async () => {
		expect(SCRIPT).toMatch(/pobb\\\.in\|poe\\\.ninja/);
		expect(HTML).toMatch(/id="submit" disabled/);
		expect(await submitWith("", "https://pobb.in/abc")).toEqual([]);
		expect(await submitWith("", "not a code!")).toEqual([]);
	});

	test("[R-24] a message for every API error code", () => {
		for (const code of [
			"bad_code",
			"bad_request",
			"bad_set",
			"unsupported_tree",
			"quota",
			"busy",
			"timeout",
			"too_heavy",
			"internal",
			"not_found",
		])
			expect(SCRIPT).toMatch(new RegExp(`\\b${code}: \\[`));
		expect(SCRIPT).toContain('get("Retry-After")');
	});

	test("[R-24] inputs are labelled and never submitted as a native form", () => {
		for (const id of ["guide", "mine", "preset"])
			expect(HTML).toContain(`<label for="${id}">`);
		expect(HTML).not.toMatch(/<(textarea|select|input)\b[^>]*\bname=/);
		expect(SCRIPT).toContain("e.preventDefault()");
		expect(HTML).toContain("prefers-reduced-motion");
	});
});
