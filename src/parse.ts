/** R-02: build summary and set lists from PoB2 XML, plus set selection. */
import { cleanText, LINE_BREAKS } from "./util/text.ts";

export type SetRef = { id: string; title: string };
export type BuildInfo = {
	level: number;
	className: string;
	ascendClassName: string;
	targetVersion: string;
	mainSocketGroup: number;
	specs: (SetRef & { treeVersion: string })[];
	skillSets: SetRef[];
	itemSets: SetRef[];
	configSets: SetRef[];
	active: {
		specId: string;
		skillSetId: string;
		itemSetId: string;
		configSetId: string;
	};
};
export type SetSelection = {
	specId?: string;
	skillSetId?: string;
	itemSetId?: string;
	configSetId?: string;
};

export class ParseError extends Error {}

const xmlUnescape = (s: string) =>
	s
		.replaceAll("&quot;", '"')
		.replaceAll("&apos;", "'")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&");

const isAttrNameChar = (c: number) =>
	(c >= 65 && c <= 90) ||
	(c >= 97 && c <= 122) ||
	(c >= 48 && c <= 57) ||
	c === 95 ||
	c === 58 ||
	c === 45;

const isWordChar = (c: number) =>
	(c >= 65 && c <= 90) ||
	(c >= 97 && c <= 122) ||
	(c >= 48 && c <= 57) ||
	c === 95;

const isWhitespace = (c: number) =>
	c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 11;

function scanWhile(s: string, i: number, pred: (c: number) => boolean): number {
	const len = s.length;
	while (i < len && pred(s.charCodeAt(i))) i++;
	return i;
}

/** Attributes of an open tag; values may be double- or single-quoted (the first occurrence wins). */
function attrs(tag: string): Record<string, string> {
	const out: Record<string, string> = {};
	const len = tag.length;
	let i = 0;
	while (i < len) {
		i = scanWhile(tag, i, (c) => !isAttrNameChar(c));
		const nameStart = i;
		i = scanWhile(tag, i, isAttrNameChar);
		if (i === nameStart) break;
		const nameEnd = i;
		i = scanWhile(tag, i, isWhitespace);
		if (i >= len || tag.charCodeAt(i) !== 61) continue;
		i = scanWhile(tag, i + 1, isWhitespace);
		const quote = tag.charCodeAt(i);
		if (quote !== 34 && quote !== 39) continue;
		const valStart = i + 1;
		const valEnd = tag.indexOf(quote === 34 ? '"' : "'", valStart);
		if (valEnd === -1) {
			i = valStart;
			continue;
		}
		const name = tag.slice(nameStart, nameEnd);
		if (!Object.hasOwn(out, name)) {
			out[name] = xmlUnescape(tag.slice(valStart, valEnd));
		}
		i = valEnd + 1;
	}
	return out;
}

function noiseEndAt(xml: string, i: number): number {
	const len = xml.length;
	if (xml.startsWith("<!--", i)) {
		const close = xml.indexOf("-->", i + 4);
		return close === -1 ? len : close + 3;
	}
	if (xml.startsWith("<![CDATA[", i)) {
		const close = xml.indexOf("]]>", i + 9);
		return close === -1 ? len : close + 3;
	}
	if (
		xml.startsWith("<Notes", i) &&
		(i + 6 >= len || !isWordChar(xml.charCodeAt(i + 6)))
	) {
		const gt = xml.indexOf(">", i + 6);
		if (gt === -1) return len;
		if (gt > i + 6 && xml.charCodeAt(gt - 1) === 47) return gt + 1;
		const close = xml.indexOf("</Notes>", gt + 1);
		return close === -1 ? len : close + 8;
	}
	return -1;
}

/**
 * R-19: a same-length copy of `xml` with comments, CDATA sections and `<Notes>` elements blanked,
 * so tag searches only find real elements and their offsets still index the original string.
 * Unclosed comments, CDATA sections or `<Notes>` elements mask to the end of the string in O(n).
 */
export function maskXmlNoise(xml: string): string {
	const len = xml.length;
	const parts: string[] = [];
	let copied = 0;
	let pos = 0;

	while (pos < len) {
		const i = xml.indexOf("<", pos);
		if (i === -1) break;
		const end = noiseEndAt(xml, i);
		if (end !== -1) {
			if (i > copied) parts.push(xml.slice(copied, i));
			parts.push(" ".repeat(end - i));
			copied = end;
			pos = end;
		} else {
			pos = i + 1;
		}
	}

	if (copied === 0) return xml;
	if (copied < len) parts.push(xml.slice(copied));
	return parts.join("");
}

const NAMED_TAG =
	/<(?:Gem|Skill|Spec|SkillSet|ItemSet|ConfigSet)(?=\s)(?:[^<>"']|"[^"]*"|'[^']*')*>/g;
const NAME_ATTR = /(?<=\s(?:nameSpec|label|title)=)(?:"[^"]*"|'[^']*')/g;
const NAME_BREAKS = new RegExp(
	`(?:&#(?:0*(?:1[0-3]|133|823[23])|x0*(?:[a-d]|85|202[89]));|${LINE_BREAKS.source})+`,
	"giu",
);

/** R-11k: the build with the names of its gems, skill groups and sets on one line each, as a report prints them. */
export function oneLineNames(xml: string): string {
	const parts: string[] = [];
	let copied = 0;
	for (const m of maskXmlNoise(xml).matchAll(NAMED_TAG)) {
		const end = m.index + m[0].length;
		const old = xml.slice(m.index, end);
		const tag = old.replace(NAME_ATTR, (v) => v.replace(NAME_BREAKS, " "));
		if (tag === old) continue;
		parts.push(xml.slice(copied, m.index), tag);
		copied = end;
	}
	return parts.length === 0 ? xml : parts.join("") + xml.slice(copied);
}

/** Attributes of every `<name>` open tag, in document order, outside comments, CDATA and Notes. */
export function openTags(xml: string, name: string): Record<string, string>[] {
	return tagsIn(maskXmlNoise(xml), name);
}

/** openTags on an already masked string. */
function tagsIn(masked: string, name: string): Record<string, string>[] {
	const tag = new RegExp(String.raw`<${name}(?=[\s/>])[^<>]*>`, "g");
	return [...masked.matchAll(tag)].map((m) => attrs(m[0]));
}

function one(masked: string, name: string): Record<string, string> {
	const t = tagsIn(masked, name)[0];
	if (!t) throw new ParseError(`PoB XML has no <${name}> element.`);
	return t;
}

// PoB2 numbers sets 1..n in document order when an id is missing (Spec has no id attribute).
const refs = (tags: Record<string, string>[]): SetRef[] =>
	tags.map((t, i) => ({ id: t.id ?? String(i + 1), title: t.title ?? "" }));

export function parseBuild(rawXml: string): BuildInfo {
	const xml = maskXmlNoise(rawXml);
	const build = one(xml, "Build");
	const tree = one(xml, "Tree");
	const skills = one(xml, "Skills");
	const items = one(xml, "Items");
	const config = tagsIn(xml, "Config")[0] ?? {};
	const specTags = tagsIn(xml, "Spec");
	const specs = refs(specTags).map((r, i) => ({
		...r,
		treeVersion: specTags[i]?.treeVersion ?? "",
	}));
	const skillSets = refs(tagsIn(xml, "SkillSet"));
	const itemSets = refs(tagsIn(xml, "ItemSet"));
	const configSets = refs(tagsIn(xml, "ConfigSet"));
	if (specs.length === 0)
		throw new ParseError("PoB XML has no passive tree <Spec>.");
	return {
		level: Number(build.level ?? 1),
		className: build.className ?? "",
		ascendClassName: build.ascendClassName ?? "None",
		targetVersion: build.targetVersion ?? "",
		mainSocketGroup: Number(build.mainSocketGroup ?? 1),
		specs,
		skillSets,
		itemSets,
		configSets,
		active: {
			specId: tree.activeSpec ?? "1",
			skillSetId: skills.activeSkillSet ?? skillSets[0]?.id ?? "1",
			itemSetId: items.activeItemSet ?? itemSets[0]?.id ?? "1",
			configSetId: config.activeConfigSet ?? configSets[0]?.id ?? "1",
		},
	};
}

/** Resolves a selection against the build; each missing field defaults to the active set. */
export function selectSets(
	info: BuildInfo,
	sel: SetSelection = {},
): BuildInfo["active"] {
	const pick = (
		wanted: string | undefined,
		active: string,
		list: SetRef[],
		kind: string,
	) => {
		const id = wanted ?? active;
		if (!list.some((s) => s.id === id)) {
			const known = list
				.map((s) => `${cleanText(s.id)} "${cleanText(s.title)}"`)
				.join(", ");
			throw new ParseError(
				`No ${kind} with id ${cleanText(id)}. Available: ${known}`,
			);
		}
		return id;
	};
	return {
		specId: pick(sel.specId, info.active.specId, info.specs, "passive tree"),
		skillSetId: pick(
			sel.skillSetId,
			info.active.skillSetId,
			info.skillSets,
			"skill set",
		),
		itemSetId: pick(
			sel.itemSetId,
			info.active.itemSetId,
			info.itemSets,
			"item set",
		),
		configSetId: pick(
			sel.configSetId,
			info.active.configSetId,
			info.configSets,
			"config set",
		),
	};
}
