import { afterAll, describe, expect, test } from "vitest";
import type { PresetName } from "../../src/config/presets.ts";
import { NO_ART } from "../../src/report/art.ts";
import { buildFullReport, renderMarkdown } from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";
import { fixtureReport, shutdownReportHost } from "./_reports.ts";

// R-11-verdict-html (spec/R-11.md). Target test written by Claude before the implementation:
// `test.fails` until the integrator removes `.fails`.

type Entry = { key: string; name: string };
type Full = {
	topDifferences: Entry[];
	keepYours: Entry[];
	configChecks: Entry[];
};

// biome-ignore lint/suspicious/noExplicitAny: module shape checked by the tests
const html = (): Promise<any> => import("../../src/report/html.ts");

const version: VersionCheck = {
	tree: { guide: "0_4", user: "0_4", same: true },
	target: { guide: "0_4", user: "0_4", same: true },
	ok: true,
	warnings: [],
};

const decode = (s: string) =>
	s
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;|&apos;/g, "'")
		.replace(/&amp;/g, "&");
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const visible = (h: string) =>
	norm(
		decode(
			h
				.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")
				.replace(/<\/?(code|strong|em|b|i|span)(?=[\s>])[^>]*>/gi, "")
				.replace(/<[^>]+>/g, " "),
		),
	);

/** Body without script/style/template, so data-key matches only real markup. */
const body = (h: string) =>
	h.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ");

function keysIn(h: string): string[] {
	return [...h.matchAll(/data-key="([^"]*)"/g)].map((m) => decode(m[1] ?? ""));
}

function listHtml(h: string, name: string): string | null {
	const start = h.indexOf(`data-list="${name}"`);
	if (start === -1) return null;
	const next = h.slice(start + 1).search(/data-list="|<details\b|<footer\b/);
	return next === -1 ? h.slice(start) : h.slice(start, start + 1 + next);
}

/** Card HTML: from its data-key to the next data-key (or the end of its list). */
function cardHtml(scope: string, key: string): string {
	const marker = `data-key="`;
	const all = [...scope.matchAll(/data-key="([^"]*)"/g)];
	const i = all.findIndex((m) => decode(m[1] ?? "") === key);
	if (i === -1) return "";
	const from = all[i]?.index ?? 0;
	const to = all[i + 1]?.index ?? scope.length;
	return `<x ${marker}${scope.slice(from + marker.length, to)}`;
}

/** Verdict text (the Markdown verdict line without "   - ") per entry, in section order. */
function sectionVerdicts(md: string, heading: string): string[] {
	const start = md.indexOf(`\n${heading}\n`);
	if (start === -1) return [];
	const rest = md.slice(start + heading.length + 2);
	const end = rest.search(/\n##? |\n### /);
	const sec = end === -1 ? rest : rest.slice(0, end);
	return sec
		.split("\n")
		.filter((l) => l.startsWith("   - Verdict: "))
		.map((l) => l.slice(5));
}

const CASES: [string, "F4" | "F5" | "F6" | "F7", PresetName | undefined][] = [
	["F4 pinnacle-boss", "F4", "pinnacle-boss"],
	["F5 none", "F5", undefined],
	["F6 pinnacle-boss", "F6", "pinnacle-boss"],
	["F7 pinnacle-boss", "F7", "pinnacle-boss"],
];

afterAll(async () => {
	await shutdownReportHost();
});

describe("R-11-verdict-html", () => {
	test.each(CASES)(
		"[R-11] %s: cards, groups, verdict text",
		async (_l, id, preset) => {
			const full = buildFullReport(await fixtureReport(id, preset), version);
			const f = full as unknown as Full;
			const { renderHtml } = await html();
			const page = body(renderHtml(full, NO_ART) as string);
			const md = renderMarkdown(full);

			// top cards: data-key in topDifferences order, before any new group
			const firstGroup = page.search(/data-list="/);
			const topScope = firstGroup === -1 ? page : page.slice(0, firstGroup);
			const topKeys = [
				...topScope.matchAll(/<article\b[^>]*class="top\b[^"]*"[^>]*>/g),
			].map((m) => decode(/data-key="([^"]*)"/.exec(m[0])?.[1] ?? ""));
			expect(topKeys).toEqual(f.topDifferences.map((x) => x.key));

			const groups: [string, Entry[]][] = [
				["keep-yours", f.keepYours],
				["config", f.configChecks],
			];
			for (const [name, list] of groups) {
				const scope = listHtml(page, name);
				if (list.length === 0) {
					expect(scope, name).toBeNull();
					continue;
				}
				expect(scope, name).not.toBeNull();
				expect(keysIn(scope as string), name).toEqual(list.map((x) => x.key));
				if (name === "keep-yours")
					expect(page.indexOf('data-list="keep-yours"')).toBeLessThan(
						page.indexOf('data-list="config"') === -1
							? Number.POSITIVE_INFINITY
							: page.indexOf('data-list="config"'),
					);
			}

			// each card's visible text carries its own verdict text (matched by position in its section)
			const withVerdict: [string, Entry[], string][] = [
				[topScope, f.topDifferences, "### Top differences"],
				[
					listHtml(page, "keep-yours") ?? "",
					f.keepYours,
					"### Yours is better (keep it)",
				],
				[
					listHtml(page, "config") ?? "",
					f.configChecks,
					"### Check your PoB config",
				],
			];
			for (const [scope, list, heading] of withVerdict) {
				const vs = sectionVerdicts(md, heading);
				expect(vs.length, heading).toBe(list.length);
				list.forEach((x, i) => {
					const text = visible(cardHtml(scope, x.key));
					expect(text, x.key).toContain(norm(vs[i] ?? "<none>"));
				});
			}
		},
	);
});
