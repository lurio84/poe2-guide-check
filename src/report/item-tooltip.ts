/**
 * R-11-html item tooltips: parses a PoB item text and lays out the property block the way the game tooltip
 * does (class, Quality, defences, other properties, Item Level, then "Requires: Level N", then rune effects and
 * implicits, then explicits). The page script only prints this model; order and wording are decided here.
 */
import type { ItemFact } from "../diff/types.ts";
import { ITEM_STATE_LINES } from "./top-detail.ts";

export type ParsedMod = { text: string; norm: string; badges: string[] };
/** One property line: label, value, augmented (shown blue, like the game's raised values). */
export type ItemProp = [label: string, value: string, augmented: 0 | 1];
export type ParsedItem = {
	rarity: string;
	name: string;
	base: string;
	/** raw base-property lines of the item text ("Evasion: 805", "Item Level: 81", ...) */
	meta: string[];
	/** rune / idol / soul core names (`Rune:` lines) */
	runes: string[];
	implicits: ParsedMod[];
	explicits: ParsedMod[];
	/** "Corrupted", "Twice Corrupted", "Mirrored": printed under the mods, never as mods */
	states: string[];
};
/** What the page prints for one item (tooltip order, see `itemTooltip`). */
export type TooltipItem = {
	rarity: string;
	name: string;
	base: string;
	/** item class line ("Body Armour", "Ring"), null when the slot does not name one (weapons) */
	cls: string | null;
	props: ItemProp[];
	/** "Level 73"; null when hidden or unknown */
	req: string | null;
	sockets: number;
	/** rune, idol and soul core effects; a single "Runes: …" line when the text names runes but no effects */
	runeMods: ParsedMod[];
	implicits: ParsedMod[];
	explicits: ParsedMod[];
	/** "Corrupted", "Twice Corrupted", "Mirrored": printed under the mods, never as mods */
	states: string[];
};

const DROP_META_PREFIXES = [
	"Unique ID:",
	// Catalyst type and quality are item metadata, not mod lines (seen on the F6/F7 1.0 fixtures, 2026-12-21).
	"Catalyst:",
	"CatalystQuality:",
	// PoB2 868135a writes the base metadata id into every item text (not a mod line).
	"Base Type Id:",
	"Charm Slots:",
	"League:",
	"Crafted:",
	"Prefix:",
	"Suffix:",
	"Variant:",
	"Selected Variant:",
	"ArmourBasePercentile:",
	"EvasionBasePercentile:",
	"EnergyShieldBasePercentile:",
	"WardBasePercentile:",
];
const KEEP_META_PREFIXES = [
	"Item Level:",
	"Quality:",
	"Sockets:",
	"LevelReq:",
	"Armour:",
	"Evasion:",
	"Energy Shield:",
	"Ward:",
	"Spirit:",
	"Radius:",
	"Limited to:",
	"Charm:",
	"Uses:",
];
const BADGES = [
	"rune",
	"enchant",
	"fractured",
	"desecrated",
	"crafted",
	"mutated",
];

function cleanModLine(line: string): ParsedMod {
	const badges: string[] = [];
	for (const m of line.matchAll(/\{([^}]+)\}/g)) {
		const tag = (m[1] ?? "").toLowerCase();
		if (BADGES.includes(tag)) badges.push(tag);
	}
	const text = line
		.replace(/\{[^}]+\}/g, "")
		.replace(/\s+/g, " ")
		.trim();
	return { text, norm: text.toLowerCase(), badges };
}

function isMetaLine(l: string): boolean {
	return (
		l.startsWith("Implicits:") ||
		l.startsWith("Rune:") ||
		DROP_META_PREFIXES.some((p) => l.startsWith(p)) ||
		KEEP_META_PREFIXES.some((p) => l.startsWith(p))
	);
}

export function parseItemText(
	item: ItemFact | null | undefined,
): ParsedItem | null {
	if (!item?.text) return null;
	const lines = item.text
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	if (lines.length === 0) return null;
	let idx = 0;
	let rarity = (item.rarity || "NORMAL").toUpperCase();
	if (lines[0]?.startsWith("Rarity:")) {
		rarity = lines[0].slice("Rarity:".length).trim().toUpperCase();
		idx++;
	}
	let name = item.name || "—";
	let base = "";
	const at = (k: number) => lines[k] ?? "";
	if (idx < lines.length && !isMetaLine(at(idx))) name = at(idx++);
	if (
		(rarity === "RARE" || rarity === "UNIQUE") &&
		idx < lines.length &&
		!isMetaLine(at(idx))
	) {
		base = at(idx++);
	}
	const out: ParsedItem = {
		rarity,
		name,
		base,
		meta: [],
		runes: [],
		implicits: [],
		explicits: [],
		states: [],
	};
	let implicitsCount = 0;
	let foundImplicits = false;
	for (; idx < lines.length; idx++) {
		const line = at(idx);
		if (ITEM_STATE_LINES.has(line)) {
			out.states.push(line);
		} else if (foundImplicits) {
			if (out.implicits.length < implicitsCount)
				out.implicits.push(cleanModLine(line));
			else out.explicits.push(cleanModLine(line));
		} else if (line.startsWith("Implicits:")) {
			implicitsCount =
				Number.parseInt(line.slice("Implicits:".length).trim(), 10) || 0;
			foundImplicits = true;
		} else if (line.startsWith("Rune:")) {
			out.runes.push(line.slice("Rune:".length).trim());
		} else if (KEEP_META_PREFIXES.some((p) => line.startsWith(p))) {
			out.meta.push(line);
		} else if (!DROP_META_PREFIXES.some((p) => line.startsWith(p))) {
			out.explicits.push(cleanModLine(line));
		}
	}
	return out;
}

/** Item class named by an equipment slot ("Ring 2" -> "Ring"); null for weapon and off-hand slots. */
export function itemClassOfSlot(slot: string): string | null {
	const s = slot
		.replace(/^your /, "")
		.replace(/ Swap$/, "")
		.trim();
	if (/^Jewel socket\b/.test(s)) return "Jewel";
	if (/^Ring\b/.test(s)) return "Ring";
	if (/^Charm\b/.test(s)) return "Charm";
	if (/^Flask\b/.test(s)) return "Flask";
	const fixed = ["Body Armour", "Gloves", "Boots", "Helmet", "Belt", "Amulet"];
	return fixed.includes(s) ? s : null;
}

const DEFENCES: readonly [key: string, label: string, mod: RegExp][] = [
	["Armour", "Armour", /\bArmour\b/i],
	["Evasion", "Evasion Rating", /\bEvasion\b/i],
	["Energy Shield", "Energy Shield", /\bEnergy Shield\b/i],
	["Ward", "Ward", /\bWard\b/i],
];
const OTHER_PROPS = ["Spirit", "Charm", "Uses", "Radius", "Limited to"];

const split = (line: string): [string, string] => {
	const i = line.indexOf(":");
	return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
};

/** Quality, defences (blue when quality or a mod raises them), then the other base properties. */
function baseProps(
	meta: ReadonlyMap<string, string>,
	mods: readonly ParsedMod[],
): ItemProp[] {
	const quality = Number.parseFloat(meta.get("Quality") ?? "");
	const props: ItemProp[] = [];
	if (quality > 0) props.push(["Quality", `+${quality}%`, 1]);
	const raises = (re: RegExp) =>
		mods.some((m) => re.test(m.text) && /(increased|^\+\d+ to)/i.test(m.text));
	for (const [key, label, re] of DEFENCES) {
		const v = meta.get(key);
		if (v !== undefined)
			props.push([label, v, quality > 0 || raises(re) ? 1 : 0]);
	}
	for (const k of OTHER_PROPS) {
		const v = meta.get(k);
		if (v !== undefined) props.push([k, v, 0]);
	}
	return props;
}

/**
 * Tooltip model of one item. `pair` is the item in the same position on the other side: Item Level and
 * LevelReq are shown only when the pair has them with another value.
 */
export function itemTooltip(
	slot: string,
	it: ParsedItem,
	pair: ParsedItem | null,
): TooltipItem {
	const meta = new Map(it.meta.map(split));
	const pairMeta = new Map((pair?.meta ?? []).map(split));
	const shown = (k: string) => {
		const v = meta.get(k);
		const p = pairMeta.get(k);
		return v !== undefined && p !== undefined && p !== v ? v : undefined;
	};
	const allMods = [...it.implicits, ...it.explicits];
	const props = baseProps(meta, allMods);
	const ilvl = shown("Item Level");
	if (ilvl !== undefined) props.push(["Item Level", ilvl, 0]);
	const lvl = Number.parseInt(shown("LevelReq") ?? "", 10);
	const sockets = (meta.get("Sockets") ?? "").split(/[\s-]+/).filter(Boolean);
	const isRune = (m: ParsedMod) => m.badges.includes("rune");
	const runeMods = allMods.filter(isRune);
	if (runeMods.length === 0 && it.runes.length > 0) {
		const text = `Runes: ${it.runes.join(", ")}`;
		runeMods.push({ text, norm: text.toLowerCase(), badges: ["rune"] });
	}
	return {
		rarity: it.rarity,
		name: it.name,
		base: it.base,
		cls: itemClassOfSlot(slot),
		props,
		req: lvl > 0 ? `Level ${lvl}` : null,
		sockets: sockets.length,
		runeMods,
		implicits: it.implicits.filter((m) => !isRune(m)),
		explicits: it.explicits.filter((m) => !isRune(m)),
		states: it.states,
	};
}
