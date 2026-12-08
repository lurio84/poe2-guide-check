import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// Static guard: features-status.json is written only by `npm run flip` but is not a protected path,
// so a hand edit could mark an ID passing. This cross-checks it against the test sources (no engine).

type Found = {
	kind: "describe" | "test";
	mods: string[];
	title: string;
	start: number;
	end: number;
};
type Title = { fullName: string; title: string; mods: string[] };

// Modifiers whose parens are arguments, followed by a second call carrying the title.
const ARG_MODS = new Set(["each", "for", "skipIf", "runIf"]);

function walk(dir: string): string[] {
	return readdirSync(dir).flatMap((n) => {
		const p = join(dir, n);
		return statSync(p).isDirectory()
			? walk(p)
			: p.endsWith(".test.ts")
				? [p]
				: [];
	});
}

const TITLE = /^\(\s*(?<q>["'`])((?:\x5c[\s\S]|(?!\k<q>)[^\x5c])*)\k<q>/;

// Index just past the comment starting at s[i], or i if none starts there.
function skipComment(s: string, i: number): number {
	if (s[i] !== "/") return i;
	const close = s[i + 1] === "/" ? "\n" : s[i + 1] === "*" ? "*/" : "";
	if (!close) return i;
	const e = s.indexOf(close, i + 2);
	if (e < 0) return s.length;
	return close === "\n" ? e : e + 2;
}

// Index just past the string starting at s[i], or i if none starts there.
function skipString(s: string, i: number): number {
	const c = s[i];
	if (c !== '"' && c !== "'" && c !== "`") return i;
	let j = i + 1;
	while (j < s.length && s[j] !== c)
		j += s[j] === String.fromCharCode(92) ? 2 : 1;
	return j + 1;
}

// Index just past the paren group opening at s[i].
function skipParens(s: string, i: number): number {
	let depth = 0;
	let j = i;
	while (j < s.length) {
		const k = skipString(s, skipComment(s, j));
		if (k !== j) {
			j = k;
			continue;
		}
		if (s[j] === "(") depth++;
		else if (s[j] === ")" && --depth === 0) return j + 1;
		j++;
	}
	return s.length;
}

// Parses `.mod(args)...` after describe/test/it; returns modifiers and the index of the title paren (-1 if none).
function parseChain(
	src: string,
	from: number,
): { mods: string[]; paren: number } {
	const mods: string[] = [];
	let i = from;
	while (src[i] === ".") {
		const name = /^\.(\w+)/.exec(src.slice(i));
		if (!name) break;
		const mod = name[1] ?? "";
		mods.push(mod);
		i += name[0].length;
		if (src[i] !== "(") continue;
		if (!ARG_MODS.has(mod)) return { mods, paren: i };
		i = skipParens(src, i);
	}
	return { mods, paren: src[i] === "(" ? i : -1 };
}

function scan(src: string): Found[] {
	const out: Found[] = [];
	const head = /(?<![\w.$])(describe|test|it)(?=[.(])/g;
	for (let m = head.exec(src); m; m = head.exec(src)) {
		const { mods, paren } = parseChain(src, m.index + (m[1] ?? "").length);
		const t = paren < 0 ? null : TITLE.exec(src.slice(paren));
		if (!t) continue;
		out.push({
			kind: m[1] === "describe" ? "describe" : "test",
			mods,
			title: t[2] ?? "",
			start: m.index,
			end: skipParens(src, paren),
		});
	}
	return out;
}

// Every test with its title plus the titles of the describes enclosing it (flip-status.mjs reads IDs
// from vitest's fullName, which is that same chain).
function collect(): Title[] {
	const titles: Title[] = [];
	for (const f of walk("tests")) {
		const found = scan(readFileSync(f, "utf8"));
		for (const t of found.filter((x) => x.kind === "test")) {
			const parents = found.filter(
				(d) => d.kind === "describe" && d.start < t.start && t.end <= d.end,
			);
			titles.push({
				fullName: [...parents.map((d) => d.title), t.title].join(" "),
				title: t.title,
				mods: [...parents.flatMap((d) => d.mods), ...t.mods],
			});
		}
	}
	return titles;
}

const idsIn = (s: string) =>
	[...s.matchAll(/\[(R-\d{2}[a-z]?)\]/g)].map((m) => m[1]);

test("features-status.json agrees with the test sources", () => {
	const featureIds: string[] = JSON.parse(
		readFileSync("features.json", "utf8"),
	).ids;
	const status: Record<string, { passes: boolean }> = JSON.parse(
		readFileSync("features-status.json", "utf8"),
	);
	const titles = collect();
	expect(titles.length, "scanner found no tests").toBeGreaterThan(20);

	expect(Object.keys(status).sort()).toEqual([...featureIds].sort());

	const problems: string[] = [];
	for (const [id, { passes }] of Object.entries(status)) {
		if (!passes) continue;
		const mine = titles.filter((t) => idsIn(t.fullName).includes(id));
		if (mine.length === 0)
			problems.push(`${id}: passes but no test title has [${id}]`);
		for (const t of mine) {
			const bad = t.mods.filter((m) => ["todo", "skip", "fails"].includes(m));
			if (bad.length > 0)
				problems.push(`${id}: passes but "${t.fullName}" is .${bad.join(".")}`);
		}
		// SPEC R-06 asks for 100 cycles: flip requires a restore test whose title carries "100x" at run
		// time. The title interpolates ${CYCLES}, so statically accept either that or a literal 100x.
		if (
			id === "R-06" &&
			!mine.some((t) => /\$\{CYCLES\}x|\b100x\b/.test(t.title))
		)
			problems.push(
				"R-06: passes but no restore test title carries the cycle count (Nx)",
			);
	}
	expect(problems).toEqual([]);
});
