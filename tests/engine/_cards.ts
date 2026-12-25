// Card readers for the report tests: one headline card as the player sees it, in Markdown and in HTML.
import { NO_ART } from "../../src/report/art.ts";
import { renderHtml } from "../../src/report/html.ts";
import {
	buildFullReport,
	type FullReport,
	type RankedDifference,
	renderMarkdown,
} from "../../src/report/render.ts";
import type { VersionCheck } from "../../src/version.ts";

export const CLEAN_VERSION: VersionCheck = {
	tree: { guide: "1_0", user: "1_0", same: true },
	target: { guide: "1_0", user: "1_0", same: true },
	ok: true,
	warnings: [],
};

export type Card = {
	entry: RankedDifference;
	/** Markdown lines of the card, title first, without indentation. */
	md: string[];
	/** Visible text of the HTML card, one space between words. */
	html: string;
};
export type Rendered = {
	full: FullReport;
	md: string;
	/** Whole page with entities decoded: the tooltips are printed by the page script from data inside it. */
	page: string;
	card: (key: string) => Card;
	/** The headline card with this title. */
	titled: (title: string) => Card;
};

const decode = (s: string) =>
	s
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;|&apos;/g, "'")
		.replace(/&amp;/g, "&");

const visible = (h: string) =>
	decode(
		h
			.replace(/<\/?(code|strong|em|b|i|span)(?=[\s>])[^>]*>/gi, "")
			.replace(/<[^>]+>/g, " "),
	)
		.replace(/\s+/g, " ")
		.trim();

function mdCard(md: string, heading: string, index: number): string[] {
	const lines = md.split("\n");
	const from = lines.indexOf(heading);
	if (from === -1) throw new Error(`no "${heading}" section`);
	const start = lines.findIndex(
		(l, i) => i > from && l.startsWith(`${index + 1}. `),
	);
	if (start === -1) throw new Error(`no card ${index + 1} in "${heading}"`);
	const out = [(lines[start] as string).replace(/^\d+\. /, "")];
	for (const l of lines.slice(start + 1)) {
		if (!l.startsWith("   ")) break;
		out.push(l.trim().replace(/^- /, ""));
	}
	return out;
}

function htmlCard(page: string, key: string): string {
	const body = page.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ");
	const card = [...body.matchAll(/<article\b[\s\S]*?<\/article>/g)]
		.map((m) => m[0])
		.find((a) => decode(/data-key="([^"]*)"/.exec(a)?.[1] ?? "") === key);
	if (!card) throw new Error(`no HTML card for ${key}`);
	return visible(card);
}

/** Renders a compare report the way the CLI and the browser app do. */
export function render(
	compare: Parameters<typeof buildFullReport>[0],
): Rendered {
	const full = buildFullReport(compare, CLEAN_VERSION);
	const md = renderMarkdown(full);
	const html = renderHtml(full, NO_ART);
	const lists: [string, readonly RankedDifference[]][] = [
		["### Top differences", full.topDifferences],
		["### Yours is better (keep it)", full.keepYours ?? []],
		["### No verdict (something is not counted)", full.noVerdict ?? []],
		["### Conditions and PoB settings", full.configChecks ?? []],
	];
	const cards = lists.flatMap(([heading, list]) =>
		list.map((entry, i) => ({ entry, md: mdCard(md, heading, i) })),
	);
	const find = (what: string, is: (c: (typeof cards)[number]) => boolean) => {
		const c = cards.find(is);
		if (!c) throw new Error(`${what} is not a headline card`);
		return { ...c, html: htmlCard(html, c.entry.key) };
	};
	return {
		full,
		md,
		page: decode(html.replace(/<style\b[\s\S]*?<\/style>/gi, " ")),
		card: (key) => find(key, (c) => c.entry.key === key),
		titled: (title) => find(title, (c) => c.md[0] === title),
	};
}

/** The value of a `Label: value` card line ("" when the card has no such line). */
export const field = (card: Card, label: string): string =>
	card.md.find((l) => l.startsWith(`${label}: `))?.slice(label.length + 2) ??
	"";

/** The card's `Mod:` lines, without the label. */
export const mods = (card: Card): string[] =>
	card.md.filter((l) => l.startsWith("Mod: ")).map((l) => l.slice(5));

/** Card lines that are neither the title nor one of the fixed fields nor the raw flags: the card's own remarks. */
export const remarks = (card: Card): string[] =>
	card.md
		.slice(1)
		.filter((l) => !/^(Guide|You|On your build|Mod|Flags): /.test(l));

/** HTML card text before its flag chips. */
export const htmlBeforeFlags = (card: Card): string =>
	card.html.split("Flags:")[0] ?? "";

/** R-11-usable: what the player gains now; a change with something unmet counts with its usable level, or 0. */
export function gainNow(e: {
	dpsPercent: number;
	ehpPercent: number;
	needs?: unknown[];
	usableNow?: { dpsPct: number; ehpPct: number };
}): number {
	const dominant = (d: number, h: number) =>
		Math.abs(d) > Math.abs(h) ? d : h;
	if (!e.needs) return dominant(e.dpsPercent, e.ehpPercent);
	const now = e.usableNow;
	return now ? Math.max(0, dominant(now.dpsPct, now.ehpPct)) : 0;
}

/** R-11-usable: the three best adopt entries the player can make now, then the others in ranked order. */
export function topCards<T extends Parameters<typeof gainNow>[0]>(
	adopt: readonly T[],
): T[] {
	const usable = adopt.filter((e) => gainNow(e) >= 0.5);
	return [
		...usable.toSorted((a, b) => gainNow(b) - gainNow(a)),
		...adopt.filter((e) => gainNow(e) < 0.5),
	].slice(0, 3);
}
