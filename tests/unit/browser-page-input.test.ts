import { existsSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
	MAX_CODE_CHARS,
	MAX_DECODED_BYTES,
} from "../../browser/worker/shims/decode.ts";

// R-38 (spec/R-38.md): what the page does with pasted text, the time limit of a run and the texts of
// its cards. The pure functions are read from the page's own script; clicks: app-flow.mjs.

const page = readFileSync(
	new URL("../../browser/page/index.html", import.meta.url),
	"utf8",
);
const block = (name: string) => {
	const m = new RegExp(
		`${name}:start[^\\n]*\\n([\\s\\S]*?)// ${name}:end`,
	).exec(page);
	if (!m) throw new Error(`page block ${name} not found`);
	return m[1];
};

describe("R-38 pasting over an old code", () => {
	const isWholeInput = new Function(
		`${block("BUILD-FILE-HELPERS")}${block("PASTE")}\nreturn isWholeInput;`,
	)() as (text: string) => boolean;

	test("[R-38] a whole code, a link or a .build text replaces what the box holds", () => {
		for (const rel of ["F4/guide.txt", "F6/user.txt"])
			expect(
				isWholeInput(readFileSync(`tests/fixtures/${rel}`, "utf8")),
				rel,
			).toBe(true);
		expect(isWholeInput(` ${"eJw".padEnd(80, "x\n")} `)).toBe(true);
		expect(isWholeInput(`"${"eJw".padEnd(80, "x")}"`)).toBe(true);
		expect(isWholeInput("https://pobb.in/abc123")).toBe(true);
		expect(isWholeInput("pobb.in/abc123")).toBe(true);
		expect(isWholeInput('{"version":1,"name":"x"}')).toBe(true);
	});

	test("[R-38] a piece of a code is still added to what is there", () => {
		expect(isWholeInput("eNrtfWtz2ziy6OfR")).toBe(false);
		expect(isWholeInput("x".repeat(500))).toBe(false);
		expect(isWholeInput("Level 90 Witch")).toBe(false);
		expect(isWholeInput("")).toBe(false);
	});
});

describe("R-38 limits", () => {
	type Clock = { at: number; used: number };
	const { spend, RUN_LIMIT_MS } = new Function(
		`${block("RUN-LIMIT")}\nreturn { spend, RUN_LIMIT_MS };`,
	)() as {
		spend: (c: Clock, now: number, downloading: boolean) => Clock;
		RUN_LIMIT_MS: number;
	};
	/** Time used after ticks at the given moments (s). */
	const usedAfter = (ticks: number[], downloading = false) =>
		ticks.reduce<Clock>((c, t) => spend(c, t * 1000, downloading), {
			at: 0,
			used: 0,
		}).used / 1000;

	test("[R-38] a run is stopped after ten minutes of its own time", () => {
		expect(RUN_LIMIT_MS).toBe(600_000);
		expect(usedAfter(Array.from({ length: 600 }, (_, i) => i + 1))).toBe(600);
	});

	test("[R-38] a PC that slept and a slow download do not use it up", () => {
		expect(usedAfter([1, 2, 3 * 3600])).toBe(92);
		// a hidden tab ticks once a minute: that time does count
		expect(usedAfter([60, 120, 180])).toBe(180);
		expect(usedAfter([60, 120, 180], true)).toBe(0);
		// a clock set back gives no negative time
		expect(usedAfter([10, 5])).toBe(10);
	});

	test("[R-38] the page and the engine refuse a code at the same size", () => {
		const num = (name: string) =>
			new Function(
				`return ${new RegExp(`const ${name} = ([\\d* ]+);`).exec(page)?.[1]}`,
			)();
		expect(num("MAX_CODE")).toBe(MAX_CODE_CHARS);
		expect(num("MAX_UNPACKED")).toBe(MAX_DECODED_BYTES);
	});
});

describe("R-38 what the cards say", () => {
	const MSG = new Function(
		`${/const REPO = [\s\S]*?\n {2}\};/.exec(page)?.[0]}\nreturn MSG;`,
	)() as Record<string, [string, string, string]>;

	test("[R-38] every kind of failure has a card and a counted name", () => {
		const kinds = JSON.parse(
			/const FAIL_KINDS = (\[[^\]]*\])/.exec(page)?.[1] ?? "[]",
		) as string[];
		for (const code of [
			"bad_code",
			"too_heavy",
			"timeout",
			"download",
			"download_damaged",
			"offline",
			"unsupported_build_file",
			"unsupported_browser",
			"internal",
		]) {
			expect(MSG[code]?.filter(Boolean), code).toHaveLength(3);
			expect(kinds, code).toContain(code);
		}
	});

	test("[R-38] a card that sends the player somewhere links there", () => {
		expect(MSG.internal?.[2]).toContain("issues/new?template=bug.yml");
		expect(MSG.timeout?.[2]).toContain("/releases/latest");
		expect(MSG.mobile?.[2]).toContain("report-sample.html");
		for (const card of Object.values(MSG))
			expect(card.join(" ").replace(/\[[^\]]+\]\([^)]+\)/g, "")).not.toMatch(
				/GitHub|https?:/,
			);
	});

	test("[R-38] a link never takes the place of the page, which holds both codes", () => {
		const links = page
			.replace(/<noscript>[\s\S]*?<\/noscript>/g, "")
			.match(/<a [^>]*>/g)
			?.filter((a) => !a.includes('class="brand"')); // same page: its click is handled there
		expect(links?.length).toBeGreaterThan(5);
		for (const a of links ?? [])
			expect(a).toMatch(/ target="_blank" rel="noopener( noreferrer)?"/);
	});

	test("[R-38] the page names the tests that read its script by files that exist", () => {
		const named = [...page.matchAll(/read by (tests\/unit\/[\w.-]+)/g)];
		expect(named.length).toBeGreaterThan(3);
		for (const [, file] of named)
			expect(existsSync(new URL(`../../${file}`, import.meta.url)), file).toBe(
				true,
			);
	});

	test("[R-38] one heading of the first level in each view", () => {
		for (const id of ["form-view", "wait-view", "result-view"]) {
			const view = new RegExp(`id="${id}"[\\s\\S]*?</section>`).exec(page)?.[0];
			expect(view?.match(/<h1[ >]/g), id).toHaveLength(1);
		}
	});
});

describe("R-38 what a code box takes", () => {
	const code = `eNr${"x".repeat(80)}`;
	/** The page's own check() of a box holding `value`, with a code that unpacks. */
	const check = (value: string) =>
		new Function(
			`${block("BUILD-FILE-HELPERS")}
			const guideErr = "", guideFile = null, FIELD = { mine: "your character's" };
			const CODE = ${/const CODE = (.+);/.exec(page)?.[1]};
			const $ = () => ({ value: ${JSON.stringify(value)} });
			const deepCheck = () => "ok", cap = (t) => t;
			${/ {2}function check\(id\) \{[\s\S]*?\n {2}\}\r?\n/.exec(page)?.[0]}
			return check("mine");`,
		)() as [boolean, string, string, string?];

	test("[R-38] quotes around a pasted code are removed from the box", () => {
		const withoutQuotes = new Function(
			`${block("BUILD-FILE-HELPERS")}\nreturn withoutQuotes;`,
		)() as (text: string) => string;
		for (const pasted of [`"${code}"`, `'${code}'`, ` “${code}” \n`])
			expect(withoutQuotes(pasted), pasted).toBe(code);
		for (const typed of ['"hello"', "", '{"name":"x"}', ` ${code} `])
			expect(withoutQuotes(typed)).toBe(typed);
		// the box is rewritten as it is typed into or pasted into
		expect(page).toContain("const bare = withoutQuotes(el.value);");
		// and a code loaded from a file
		expect(page).toContain("withoutQuotes(text).slice(0, MAX_CODE + 1)");
	});

	test("[R-38] words with spaces are not a code that was cut short", () => {
		for (const text of ["hello my build", "the build of my friend ".repeat(5)])
			expect(check(text)[3], text).toBe("not-a-code");
		// a real code wrapped by a chat, and one cut short, are read as before
		expect(check(`${code.slice(0, 40)}\n ${code.slice(40)}`)[0]).toBe(true);
		expect(check("eNrtfWtz2ziy6OfR")[3]).toBe("cut");
	});
});
