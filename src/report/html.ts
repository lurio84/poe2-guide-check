/**
 * R-11-html (spec/R-11.md): self-contained HTML view of one report. Every visible report string comes
 * from `renderMarkdown(full)` (same facts, same formatting); the structured `FullReport` drives bars,
 * filters, the detail panel and the item cards. No engine, no network; the only file reads are the shipped
 * game art (art.ts, "R-11-html art"), unless the caller passes its own art source.
 */
import type {
	ClassifiedUnit,
	CompareReport,
	JewelPlace,
	Row,
} from "../compare/types.ts";
import type { ItemFact } from "../diff/types.ts";
import {
	BUG_FORM_TEXT,
	DISCUSSIONS_TEXT,
	HELP_LINE,
	toolFooter,
} from "../version.ts";
import { defaultArt, type ReportArt } from "./art.ts";
import { AUTO_LEVEL_START } from "./auto-level.ts";
import { saysDepends } from "./card-checks.ts";
import { FAILED_CHANGES_RE } from "./failed-changes.ts";
import {
	BUILD_FILE_NOTE,
	buildFileNotesLine,
	shortWarning,
	standing,
} from "./first-screen-words.ts";
import { granterText } from "./granted.ts";
import { renderArtLayer } from "./html-art.ts";
import { PRINT_CSS } from "./html-print-style.ts";
import { HTML_JS } from "./html-script.ts";
import { HTML_CSS } from "./html-style.ts";
import { SAME_BUILD_START } from "./identical.ts";
import {
	itemTooltip,
	parseItemText,
	type TooltipItem,
} from "./item-tooltip.ts";
import { MAIN_SKILL_NOTICE_START } from "./main-skill-choice.ts";
import { pathCostRemark } from "./path-cards.ts";
import {
	entryRemarks,
	type FullReport,
	plainSummaryOf,
	type RankedDifference,
	rawFlagKeys,
	renderMarkdown,
	rowDisplayFlags,
	SETTINGS_HEADING,
	shownFlag,
} from "./render.ts";
import { type RowVerdict, rowVerdict, tableGroups } from "./row-verdict.ts";
import { LEVEL_GAP_RE, TINY_DPS_RE } from "./scale-warnings.ts";
import { STAGE_WARNING_START } from "./stage-warning.ts";
import {
	buildEntryDetail,
	MAX_MODS,
	rowUnits,
	type TopDetail,
} from "./top-detail.ts";
import { cardFlags } from "./usable-cards.ts";

// ---------------------------------------------------------------- escaping and inline Markdown

/** Escapes text for HTML element content and double- or single-quoted attributes. */
export function escapeHtml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

/** JSON for a `<script type="application/json">` block: no `<` survives, so no `</script>` break-out. */
export function embedJson(value: unknown): string {
	return JSON.stringify(value)
		.replace(/</g, "\\u003c")
		.replaceAll(String.fromCharCode(0x2028), "\\u2028")
		.replaceAll(String.fromCharCode(0x2029), "\\u2029");
}

/** Inline Markdown (code spans, bold) to HTML; everything else escaped verbatim. */
function inline(md: string): string {
	return md
		.split(/(`[^`]*`)/g)
		.map((p) => {
			if (p.length >= 2 && p.startsWith("`") && p.endsWith("`")) {
				return `<code>${escapeHtml(p.slice(1, -1))}</code>`;
			}
			return escapeHtml(p).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
		})
		.join("");
}

/** Plain text of a Markdown cell (no backticks, `\|` unescaped). */
function plain(md: string): string {
	return md.replace(/`/g, "");
}

function splitRow(line: string): string[] {
	const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
	const cells: string[] = [];
	let cur = "";
	for (let i = 0; i < body.length; i++) {
		const ch = body[i];
		if (ch === "\\" && body[i + 1] === "|") {
			cur += "|";
			i++;
		} else if (ch === "|") {
			cells.push(cur.trim());
			cur = "";
		} else cur += ch;
	}
	cells.push(cur.trim());
	return cells;
}

function signClass(v: number): string {
	return v > 0 ? "gain" : v < 0 ? "loss" : "flat";
}

/** Sign of a displayed percentage ("+0.0 %" is flat even when the raw value is not 0). */
function labelSign(label: string): string {
	const n = Number.parseFloat(label.replace(/\s*%$/, "").replace("−", "-"));
	return signClass(Number.isFinite(n) ? n : 0);
}

function renderTable(rows: string[], tableClass: string): string {
	let head = splitRow(rows[0] ?? "");
	let body0 = rows.slice(2).map(splitRow);
	let alignRow = rows[1] ? splitRow(rows[1]) : [];
	// a leading "Key" column of row keys (slot:..., node:...) is not shown; Markdown/JSON keep it
	if (
		head[0] === "Key" &&
		body0.length > 0 &&
		body0.every((c) => /^`?[a-z]+:/i.test(c[0] ?? ""))
	) {
		head = head.slice(1);
		body0 = body0.map((c) => c.slice(1));
		alignRow = alignRow.slice(1);
	}
	const align = alignRow.map((c) => (c.endsWith(":") ? "num" : ""));
	const cell = (tag: string, c: string, k: number) =>
		`<${tag}${align[k] ? ` class="${align[k]}"` : ""}>${inline(c)}</${tag}>`;
	const body = body0
		.map((r) => `<tr>${r.map((c, k) => cell("td", c, k)).join("")}</tr>`)
		.join("");
	return `<div class="tbl-wrap"><table class="tbl ${tableClass}"><thead><tr>${head
		.map((h, k) => cell("th", h, k))
		.join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/** Generic Markdown block renderer (tables, ###, bullets, quotes, paragraphs). */
function renderBlocks(lines: readonly string[], tableClass = ""): string {
	const out: string[] = [];
	let i = 0;
	while (i < lines.length) {
		const line = lines[i] ?? "";
		const t = line.trim();
		if (t === "") {
			i++;
		} else if (t.startsWith("|")) {
			const rows: string[] = [];
			while (i < lines.length && (lines[i] ?? "").trim().startsWith("|"))
				rows.push(lines[i++] ?? "");
			out.push(renderTable(rows, tableClass));
		} else if (line.startsWith("### ")) {
			out.push(`<h3>${inline(line.slice(4))}</h3>`);
			i++;
		} else if (line.startsWith("- ")) {
			const items: string[] = [];
			while (i < lines.length && (lines[i] ?? "").startsWith("- "))
				items.push((lines[i++] ?? "").slice(2));
			out.push(
				`<ul class="md-list">${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`,
			);
		} else if (line.startsWith("> ")) {
			out.push(`<p class="md-quote">${inline(line.slice(2))}</p>`);
			i++;
		} else {
			out.push(`<p class="md-p">${inline(line)}</p>`);
			i++;
		}
	}
	return out.join("\n");
}

// ---------------------------------------------------------------- Markdown sections

type MdDoc = {
	meta: { label: string; value: string }[];
	warnings: string[];
	notes: string[];
	inShort: string[];
	order: string[];
	sections: Map<string, string[]>;
	notice: string;
};

function parseMd(md: string, notice: string, footer?: string): MdDoc {
	const lines = md.replace(/\r\n/g, "\n").split("\n");
	while (lines.length > 0 && (lines.at(-1) ?? "").trim() === "") lines.pop();
	if ((lines.at(-1) ?? "").trim() === notice.trim()) lines.pop();
	while (lines.length > 0 && (lines.at(-1) ?? "").trim() === "") lines.pop();
	if (footer !== undefined && (lines.at(-1) ?? "").trim() === footer)
		lines.pop();
	while (lines.length > 0 && (lines.at(-1) ?? "").trim() === "") lines.pop();
	if ((lines.at(-1) ?? "").trim() === HELP_LINE) lines.pop();
	const sections = new Map<string, string[]>();
	const order: string[] = [];
	let current: string[] = [];
	sections.set("", current);
	for (const l of lines) {
		if (l.startsWith("## ")) {
			const name = l.slice(3).trim();
			current = [];
			sections.set(name, current);
			order.push(name);
		} else current.push(l);
	}
	return {
		...parseFacts(sections.get("") ?? []),
		order,
		sections,
		notice,
	};
}

/** The plain lines of the header, or of "How this was measured", by what they are. */
function parseFacts(
	head: readonly string[],
): Pick<MdDoc, "meta" | "warnings" | "notes" | "inShort"> {
	const meta: MdDoc["meta"] = [];
	const warnings: string[] = [];
	const notes: string[] = [];
	const inShort: string[] = [];
	// the weapon set is a plain header fact unless a build is not measured in its saved set (then it is explained)
	const setExplained = head.some((l) => l.startsWith("Weapon sets: "));
	for (const l of head) {
		if (!l.trim() || l.startsWith("# ")) continue;
		const m =
			/^(Config|Preset|Rows measured under|EHP measured in|Guide stage compared|Guide (?:passive tree|skill set|item set|config set)s): (.*)$/.exec(
				l,
			);
		if (m && !(m[1] === "EHP measured in" && setExplained))
			meta.push({ label: m[1] ?? "", value: m[2] ?? "" });
		else if (l.startsWith("> ")) warnings.push(l.slice(2).replace(/^⚠\s*/, ""));
		else if (l.startsWith("In short: ")) inShort.push(l);
		else notes.push(l);
	}
	return { meta, warnings, notes, inShort };
}

type MdTop = { title: string; lines: { label: string; value: string }[] };
type MdGroup = { heading: string; entries: MdTop[] };

function parseSummary(lines: readonly string[]) {
	const bullets: string[] = [];
	const profiles: string[] = [];
	const other: string[] = [];
	const topIntro: string[] = [];
	const tops: MdTop[] = [];
	const groups: MdGroup[] = [];
	const notes: string[] = [];
	let mode: "bullets" | "profiles" | "top" | "more" = "bullets";
	for (const l of lines) {
		if (l.startsWith("Quest rewards: ") || l.startsWith("Not shown above: "))
			notes.push(l);
		else if (l.startsWith("### Profiles")) mode = "profiles";
		else if (l.startsWith("### Top differences")) mode = "top";
		else if (
			l.startsWith("### Yours is better") ||
			l.startsWith("### No verdict") ||
			l.startsWith("### Conditions and PoB settings")
		) {
			mode = "more";
			groups.push({ heading: l.slice(4).trim(), entries: [] });
		} else if (!l.trim()) continue;
		else if (mode === "bullets") {
			if (l.startsWith("- ")) bullets.push(l.slice(2));
			else other.push(l);
		} else if (mode === "profiles") profiles.push(l);
		else {
			const num = /^(\d+)\. (.*)$/.exec(l);
			const sub = /^\s+- ([^:]+): (.*)$/.exec(l);
			const target = mode === "more" ? (groups.at(-1)?.entries ?? []) : tops;
			const last = target.at(-1);
			if (num) target.push({ title: l, lines: [] });
			else if (sub && last)
				last.lines.push({ label: sub[1] ?? "", value: sub[2] ?? "" });
			else topIntro.push(l);
		}
	}
	return { bullets, other, profiles, topIntro, tops, groups, notes };
}

type MdRanked = {
	key: string;
	name: string;
	category: string;
	dps: string;
	ehp: string;
};

function parseRanked(all: readonly string[]): {
	intro: string[];
	head: string[];
	/** The rows of both tables: the changes, then the settings. */
	rows: MdRanked[];
	/** The lines between the two tables, without the heading. */
	settingsIntro: string[];
	/** R-11-zero: the "Not shown: ..." sentence and its bullets, printed under the list. */
	zero: string[];
} {
	const cut = all.findIndex((l) => l.startsWith("Not shown: "));
	const lines = cut === -1 ? all : all.slice(0, cut);
	const zero = cut === -1 ? [] : all.slice(cut);
	const settingsIntro: string[] = [];
	let intro: string[] = [];
	const introAbove = intro;
	const rows: MdRanked[] = [];
	let head: string[] = [];
	let tableLine = 0;
	for (const l of lines) {
		if (l.trim().startsWith("|")) {
			tableLine++;
			if (tableLine === 1) head = splitRow(l).map(plain);
			if (tableLine <= 2) continue;
			const c = splitRow(l);
			rows.push({
				key: plain(c[0] ?? ""),
				name: c[1] ?? "",
				category: c[2] ?? "",
				dps: c[3] ?? "",
				ehp: c[4] ?? "",
			});
		} else if (l === SETTINGS_HEADING) {
			intro = settingsIntro;
			tableLine = 0;
		} else if (l.trim()) intro.push(l);
	}
	return { intro: introAbove, head, rows, settingsIntro, zero };
}

/** The label of a warning in the attention box, by its text. */
function warningKind(text: string): string {
	if (text.startsWith(SAME_BUILD_START)) return "Same build";
	if (text.startsWith("Partial guide: built from a game .build file"))
		return "Partial guide";
	if (
		text.startsWith("Main skills differ") ||
		text.startsWith(MAIN_SKILL_NOTICE_START) ||
		TINY_DPS_RE.test(text) ||
		/main skill deals no|shows an infinite|your weapon's basic attack|has no skills in it|no main skill selected/.test(
			text,
		)
	)
		return "Main skill";
	if (text.startsWith(AUTO_LEVEL_START)) return "Your level";
	if (FAILED_CHANGES_RE.test(text)) return "Not measured";
	return LEVEL_GAP_RE.test(text) ? "Guide stage" : "Version";
}

// ---------------------------------------------------------------- per-row model

/** Display only: a loop row's raw kind (`item`, `gem-level`) reads like the compare rows (`Item`, `Gem level`). */
function displayCategory(c: string): string {
	return /^[a-z]+(-[a-z]+)*$/.test(c)
		? c.charAt(0).toUpperCase() + c.slice(1).replaceAll("-", " ")
		: c;
}

/** Space-separated filter types: a loop row also belongs to the type of what it changes. */
function typeOf(r: RankedDifference): string {
	const c = r.category.toLowerCase();
	let t = "gems";
	if (c === "item" || c === "jewel" || c === "anoint") t = "items";
	else if (
		c === "tree" ||
		c === "ascendancy" ||
		c === "attribute" ||
		c === "passive-choice" ||
		c.startsWith("weapon-set-node")
	)
		t = "tree";
	else if (c === "config") t = "config";
	return r.source === "loop" ? `${t} loop` : t;
}

/** Units of a ranked entry, linked only by exact keys (row key, slot, set key, checklist description). */
function memberIndexes(
	r: RankedDifference,
	compare: CompareReport,
	descs: readonly string[],
): number[] {
	const { units } = compare;
	if (r.unitIndexes) return r.unitIndexes;
	if (r.source === "compare")
		return rowUnits(r.key, compare).map((u) => units.indexOf(u));
	const idx: number[] = [];
	units.forEach((u, i) => {
		if (u.measuredBy !== "loop") return;
		const setKey = (u as { setKey?: string }).setKey;
		if (setKey && r.flags.includes(setKey)) idx.push(i);
	});
	if (idx.length > 0) return idx;
	units.forEach((u, i) => {
		if (u.measuredBy === "loop" && descs[i] === r.name) idx.push(i);
	});
	return idx;
}

type SidedItem = {
	slot: string;
	item: TooltipItem | null;
	/** The name of an item that the report has no text of: both builds have it in that place. */
	only?: string;
};
type ItemUnit = Extract<ClassifiedUnit, { kind: "item" | "jewel" }>;

/** R-11-placed-jewel: the player's jewel that the guide's was measured in place of; most often it has a unit of its own. */
function replacedSide(
	u: ItemUnit,
	compare: CompareReport,
	rowPlace: JewelPlace | undefined,
): { slot: string; item: ItemFact | null; only?: string } | undefined {
	const place = u.kind === "jewel" ? (u.place ?? rowPlace) : undefined;
	if (u.kind !== "jewel" || u.user || !place?.replaces) return undefined;
	const { nodeId, replaces } = place;
	const own = compare.units.find(
		(x) => x.kind === "jewel" && x.nodeId === nodeId && x.user,
	);
	const item = own?.kind === "jewel" ? own.user : null;
	return {
		slot: `Jewel socket ${nodeId}`,
		item,
		...(item ? {} : { only: replaces }),
	};
}

/** `row`: the entry's own Compare row. A jewel that is also part of a swap of several has its place there only. */
function itemsOf(
	members: readonly ClassifiedUnit[],
	compare: CompareReport,
	row: Row | undefined,
): { guide: SidedItem[]; user: SidedItem[] } | null {
	const itemUnits = members.filter(
		(u): u is ItemUnit => u.kind === "item" || u.kind === "jewel",
	);
	if (itemUnits.length === 0) return null;
	const slotOf = (u: ItemUnit, side: "guide" | "user") => {
		if (u.kind === "jewel")
			return `Jewel socket ${side === "guide" ? (u.guideNodeId ?? u.nodeId) : u.nodeId}`;
		if (u.guideSlot) return side === "user" ? `your ${u.slot}` : u.guideSlot;
		return side === "user" && u.userSlot && u.userSlot !== u.slot
			? `your ${u.userSlot}`
			: u.slot;
	};
	const guide = itemUnits.map((u) => parseItemText(u.guide));
	const placed = itemUnits.map((u) => replacedSide(u, compare, row?.place));
	const user = itemUnits.map((u, k) =>
		parseItemText(placed[k]?.item ?? u.user),
	);
	const side = (s: "guide" | "user"): SidedItem[] =>
		itemUnits.map((u, k) => {
			const mine = s === "user" ? placed[k] : undefined;
			const slot = mine?.slot ?? slotOf(u, s);
			const it = (s === "guide" ? guide : user)[k] ?? null;
			const pair = (s === "guide" ? user : guide)[k] ?? null;
			return {
				slot,
				item: it ? itemTooltip(slot, it, pair) : null,
				...(mine?.only ? { only: mine.only } : {}),
			};
		});
	return { guide: side("guide"), user: side("user") };
}

/** Why the panel of a row has no Checklist entry: the Checklist lists differences between the two saved builds. */
function noChecklistText(r: RankedDifference): string {
	if (r.key.startsWith("config:"))
		return "Not in the Checklist: it lists what differs between the two saved builds, and the Realistic profile set this condition itself.";
	// A passive that both builds have is no difference, so it has no entry either.
	if (r.grantedBy && r.grantedBy.passive === undefined)
		return `Not in the Checklist: this skill comes with the guide's ${granterText(r)}, which has its own entry there.`;
	return "This row has no entry in the Checklist.";
}

function detailOf(
	r: RankedDifference,
	compare: CompareReport,
	members: readonly ClassifiedUnit[],
): TopDetail {
	if (r.detail) return r.detail;
	try {
		return buildEntryDetail(
			r,
			compare,
			r.source === "loop" ? members : undefined,
			compare.rows.find((x) => x.key === r.key),
		);
	} catch {
		return { label: r.name, guide: [], user: [] };
	}
}

type RowView = {
	i: number;
	/** The row's number in the table; a setting has none (R-11-row-verdict). */
	rank?: number;
	id: string;
	key: string;
	name: string;
	category: string;
	dps: string;
	ehp: string;
	dpsV: number;
	ehpV: number;
	flags: string[];
	/** The flags of this entry's card (no table-only notes). */
	cardFlags: string[];
	/** The raw key behind a readable flag label; shown only as a tooltip. */
	rawKeys?: Record<string, string>;
	type: string;
	/** R-11-row-verdict */
	verdict: RowVerdict;
	detail: TopDetail;
	items: { guide: SidedItem[]; user: SidedItem[] } | null;
	checklist: string[];
	/** Set when `checklist` is empty: why. */
	noChecklist?: string;
	/** Keep-yours entries only: what adopting the guide's version would cost. */
	keepNote?: string;
	/** R-11-card: the combined measurement that also covers this row. */
	remarks?: string[];
};

// ---------------------------------------------------------------- storage key

function fnv1a(text: string): string {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h.toString(36);
}

/**
 * localStorage key of the checklist: derived from the guide's and the user's identity in the report
 * (main skill, its stats for the guide, tree size and versions), never a constant.
 */
export function storageKey(full: FullReport): string {
	const { guide, user } = full.compare.mainSkill;
	const tree = full.tree ?? full.compare.tree;
	const g = fnv1a(
		JSON.stringify([
			guide.gem,
			guide.group,
			guide.CombinedDPS,
			guide.TotalDPS,
			guide.FullDPS,
			...(full.compare.dpsStat === "AverageDamage" &&
			guide.AverageDamage !== undefined
				? [guide.AverageDamage]
				: []),
			tree?.guide ?? null,
			full.version.tree.guide,
		]),
	);
	const u = fnv1a(
		JSON.stringify([
			user.gem,
			user.group,
			full.version.tree.user,
			full.compare.basis.configSetId?.user ?? null,
		]),
	);
	return `poe2gc:checklist:${g}:${u}`;
}

// ---------------------------------------------------------------- HTML parts

function bar(v: number, maxAbs: number, label: string, cls = ""): string {
	const w = label.includes("not measured")
		? 0
		: Math.min(50, (Math.abs(v) / maxAbs) * 50);
	const side = v >= 0 ? "pos" : "neg";
	return `<span class="dbar ${cls}" aria-hidden="true"><span class="dbar-cap l"></span><span class="dbar-cap r"></span><span class="dbar-fill ${side} ${labelSign(label)}" style="--w:${w.toFixed(3)}%"></span></span>`;
}

/** Raw-code flags (long, no whitespace) stay on one line (ellipsis) with the full text in a tooltip; flags with spaces wrap. */
export const LONG_CHIP_CHARS = 32;

function chips(
	flags: readonly string[],
	rawKeys?: Record<string, string>,
): string {
	return flags
		.map((f) => {
			const long = f.length > LONG_CHIP_CHARS && !/\s/.test(f);
			const title =
				rawKeys?.[f] !== undefined ? rawKeys[f] : long ? f : undefined;
			return `<span class="chip${f === "illegal" ? " chip-warn" : ""}${long ? " chip-long" : ""}"${title !== undefined ? ` title="${escapeHtml(title)}"` : ""}>${glueArrows(escapeHtml(f))}</span>`;
		})
		.join(`<span class="fsep">, </span>`);
}

function doneToggle(id: string): string {
	return `<label class="done-toggle" title="Mark done (x)"><input type="checkbox" data-done="${escapeHtml(id)}" aria-label="Mark done"><span class="done-box"></span></label>`;
}

/** A card's title: the button that opens its detail panel (the whole card is a click target as well). */
function openButton(title: string): string {
	return `<button type="button" class="card-open" aria-haspopup="dialog">${escapeHtml(title)}</button>`;
}

/** R-11-card: every line but Guide, You and Note is a long remark ("Support swap (...)", "Careful"): full width. */
const wideClass = (label: string): string =>
	["Guide", "You", "Note"].includes(label) ? "" : " side-wide";

function renderTop(
	tops: readonly MdTop[],
	rows: readonly RowView[],
	maxAbs: number,
	topRowIndex: readonly number[],
	entryKeys: readonly string[],
	dpsLabel: string,
): string {
	return tops
		.map((t, k) => {
			const r = rows[topRowIndex[k] ?? -1];
			if (!r) return "";
			const entryKey = entryKeys[r.i] ?? r.key;
			const get = (lbl: string) =>
				t.lines.filter((l) => l.label === lbl).map((l) => l.value);
			const verdict = get("Verdict")[0];
			const onBuild = get("On your build")[0] ?? "";
			const m = /^(?:DPS|Avg hit) (.+?), EHP (.+)$/.exec(onBuild);
			const dps = m?.[1] ?? r.dps;
			const ehp = m?.[2] ?? r.ehp;
			const num = /^(\d+\.) (.*)$/.exec(t.title);
			const side = (lbl: string) =>
				get(lbl)
					.map(
						(v) =>
							`<div class="side"><span class="side-k">${lbl}:</span> <span class="side-v">${escapeHtml(v)}</span></div>`,
					)
					.join("");
			const { mods, count } = cardMods(t.lines);
			const flags = r.cardFlags;
			const known = new Set([
				"Guide",
				"You",
				"On your build",
				"Mod",
				"Mods shown",
				"Flags",
				"Verdict",
			]);
			const extra = t.lines
				.filter((l) => !known.has(l.label))
				.map(
					(l) =>
						`<div class="side${wideClass(l.label)}"><span class="side-k">${escapeHtml(l.label)}:</span> <span class="side-v">${escapeHtml(l.value)}</span></div>`,
				)
				.join("");
			const metric = (name: string, label: string, v: number, last: boolean) =>
				`<span class="metric ${labelSign(label)}${label.startsWith("not measured") ? " txt" : ""}"><span class="metric-name">${name}</span> ${bar(v, maxAbs, label, "dbar-lg")} <span class="metric-val">${escapeHtml(label)}${last ? "" : `<span class="sep">,</span>`}</span></span>`;
			return `<article class="top" data-top="${k}" data-key="${escapeHtml(entryKey)}" data-i="${r.i}">
<header class="top-head"><h3 class="top-label"><span class="top-rank">${escapeHtml(num?.[1] ?? "")}</span> ${openButton(num?.[2] ?? t.title)}</h3>${doneToggle(r.id)}</header>
<div class="top-metrics"><span class="on-build">On your build:</span> ${metric(dpsLabel, dps, r.dpsV, false)} ${metric("EHP", ehp, r.ehpV, true)}</div>
${verdictLine(verdict, verdict !== undefined && saysDepends(verdict) ? "depends" : "adopt")}
<div class="top-sides">${side("Guide")}${side("You")}${extra}</div>
${mods.length > 0 ? `${modList(mods, "top-mods")}${modCount(count)}` : ""}
${flags.length > 0 ? `<div class="chips"><span class="chips-k">Flags:</span> ${chips(flags, r.rawKeys)}</div>` : ""}
</article>`;
		})
		.join("\n");
}

/**
 * Mod lines of a card. When both sides have lines ("You have:" / "Guide has:") they lay out in two
 * columns, Guide left and You right like the item art (CSS grid; stacks on phones, Guide first); otherwise the plain single list.
 */
function modList(mods: readonly string[], cls: string): string {
	const side = (x: string) =>
		x.startsWith("You have:")
			? "you"
			: x.startsWith("Guide has:")
				? "guide"
				: "";
	const two =
		mods.some((x) => side(x) === "you") &&
		mods.some((x) => side(x) === "guide");
	const li = (x: string) => {
		const k = side(x);
		// the column header already says who has the mod: no "Mod: You have:" prefix there
		if (two && k)
			return `<li class="m-${k}">${escapeHtml(x.slice(k === "you" ? 9 : 10).trim())}</li>`;
		return `<li${two ? ` class="m-${k || "both"}"` : ""}><span class="mod-k">Mod:</span> ${escapeHtml(x)}</li>`;
	};
	if (!two) return `<ul class="${cls}">${mods.map(li).join("")}</ul>`;
	// DOM order = phone order (Guide, then You); the grid places each class in its own column
	const pick = (k: string) => mods.filter((x) => (side(x) || "both") === k);
	const cap = (k: string, t: string) =>
		`<li class="mods-cap m-${k}" aria-hidden="true">${t}</li>`;
	return `<ul class="${cls} mods-2col">${cap("guide", "Guide")}${pick("guide").map(li).join("")}${cap("you", "You")}${pick("you").map(li).join("")}${pick("both").map(li).join("")}</ul>`;
}

/**
 * The mod lines a card shows: as many as for a rare item, so a card of two unique items stays as tall. First
 * the mods the card's own text quotes, then those the other item has no version of, then other rolls of one
 * mod. The Markdown, the JSON and the panel's items keep the whole list.
 */
function cardMods(lines: MdTop["lines"]): { mods: string[]; count?: string } {
	const all = lines.filter((l) => l.label === "Mod").map((l) => l.value);
	const stated = lines.find((l) => l.label === "Mods shown")?.value;
	if (all.length <= MAX_MODS) return { mods: all, count: stated };
	const quoted = lines
		.filter((l) => l.label !== "Mod")
		.flatMap((l) => [...l.value.matchAll(/"([^"]+)"/g)].map((q) => q[1] ?? ""));
	const stat = (m: string) =>
		m.replace(/^(Guide has|You have): /, "").replace(/\d+(\.\d+)?/g, "#");
	const otherRoll = (m: string) =>
		all.some((o) => o !== m && o[0] !== m[0] && stat(o) === stat(m));
	const kept = new Set(all.filter((m) => quoted.some((q) => m.includes(q))));
	for (const m of [...all.filter((x) => !otherRoll(x)), ...all])
		if (kept.size < MAX_MODS) kept.add(m);
	const mods = all.filter((m) => kept.has(m));
	const total = stated?.split(" ")[2] ?? String(all.length);
	return { mods, count: `${mods.length} of ${total} that differ` };
}

/** "Mods shown: 4 of 11 that differ" under a card's mod list; the panel has both items whole. */
function modCount(value: string | undefined): string {
	return value === undefined
		? ""
		: `<p class="mod-count">Mods shown: ${escapeHtml(value)}</p>`;
}

/** Verdict line of a card (the Markdown `Verdict: ...` value), styled by the kind of verdict. */
function verdictLine(
	value: string | undefined,
	kind: string,
	label = "Verdict",
): string {
	if (value === undefined) return "";
	return `<p class="verdict v-${kind}"><span class="verdict-k">${label}:</span> <span class="verdict-v">${escapeHtml(value).replace(/(\S+\d) %/g, '<span class="nw">$1 %</span>')}</span></p>`;
}

/** Secondary card (keep-yours / no verdict / config): smaller than a top card, same parts, same detail panel. */
function renderMini(
	e: MdTop,
	r: RowView,
	k: number,
	kind: "keep" | "none" | "config",
	entryKey: string,
	dpsLabel: string,
): string {
	const get = (lbl: string) =>
		e.lines.filter((l) => l.label === lbl).map((l) => l.value);
	const num = /^(\d+\.) (.*)$/.exec(e.title);
	const m = /^(?:DPS|Avg hit) (.+?), EHP (.+)$/.exec(
		get("On your build")[0] ?? "",
	);
	const dps = m?.[1] ?? r.dps;
	const ehp = m?.[2] ?? r.ehp;
	const known = new Set([
		"Guide",
		"You",
		"On your build",
		"Mod",
		"Mods shown",
		"Flags",
		"Verdict",
		"No verdict",
	]);
	const side = (lbl: string, v: string) =>
		`<div class="side${wideClass(lbl)}"><span class="side-k">${escapeHtml(lbl)}:</span> <span class="side-v">${escapeHtml(v)}</span></div>`;
	const sides = [
		...get("Guide").map((v) => side("Guide", v)),
		...get("You").map((v) => side("You", v)),
		...e.lines
			.filter((l) => !known.has(l.label))
			.map((l) => side(l.label, l.value)),
	].join("");
	const { mods, count } = cardMods(e.lines);
	const flags = r.cardFlags;
	return `<article class="vcard vc-${kind}" data-key="${escapeHtml(entryKey)}" data-i="${r.i}">
<header class="vc-head"><h4 class="vc-label"><span class="top-rank">${escapeHtml(num?.[1] ?? `${k + 1}.`)}</span> ${openButton(num?.[2] ?? e.title)}</h4>${doneToggle(r.id)}</header>
<div class="vc-metrics"><span class="on-build">On your build:</span> <span class="vc-m ${labelSign(dps)}"><span class="vc-m-n">${escapeHtml(dpsLabel)}</span> <span class="vc-m-v">${escapeHtml(dps)}</span><span class="sep">,</span></span> <span class="vc-m ${labelSign(ehp)}"><span class="vc-m-n">EHP</span> <span class="vc-m-v">${escapeHtml(ehp)}</span></span></div>
${verdictLine(get("Verdict")[0], kind)}${verdictLine(get("No verdict")[0], kind, "No verdict")}
<div class="top-sides vc-sides${kind === "config" ? " cfg-sides" : ""}">${sides}</div>
${mods.length > 0 ? `${modList(mods, "top-mods vc-mods")}${modCount(count)}` : ""}
${flags.length > 0 ? `<div class="chips"><span class="chips-k">Flags:</span> ${chips(flags, r.rawKeys)}</div>` : ""}
</article>`;
}

/** The secondary verdict groups below the top 3; a group with no entries is not rendered. */
function renderGroups(
	groups: readonly MdGroup[],
	lists: {
		keepYours: readonly RankedDifference[];
		noVerdict: readonly RankedDifference[];
		configChecks: readonly RankedDifference[];
	},
	rows: readonly RowView[],
	ranked: readonly RankedDifference[],
	dpsLabel: string,
): string {
	const idxOf = (t: RankedDifference) =>
		ranked.findIndex(
			(r) => r === t || (r.source === t.source && r.key === t.key),
		);
	const defs = [
		{
			head: "Yours is better",
			list: "keep-yours",
			kind: "keep" as const,
			sub: "Your version is better overall: with the guide's you would lose more than you gain.",
			entries: lists.keepYours,
		},
		{
			head: "No verdict",
			list: "no-verdict",
			kind: "none" as const,
			sub: "Path of Building leaves out a line of the guide's that could change the result.",
			entries: lists.noVerdict,
		},
		{
			head: "Conditions and PoB settings",
			list: "config",
			kind: "config" as const,
			sub: lists.configChecks.some((e) => e.condition)
				? "Conditions the numbers depend on: each card says where yours or the guide's comes from."
				: "A setting to check in PoB, not a build difference.",
			entries: lists.configChecks,
		},
	];
	return defs
		.map((d) => {
			const g = groups.find((x) => x.heading.startsWith(d.head));
			if (!g || g.entries.length === 0) return "";
			const cards = g.entries
				.map((e, k) => {
					const r = rows[idxOf(d.entries[k] as RankedDifference)];
					return r
						? renderMini(e, r, k, d.kind, ranked[r.i]?.key ?? r.key, dpsLabel)
						: "";
				})
				.join("\n");
			return `<section class="vgroup vg-${d.kind}" data-list="${d.list}">
<div class="vg-head"><h3 class="vg-title">${escapeHtml(g.heading)}</h3><p class="vg-sub">${escapeHtml(d.sub)}</p></div>
<div class="vg-grid">${cards}</div>
</section>`;
		})
		.join("\n");
}

/** Row name as HTML; the arrow of "(a -> b)" stays glued to its two neighbouring words (non-breaking spaces) and is never split between "-" and ">" (no-wrap span; browsers break after a hyphen). */
function nameHtml(name: string): string {
	return glueArrows(escapeHtml(name));
}

/** In escaped HTML, keeps each "-> X" together; a line may break before the arrow, so a long "A -> B" never splits mid-word (see `nameHtml`). */
function glueArrows(html: string): string {
	return html.replace(
		/(\S+) -&gt; (\S+)/g,
		'$1 <span class="nw">-&gt;</span>\u00a0$2',
	);
}

function verdictCell({ kind, label, detail }: RowVerdict): string {
	return `<span class="c-verdict cv-${kind}"><span class="cv-w">${escapeHtml(label)}</span>${detail === undefined ? "" : ` <span class="cv-s">${escapeHtml(detail)}</span>`}</span>`;
}

/** The number of a DPS or EHP cell, or the words in its place: smaller, and they wrap ("set 1)" as one word). */
function numCell(value: string): string {
	if (/^[-+]?\d/.test(value))
		return `<span class="num">${escapeHtml(value)}</span>`;
	return `<span class="num txt">${escapeHtml(value).replace(/set \d+\)$/, '<span class="nw">$&</span>')}</span>`;
}

function renderRow(r: RowView): string {
	const search =
		`${r.key} ${r.name} ${r.category} ${r.flags.join(" ")} ${r.detail.label}`.toLowerCase();
	const setting = r.rank === undefined;
	const attr = r.key
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
	return `<li class="row"${setting ? " data-setting" : ""} data-row="${attr}" data-i="${r.i}" data-dps="${r.dpsV}" data-ehp="${r.ehpV}" data-type="${r.type}" data-search="${escapeHtml(search)}">
${setting ? "<span></span>" : doneToggle(r.id)}
<span class="c-rank">${r.rank ?? "–"}</span>
<span class="c-name"><button type="button" class="row-name" aria-haspopup="dialog">${nameHtml(r.name)}</button></span>
${verdictCell(r.verdict)}
<span class="c-cat">${escapeHtml(r.category)}</span>
<span class="c-m c-dps ${labelSign(r.dps)}">${numCell(r.dps)}</span>
<span class="c-m c-ehp ${labelSign(r.ehp)}">${numCell(r.ehp)}</span>
<span class="c-flags">${chips(r.flags, r.rawKeys)}</span>
</li>`;
}

/** The four lists of `guideSetLines` (R-19): long, and the stage line above them says what was compared. */
const GUIDE_SETS_LABEL =
	/^Guide (?:passive tree|skill set|item set|config set)s$/;

function metaList(meta: MdDoc["meta"]): string {
	return `<dl class="basis">${meta.map((m) => `<div><dt>${escapeHtml(m.label)}:</dt> <dd>${escapeHtml(m.value)}</dd></div>`).join("")}</dl>`;
}

function foldedGuideSets(meta: MdDoc["meta"]): string {
	return meta.length === 0
		? ""
		: `
<details class="guide-sets"><summary>All sets in the guide's code</summary>${metaList(meta)}</details>`;
}

function fold(
	title: string,
	meta: string,
	body: string,
	open = false,
	cls = "",
): string {
	// a section of the report is a heading; the "Not shown" sentence under the ranked list is not
	const tag = cls === " fold-zero" ? "span" : "h2";
	return `<details class="fold${cls}"${open ? " open" : ""}><summary><${tag} class="fold-title">${escapeHtml(title)}</${tag}><span class="fold-meta">${meta}</span><span class="fold-chev" aria-hidden="true"></span></summary><div class="fold-body">${body}</div></details>`;
}

const FILTERS: readonly [string, string][] = [
	["all", "All"],
	["items", "Items"],
	["gems", "Gems & skill groups"],
	["tree", "Tree"],
	["config", "Config"],
	["loop", "Loop"],
];

/** R-11-first-screen: the technical data, folded between the cards and the ranked list. */
const MEASURED = "How this was measured";
/** Sections rendered as collapsed folds, in this order; any other section is an open fold. */
const COLLAPSED = ["Config", "Spirit", "Tree", "Checklist", "Limits"];
const SPECIAL = new Set(["Summary", MEASURED, "Ranked differences"]);

/** R-11-first-screen-words: a warning's short line with its full text one click away; the full text alone when there is no short one. */
function warningRow(
	kind: string,
	short: string | undefined,
	full: readonly string[],
): string {
	const label = `<span class="att-kind">${kind}</span> `;
	if (short === undefined)
		return `<p class="att">${label}<span class="att-text">${inline(full.join(" "))}</span></p>`;
	return `<details class="att-more"><summary class="att">${label}<span class="att-text">${escapeHtml(short)} <span class="att-open">Details</span></span></summary>${full.map((t) => `<p class="att-full">${inline(t)}</p>`).join("")}</details>`;
}

/** `art`: game art source (default: the shipped assets/art; NO_ART renders the CSS fallbacks only). */
export function renderHtml(
	full: FullReport,
	art: ReportArt = defaultArt(),
): string {
	const { compare } = full;
	const md = renderMarkdown(full);
	const doc = parseMd(
		md,
		full.notice,
		full.tool ? toolFooter(full.tool) : undefined,
	);
	const summary = parseSummary(doc.sections.get("Summary") ?? []);
	const measured = parseSummary(doc.sections.get(MEASURED) ?? []);
	const measuredFacts = parseFacts(measured.other);
	const ranked = parseRanked(doc.sections.get("Ranked differences") ?? []);
	const checklistLines = (doc.sections.get("Checklist") ?? [])
		.filter((l) => l.startsWith("- "))
		.map((l) => l.slice(2));
	const descs =
		checklistLines.length >= compare.units.length
			? checklistLines.map((l) => l.split(" — ")[0] ?? "")
			: [];

	const { changes, settings } = tableGroups(full.rankedDifferences);
	const placeInTables = new Map(
		[...changes, ...settings].map((r, at) => [r, at]),
	);
	const rows: RowView[] = full.rankedDifferences.map((r, i) => {
		const at = placeInTables.get(r) ?? -1;
		const m = ranked.rows[at];
		const memberIdx = memberIndexes(r, compare, descs);
		const members = memberIdx.flatMap((k) => compare.units[k] ?? []);
		// A card has the line among its notes; a path without a card has it here too.
		const cost = r.cardNotes ? undefined : pathCostRemark(members);
		const remarks = [
			...entryRemarks(r, compare),
			...(cost ? [cost] : []),
			...(r.cardNotes ?? []),
		];
		// R-17s: the lines after the units', one per row of a gem the guide uses on another skill.
		const ownLines = checklistLines
			.slice(compare.units.length)
			.filter((l) => l.endsWith(`compare (${r.key})`));
		const ehpOmitted =
			r.ehpNotMeasured === true &&
			(compare.basis.guideSource === "build-file" ||
				r.ehpNotMeasuredSet === undefined);
		return {
			i,
			...(at < changes.length ? { rank: at + 1 } : {}),
			id: `${r.source}|${r.key}`,
			key: m?.key ?? r.key,
			name: m?.name ?? r.name,
			category: displayCategory(m?.category ?? r.category),
			dps: m?.dps ?? "",
			ehp: m?.ehp ?? "",
			dpsV: r.dpsPercent,
			ehpV: ehpOmitted ? 0 : r.ehpPercent,
			flags: rowDisplayFlags(r, changes),
			cardFlags: cardFlags(r).map((f) => shownFlag(r, f)),
			...(Object.keys(rawFlagKeys(r)).length > 0
				? { rawKeys: rawFlagKeys(r) }
				: {}),
			type: typeOf(r),
			verdict: rowVerdict(r),
			detail: detailOf(r, compare, members),
			items: itemsOf(
				members,
				compare,
				r.source === "compare"
					? compare.rows.find((x) => x.key === r.key)
					: undefined,
			),
			...(remarks.length > 0 ? { remarks } : {}),
			checklist: [
				...memberIdx.flatMap((k) =>
					descs.length > 0 ? (checklistLines[k] ?? []) : [],
				),
				...ownLines,
			],
			...(memberIdx.length + ownLines.length === 0
				? { noChecklist: noChecklistText(r) }
				: {}),
			...((full.keepYours ?? []).some(
				(k) => k === r || (k.source === r.source && k.key === r.key),
			)
				? {
						keepNote: `Keep yours. With the guide's version instead: ${compare.dpsStat === "none" ? "DPS not measured" : `${compare.dpsStat === "AverageDamage" ? "Avg hit" : "DPS"} ${m?.dps ?? ""}`}, ${/^EHP /.test(m?.ehp ?? "") ? m?.ehp : `EHP ${m?.ehp ?? ""}`}.`,
					}
				: {}),
		};
	});
	const maxAbs = Math.max(
		1,
		...rows.flatMap((r) => [Math.abs(r.dpsV), Math.abs(r.ehpV)]),
	);

	// R-11-verdict: a top card is its entry by key, not the k-th ranked row.
	const topRowIndex = full.topDifferences.map((t) =>
		full.rankedDifferences.findIndex(
			(r) => r === t || (r.source === t.source && r.key === t.key),
		),
	);
	const counts: Record<string, number> = { all: changes.length };
	for (const r of rows)
		for (const t of r.type.split(" ")) counts[t] = (counts[t] ?? 0) + 1;

	const spiritLines = doc.sections.get("Spirit") ?? [];
	const spiritWarnings = spiritLines.filter(
		(l) => l.trim() && !l.trim().startsWith("|"),
	);
	// R-11 Spirit size: the Spirit item leads the attention box.
	// R-19: the levelling-stage notice comes before everything else.
	const stageNotices = doc.warnings.filter((w) =>
		w.startsWith(STAGE_WARNING_START),
	);
	const kindOf = (note: string) =>
		/^(DPS|Your main skill): |^DPS here includes /.test(note)
			? "Main skill"
			: "Weapon sets";
	const attention = [
		...stageNotices.map((text) => ({ kind: "Guide stage", text })),
		...spiritWarnings.map((text) => ({ kind: "Spirit", text })),
		...doc.warnings
			.filter((w) => !stageNotices.includes(w))
			.map((text) => ({
				kind: warningKind(text),
				text,
			})),
		...doc.notes.map((text) => ({
			kind: text.startsWith("Guide main skill:") ? "Main skill" : kindOf(text),
			text,
		})),
	];
	// R-11-first-screen-words: the notes of a rebuilt .build guide are one line together
	const buildNotes = attention.filter((a) =>
		a.text.startsWith(BUILD_FILE_NOTE),
	);
	const attentionHtml = [
		...attention
			.filter((a) => !buildNotes.includes(a))
			.map((a) => warningRow(a.kind, shortWarning(a.text), [a.text])),
		...(buildNotes.length > 0
			? [
					warningRow(
						"Guide file",
						buildFileNotesLine(buildNotes.length),
						buildNotes.map((a) => a.text),
					),
				]
			: []),
	].join("");
	const place = full.plainSummary ?? plainSummaryOf(compare);
	const stage =
		stageNotices[0] === undefined
			? undefined
			: (/^[^"]*"([^"]+)" /.exec(
					stageNotices[0].slice(STAGE_WARNING_START.length),
				)?.[1] ?? "");
	// the "Weapon sets:" explanation joins the "EHP measured in:" row above it: one label
	const setNotes = measuredFacts.notes
		.map((text) => ({ kind: kindOf(text), text }))
		.reduce<{ kind: string; text: string }[]>((acc, a) => {
			const prev = acc.at(-1);
			if (
				a.text.startsWith("Weapon sets: ") &&
				prev?.kind === "Weapon sets" &&
				/^(EHP|DPS) measured in:/.test(prev.text)
			)
				acc[acc.length - 1] = {
					kind: prev.kind,
					text: `${prev.text}. ${a.text.slice("Weapon sets: ".length)}`,
				};
			else acc.push(a);
			return acc;
		}, []);
	const attRows = (list: readonly { kind: string; text: string }[]) =>
		list
			.map(
				(a) =>
					`<p class="att"><span class="att-kind">${a.kind}</span> <span class="att-text">${inline(a.text)}</span></p>`,
			)
			.join("");
	const realistic =
		(compare.basis as { rowsConfig?: string }).rowsConfig === "realistic";
	const guideGem = compare.mainSkill.guide.gem || "Guide check";

	const configLines = doc.sections.get("Config") ?? [];
	const cfgEnd = configLines.findIndex((l) => l.startsWith("### "));
	const nConfig = Math.max(
		0,
		(cfgEnd === -1 ? configLines : configLines.slice(0, cfgEnd)).filter((l) =>
			l.startsWith("|"),
		).length - 2,
	);
	const checklistText = (doc.sections.get("Checklist") ?? []).filter(
		(l) => !l.startsWith("- "),
	);
	const checklistHtml =
		checklistLines.length === 0
			? renderBlocks(checklistText)
			: `${renderBlocks(checklistText)}<ul class="checklist">${checklistLines
					.map(
						(l) =>
							`<li><label><input type="checkbox" data-done="check|${fnv1a(l)}"><span class="done-box"></span><span class="cl-text">${glueArrows(inline(l))}</span></label></li>`,
					)
					.join("")}</ul>`;
	const foldMeta: Record<string, string> = {
		Config: nConfig > 0 ? `${nConfig} option${nConfig === 1 ? "" : "s"}` : "",
		Spirit:
			spiritWarnings.length > 0
				? `${spiritWarnings.length} warning${spiritWarnings.length === 1 ? "" : "s"}`
				: "",
		Checklist:
			checklistLines.length > 0
				? `<span class="cl-progress">0</span> of ${checklistLines.length} done`
				: "",
	};
	const folds = [
		...doc.order.filter((s) => !SPECIAL.has(s) && !COLLAPSED.includes(s)),
		...COLLAPSED.filter((s) => doc.sections.has(s)),
	].map((s) => {
		const body =
			s === "Checklist"
				? checklistHtml
				: renderBlocks(
						doc.sections.get(s) ?? [],
						s === "Config" ? "tbl-config" : "",
					);
		return fold(s, foldMeta[s] ?? "", body, !COLLAPSED.includes(s));
	});

	const isAvg = compare.dpsStat === "AverageDamage";
	const dpsLabel = isAvg ? "Avg hit" : "DPS";
	const rankedHead = ranked.head.length > 0 ? ranked.head : [];
	const rowsHtml = (list: readonly RowView[]) => list.map(renderRow).join("\n");
	const headCell = (k: number, fallback: string) =>
		escapeHtml(rankedHead[k] ?? fallback);
	const listHead = (hidden = "") =>
		`<div class="list-head" aria-hidden="true"${hidden}><div></div><div>#</div><div>${headCell(1, "Name")} / ${headCell(0, "Key")}</div><div>${headCell(6, "Verdict")}</div><div>${headCell(2, "Category")}</div><div class="h-num">${headCell(3, isAvg ? "Avg hit %" : "DPS %")}</div><div class="h-num">${headCell(4, "EHP %")}</div><div class="h-flags">${headCell(5, "Flags")}</div></div>`;
	const rankedBlock =
		rows.length === 0
			? renderBlocks(ranked.intro)
			: `<div class="toolbar">
<div class="filters" role="group" aria-label="Filter by type">${FILTERS.map(
					([k, lbl]) =>
						`<button type="button" class="filter${k === "all" ? " on" : ""}" data-filter="${k}" aria-pressed="${k === "all"}">${lbl}<span class="fcount">${counts[k] ?? 0}</span></button>`,
				).join("")}</div>
<div class="sort" role="group" aria-label="Sort by"><span class="sort-k">Sort</span>${
					compare.dpsStat === "none"
						? `<button type="button" class="sort-btn" disabled aria-disabled="true">DPS not measured<span class="sort-dir" aria-hidden="true"></span></button>`
						: `<button type="button" class="sort-btn" data-sort="dps" aria-pressed="false">${isAvg ? "Avg hit change" : "DPS change"}<span class="sort-dir" aria-hidden="true"></span></button>`
				}<button type="button" class="sort-btn" data-sort="ehp" aria-pressed="false">EHP change<span class="sort-dir" aria-hidden="true"></span></button></div>
<div class="search"><input type="search" class="search-input" placeholder="Search by name, key or item mod" aria-label="Search differences"><kbd>/</kbd></div>
${changes.length > 0 ? `<div class="progress"><span class="progress-n">0</span> of ${changes.length} done</div>` : ""}
</div>
${changes.length > 0 ? listHead() : ""}
<ol class="list">${rowsHtml(rows.filter((r) => r.rank !== undefined))}</ol>${
					settings.length > 0
						? `
<section class="ranked-settings" aria-labelledby="ranked-settings-title">
<div class="vg-head"><h3 class="vg-title" id="ranked-settings-title">${escapeHtml(SETTINGS_HEADING.replace(/^#+ /, ""))} <span class="count">${settings.length}</span></h3><p class="vg-sub">${ranked.settingsIntro.map(escapeHtml).join(" ")}</p></div>
${listHead(changes.length > 0 ? " hidden" : "")}
<ol class="list list-settings">${rowsHtml(rows.filter((r) => r.rank === undefined))}</ol>
</section>`
						: ""
				}`;

	const data = {
		storageKey: storageKey(full),
		maxAbs,
		...(isAvg ? { dpsLabel } : {}),
		rows: rows.map(({ i: _i, type: _t, verdict: _v, ...r }) => r),
	};

	const bulletList = (bullets: readonly string[]) =>
		bullets.length > 0
			? `<ul class="summary-list">${bullets.map((b) => `<li>${inline(b)}</li>`).join("")}</ul>`
			: "";
	const measuredFold = fold(
		MEASURED,
		"",
		`<div class="summary">
${doc.inShort.map((l) => `<p class="in-short">${escapeHtml(l)}</p>`).join("")}
${bulletList(measured.bullets)}
${metaList(measuredFacts.meta.filter((m) => !GUIDE_SETS_LABEL.test(m.label)))}${foldedGuideSets(measuredFacts.meta.filter((m) => GUIDE_SETS_LABEL.test(m.label)))}
${setNotes.length > 0 ? `<div class="set-notes">${attRows(setNotes)}</div>` : ""}
${measured.profiles.length > 0 ? `<h2 class="profiles-cap">Profiles</h2>${renderBlocks(measured.profiles, `tbl-profiles${realistic ? " hl-realistic" : ""}`)}` : ""}
</div>`,
		false,
		" fold-measured",
	);

	return `<!DOCTYPE html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>PoE2 Guide Check: ${escapeHtml(guideGem)}</title>
<style>${HTML_CSS}</style>
</head>
<body${isAvg ? ' class="avg-hit"' : ""}>
<header class="bar"><div class="bar-in">
<div class="brand"><span class="brand-mark" aria-hidden="true"></span><span class="brand-name">Guide Check</span><span class="brand-sub">PoE2</span></div>
<div class="keys" aria-hidden="true"><span><kbd>/</kbd> search</span><span><kbd>j</kbd><kbd>k</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>x</kbd> done</span><span><kbd>Esc</kbd> close</span></div>
</div></header>
<main>
<section class="head">
<div class="who">
<h1><span class="who-skill">${escapeHtml(guideGem)}</span><span class="who-vs">Guide <span class="vs">vs</span> your build</span></h1>
${place ? `<p class="standing">${escapeHtml(standing(place, compare, stage)).replace(/under 1 %|\d+ %|\d+\.\d×/g, "<b>$&</b>")}</p>` : ""}
${bulletList(summary.bullets)}
<div class="scenario">${metaList(doc.meta)}<p class="how"><a href="#measured">${MEASURED}</a></p></div>
</div>
</section>
${
	attention.length > 0
		? `<div class="attention" role="note">${attentionHtml}</div>`
		: ""
}
<section class="top-wrap">
<div class="block-head"><h2>Top differences</h2>${summary.tops.length > 0 ? `<p class="block-note">${summary.topIntro.map(escapeHtml).join(" ")}</p>` : ""}</div>
${
	summary.tops.length > 0
		? `<div class="top-grid">${renderTop(
				summary.tops,
				rows,
				maxAbs,
				topRowIndex,
				full.rankedDifferences.map((x) => x.key),
				dpsLabel,
			)}</div>`
		: `<p class="empty">${summary.topIntro.map(escapeHtml).join(" ")}</p>`
}
${renderGroups(summary.groups, { keepYours: full.keepYours ?? [], noVerdict: full.noVerdict ?? [], configChecks: full.configChecks ?? [] }, rows, full.rankedDifferences, dpsLabel)}
${summary.notes.map((n) => `<p class="summary-note">${inline(n)}</p>`).join("")}
</section>
<section class="measured" id="measured">
${measuredFold}
</section>
<section class="ranked">
<div class="block-head"><h2>Ranked differences <span class="count">${changes.length}</span></h2>${rows.length > 0 ? `<p class="block-note">${ranked.intro.map((l) => `<span>${inline(l)}</span>`).join("")}</p>` : ""}</div>
${rankedBlock}
${ranked.zero.length > 0 ? fold(ranked.zero[0] ?? "", "", renderBlocks(ranked.zero.slice(1)), false, " fold-zero") : ""}
</section>
<section class="folds">
${folds.join("\n")}
</section>
</main>
<footer>
<p class="notice ggg">${escapeHtml(doc.notice)}</p>
<p class="notice help-line">Something wrong or unclear? Report a bug: <code>${BUG_FORM_TEXT}</code> · Ask a question: <code>${DISCUSSIONS_TEXT}</code></p>
${full.tool ? `<p class="notice tool-footer">${escapeHtml(toolFooter(full.tool))}</p>` : ""}
</footer>
<div class="scrim"></div>
<div class="panel" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="p-label">
<div class="p-head"><div class="p-title"><h2 id="p-label"></h2><div class="p-sub"></div></div><button type="button" class="p-close">Close <kbd>Esc</kbd></button></div>
<div class="p-body" tabindex="0"></div>
</div>
<style media="print">${PRINT_CSS}</style>
<script type="application/json" id="poe2gc-data">${embedJson(data)}</script>
<script>${HTML_JS}</script>
${renderArtLayer(
	{
		md,
		mainSkill: {
			guide: compare.mainSkill.guide.gem ?? "",
			user: compare.mainSkill.user.gem ?? "",
		},
		treeVersion: full.version.tree.user ?? "",
		rows: data.rows,
	},
	art,
)}</body>
</html>
`;
}
