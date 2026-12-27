/** R-11-top (spec/R-11.md "Top differences detail"): a readable label, both sides and mods for a ranked entry. */
import { placeText } from "../compare/jewel-places.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	GroupPairRef,
	Row,
} from "../compare/types.ts";
import { itemAnoints } from "../diff/anoints.ts";
import {
	gemSideName,
	isGroupOn,
	type SkillGroupUnit,
	supportRole,
} from "../diff/skills.ts";
import { type ItemFact, rawItemText } from "../diff/types.ts";
import { configValueText, humanizeId, readerNames } from "./names.ts";
import { pathTitle } from "./path-cards.ts";
import { itemPlace, jewelPlace, placedJewel } from "./place-label.ts";
import {
	socketNodeNames,
	treeUnitLabel,
	weaponSetNodeLabel,
} from "./tree-label.ts";

export type TopDetail = {
	label: string;
	guide: string[];
	user: string[];
	mods?: string[];
	/** How many mod lines differ in all; set only when `mods` does not list every one. */
	modsTotal?: number;
	/** R-11-card: the combined measurement that also covers this card's row, as `Label: text` lines. */
	remarks?: string[];
	/** R-11-top-merge: set when the same support gem in other groups was folded into this card. */
	note?: string;
};

/** Lines of an item text that name the item's state, not a mod. */
export const ITEM_STATE_LINES: ReadonlySet<string> = new Set([
	"Corrupted",
	"Twice Corrupted",
	"Mirrored",
]);

export const MAX_MODS = 4;
/** Unique-vs-unique swaps: differing explicit lines shown per side (Guide / You), no MAX_MODS cap. */
export const MAX_UNIQUE_EXPLICIT_PER_SIDE = 8;

function uniq(values: readonly string[]): string[] {
	return [...new Set(values.filter((v) => v.length > 0))];
}

function setNumber(slot: string): 1 | 2 | 3 {
	if (/\sset 3$/i.test(slot)) return 3;
	if (/\sswap$/i.test(slot)) return 2;
	return 1;
}

function itemName(item: ItemFact | null | undefined): string[] {
	return item ? [item.name] : [];
}

/** Mod lines of an item text (after the implicit-count line, without PoB tags), flagged implicit or explicit. */
function modLinesTagged(item: ItemFact): { line: string; implicit: boolean }[] {
	const lines = item.text
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	const impl = lines.findIndex((l) => /^Implicits:\s*\d+$/.test(l));
	const count =
		impl === -1 ? 0 : Number((lines[impl] as string).replace(/\D/g, ""));
	const body = impl === -1 ? lines.slice(3) : lines.slice(impl + 1);
	const out: { line: string; implicit: boolean }[] = [];
	for (const [i, l] of body.entries()) {
		const line = l.replace(/^(\{[^}]*\})+/, "").trim();
		const implicit = i < count;
		const last = out.at(-1);
		// PoB's mod data holds some mods as two lines; no mod of it starts with a small letter, so such a line
		// ends the one above, unless it is a sentence of its own among the uncounted ones (lua/uncounted.lua).
		// A rune repeats "Bonded: " on both halves, and a half may start with a capital ("per / Rune Socketed"): then
		// the uncounted sentence says the two are one. Two Bonded lines are most often two mods.
		const rest = line.replace(/^Bonded: /, "");
		if (
			last?.implicit === implicit &&
			(item.uncounted?.includes(`${last.line} ${rest}`) ||
				(/^\p{Ll}/u.test(line) && !item.uncounted?.includes(line)))
		)
			last.line += ` ${rest}`;
		else if (line.length > 0 && !ITEM_STATE_LINES.has(line))
			out.push({ line, implicit });
	}
	return out;
}

/** Guide/You alternation of two line lists. */
function alternate(gOnly: string[], uOnly: string[]): string[] {
	const out: string[] = [];
	for (let i = 0; i < Math.max(gOnly.length, uOnly.length); i++) {
		if (i < gOnly.length) out.push(gOnly[i] as string);
		if (i < uOnly.length) out.push(uOnly[i] as string);
	}
	return out;
}

const isUnique = (item: ItemFact | null | undefined): boolean =>
	item !== null &&
	item !== undefined &&
	/^Rarity:\s*UNIQUE\s*$/m.test(item.text);

/** Differing mod lines split into explicit and implicit groups (item order, Guide/You alternation). */
function itemModGroups(
	guide: ItemFact | null | undefined,
	user: ItemFact | null | undefined,
): { explicit: string[]; implicit: string[] } {
	const g = guide ? modLinesTagged(guide) : [];
	const u = user ? modLinesTagged(user) : [];
	const gSet = new Set(g.map((m) => m.line));
	const uSet = new Set(u.map((m) => m.line));
	const side = (
		list: typeof g,
		other: Set<string>,
		implicit: boolean,
		prefix: string,
	) =>
		list
			.filter((m) => m.implicit === implicit && !other.has(m.line))
			.map((m) => `${prefix}${m.line}`);
	const group = (implicit: boolean) =>
		alternate(
			side(g, uSet, implicit, "Guide has: "),
			side(u, gSet, implicit, "You have: "),
		);
	return { explicit: group(false), implicit: group(true) };
}

/** Differing mod lines, explicit mods before implicit ones (item order within each group). */
export function itemMods(
	guide: ItemFact | null | undefined,
	user: ItemFact | null | undefined,
): string[] {
	const m = itemModGroups(guide, user);
	return [...m.explicit, ...m.implicit];
}

/** Keeps at most `max` lines per side, preserving order. */
function capPerSide(lines: string[], max: number): string[] {
	let g = 0;
	let u = 0;
	return lines.filter((l) =>
		l.startsWith("Guide has: ") ? ++g <= max : ++u <= max,
	);
}

function allocText(mode: number): string {
	return mode === 1
		? "weapon set 1"
		: mode === 2
			? "weapon set 2"
			: mode === 3
				? "weapon set 3"
				: "main tree";
}

function setsText(s: { set1: boolean; set2: boolean; set3?: boolean }): string {
	if (s.set3 !== undefined) {
		const on = [s.set1, s.set2, s.set3].flatMap((v, i) => (v ? [i + 1] : []));
		if (on.length === 0) return "no weapon set";
		if (on.length === 3) return "all three weapon sets";
		return `weapon set${on.length > 1 ? "s" : ""} ${on.join(" and ")}`;
	}
	if (s.set1 && s.set2) return "both weapon sets";
	if (s.set1) return "weapon set 1";
	if (s.set2) return "weapon set 2";
	return "no weapon set";
}

type Piece = {
	label: string;
	guide: string[];
	user: string[];
	mods: string[];
	/** Set for item/jewel pieces; `unique` when both sides are unique items. */
	groups?: { explicit: string[]; implicit: string[]; unique: boolean };
};

function pieceOfItems(
	label: string,
	guide: ItemFact | null | undefined,
	user: ItemFact | null | undefined,
): Piece {
	const g = itemModGroups(guide, user);
	return {
		label,
		guide: itemName(guide),
		user: itemName(user),
		mods: [...g.explicit, ...g.implicit],
		groups: { ...g, unique: isUnique(guide) && isUnique(user) },
	};
}

function gemNames(
	group: { gems: { name: string; enabled: boolean }[] } | null,
): string[] {
	return group ? group.gems.filter((g) => g.enabled).map((g) => g.name) : [];
}

/** One side of a skill group: its gems, or the group alone when that side has it disabled (R-08-group-toggle). */
function groupGems(u: SkillGroupUnit, side: "guide" | "user"): string[] {
	const group = u[side];
	return u.op === "toggle" && group && !isGroupOn(group)
		? [`${side === "user" ? "your" : "the"} ${u.name} group (disabled)`]
		: gemNames(group);
}

function pieceOf(u: ClassifiedUnit, compare: CompareReport): Piece {
	const none = { guide: [], user: [], mods: [] };
	switch (u.kind) {
		case "item":
			return pieceOfItems(itemPlace(u), u.guide, u.user);
		case "jewel":
			return pieceOfItems(`Jewel (socket ${jewelPlace(u)})`, u.guide, u.user);
		case "anoint":
			return {
				label: `Anoint on ${u.slot}`,
				guide: [u.notable],
				user: u.user ? itemAnoints(rawItemText(u.user)) : [],
				mods: [],
			};
		case "skill-group":
			return {
				label: `Skill group: ${u.name || (u.key ? readerNames(compare).skill(u.key) : "unnamed")}`,
				guide: groupGems(u, "guide"),
				user: groupGems(u, "user"),
				mods: [],
			};
		case "support": {
			const grp = readerNames(compare).group(u) || "a skill group";
			// A paired swap entry carries one member unit; its note names both gems.
			const swap =
				u.measuredBy === "loop" && u.note
					? /^swap (.+) for (.+)$/.exec(u.note)
					: null;
			const guide = u.guide
				? [gemSideName(u.guide)]
				: swap
					? [swap[2] as string]
					: u.op === "add"
						? [u.name]
						: [];
			const user = u.user
				? [gemSideName(u.user)]
				: swap
					? [swap[1] as string]
					: u.op === "remove"
						? [u.name]
						: [];
			return {
				label: `Support gems in ${grp}`,
				guide,
				user,
				mods: [],
			};
		}
		case "gem-level": {
			const side = (s: {
				level: number;
				corruptLevel: number;
				effectiveLevel: number;
				quality: number;
			}) =>
				`${u.name} level ${s.effectiveLevel}${s.corruptLevel ? ` (${s.level} ${s.corruptLevel > 0 ? "+" : "-"}${Math.abs(s.corruptLevel)} corruption)` : ""}, quality ${s.quality}`;
			return {
				label: `Gem level: ${u.name}`,
				guide: [side(u.guide)],
				user: [side(u.user)],
				mods: [],
			};
		}
		case "tree": {
			const nodeNames = socketNodeNames(compare) ?? {};
			const name = treeUnitLabel(
				{ ...u, nodes: u.name ? u.nodes : u.nodes.slice(0, 3) },
				nodeNames,
				compare.weaponSetMapping,
			);
			const nameCount =
				u.nodes.length > 1 ? `${name} (${u.nodes.length} nodes)` : name;
			return {
				label: u.nodes.length > 1 ? pathTitle(u, compare) : `Passives: ${name}`,
				guide: u.op === "add" ? [nameCount] : [],
				user: u.op === "remove" ? [nameCount] : [],
				mods: [],
			};
		}
		case "ascendancy":
			return {
				label: `Ascendancy: ${u.name}`,
				guide: u.op === "add" ? [u.name] : [],
				user: u.op === "remove" ? [u.name] : [],
				mods: [],
			};
		case "attribute":
			return {
				label: `Attribute choice: ${u.name}`,
				guide: u.guide ? [u.guide] : [],
				user: u.user ? [u.user] : [],
				mods: [],
			};
		case "passive-choice":
			return {
				label: `Passive choice: ${u.name}`,
				guide: [u.guide.name],
				user: [u.user.name],
				mods: [],
			};
		case "config":
			return {
				label: readerNames(compare).config(u.key) ?? humanizeId(u.key),
				guide: [configValueText(u.guide)],
				user: [configValueText(u.user)],
				mods: [],
			};
		case "custom-mods":
			return {
				label: "Custom mods",
				guide: u.guide.map((b) => b.title),
				user: u.user.map((b) => b.title),
				mods: [],
			};
		case "weapon-set-node":
			return {
				label: `Weapon-set allocation: ${weaponSetNodeLabel(u, compare.tree?.nodeNames)}`,
				guide: [allocText(u.guide)],
				user: [allocText(u.user)],
				mods: [],
			};
		case "weapon-set-group":
			return {
				label: `Weapon-set skill group: ${u.name || u.key || "unnamed"}`,
				guide: [setsText(u.guide)],
				user: [setsText(u.user)],
				mods: [],
			};
		default:
			return { label: "", ...none };
	}
}

function itemsLabel(units: readonly ClassifiedUnit[]): string {
	const items = units.filter((u) => u.kind === "item");
	const slots = uniq(
		items.map((u) =>
			u.place ? `${itemPlace(u)} (${placeText(u.place)})` : itemPlace(u),
		),
	);
	const pairs = uniq(
		items
			.filter((u) => u.userSlot !== undefined)
			.map(
				(u) =>
					`your set ${setNumber(u.userSlot as string)} = guide's set ${setNumber(u.slot)}`,
			),
	);
	const weaponsOnly = slots.every((s) => s.startsWith("Weapon "));
	const base = slots.length > 1 && weaponsOnly ? "Weapons" : slots.join(" + ");
	return pairs.length > 0 ? `${base} (${pairs.join(", ")})` : base;
}

function jewelsLabel(units: readonly ClassifiedUnit[]): string {
	const ids = uniq(
		units.flatMap((u) => (u.kind === "jewel" ? [jewelPlace(u)] : [])),
	);
	return `${ids.length === 1 ? "Jewel" : "Jewels"} (${ids.length === 1 ? "socket" : "sockets"} ${ids.join(", ")})`;
}

/**
 * A PoB Compare config row name "<label>  (<before> -> <after>)": before is the user's value, after the guide's
 * (the Compare tab shows your build with the guide's value applied). Values lose their own outer parentheses.
 */
export function parseConfigRowName(
	name: string,
): { label: string; user: string; guide: string } | undefined {
	const m = /^(.*?)\s*\((.+?) -> (.+)\)$/.exec(name.trim());
	if (!m) return undefined;
	const bare = (v: string) => v.trim().replace(/^\((.*)\)$/, "$1");
	const label = (m[1] ?? "").trim();
	if (!label) return undefined;
	return { label, user: bare(m[2] ?? ""), guide: bare(m[3] ?? "") };
}

/** A Compare row's name; a config row's values without PoB's double parentheses: "Rage (30 -> not set)". */
export function rowDisplayName(row: {
	category: string;
	name: string;
}): string {
	const cfg =
		row.category === "Config" ? parseConfigRowName(row.name) : undefined;
	return cfg ? `${cfg.label} (${cfg.user} -> ${cfg.guide})` : row.name;
}

function humanKeyLabel(key: string, fallback: string): string {
	const sep = key.indexOf(":");
	const kind = key.slice(0, sep);
	const rest = key.slice(sep + 1);
	if (kind === "slot") return rest;
	if (kind === "node") return `Passive: ${fallback}`;
	if (kind === "jewel") return `Jewel (socket ${rest})`;
	return fallback;
}

/** Compare row keys (`Candidate.key`) that add something of the guide's; a `config:` row only changes a setting. */
const GUIDE_THING_KEY = /^(node|slot|jewel|group|support|ambiguous):/;

const setKeyOf = (u: ClassifiedUnit): string =>
	u.measuredBy === "loop" ? (u.setKey ?? "") : "";

const claimsOf = (rowKey: string, compare: CompareReport): ClassifiedUnit[] =>
	compare.units.filter(
		(u) =>
			(u.measuredBy === "compare" || u.measuredBy === "loop") &&
			(u.rowKeys ?? []).includes(rowKey),
	);

/** The paired user group of a `group:` row, as its support units name it; undefined when it has none. */
function pairOfGroupRow(
	rowKey: string,
	compare: CompareReport,
): GroupPairRef | undefined {
	if (!rowKey.startsWith("group:")) return undefined;
	for (const u of claimsOf(rowKey, compare)) {
		if (u.kind === "support")
			return { groupKey: u.groupKey, groupOccurrence: u.groupOccurrence };
	}
	return compare.groupRowPairs?.[rowKey];
}

/** R-11-card: the units a Compare row's own change is made of, never those of a loop measurement that only claims the row. */
export function rowUnits(
	rowKey: string,
	compare: CompareReport,
): ClassifiedUnit[] {
	if (rowKey.startsWith("slot:")) {
		const slot = rowKey.slice(5);
		// An unplaced unit's slot is the guide's, not the user's (R-07); a placed charm is not the one Compare put there.
		return compare.units.filter(
			(u) => u.kind === "item" && u.slot === slot && !u.unplaced && !u.place,
		);
	}
	const pair = pairOfGroupRow(rowKey, compare);
	if (pair) {
		// Compare adds the guide's group: what changes is every gem the user's group lacks or has switched off,
		// active ones included.
		return compare.units.filter(
			(u) =>
				u.kind === "support" &&
				(u.op === "add" || (u.op === "toggle" && u.user?.enabled === false)) &&
				u.guide?.enabled !== false &&
				u.groupKey === pair.groupKey &&
				u.groupOccurrence === pair.groupOccurrence,
		);
	}
	const claims = claimsOf(rowKey, compare);
	const support = /^support:\d+:(.+?)(?:#(\d+))?$/.exec(rowKey);
	if (support) {
		const added = claims.filter(
			(u) => u.kind === "support" && u.op === "add" && u.name === support[1],
		);
		const nth = added.filter(
			(u) => u.kind === "support" && u.occurrence === Number(support[2] ?? "1"),
		);
		if (added.length > 0) return nth.length > 0 ? nth : added;
	}
	const own = claims.filter((u) => u.measuredBy === "compare");
	if (own.length > 0) return own;
	if (claims.length === 0 && rowKey.startsWith("jewel:")) {
		// A jewel measured only with the sockets its parent grants claims no row; its unit still has both sides.
		return compare.units.filter(
			(u) =>
				u.kind === "jewel" && !u.unplaced && `jewel:${u.nodeId}` === rowKey,
		);
	}
	return claims;
}

/** R-11-card: title and sides of a `group:` row whose guide group is paired with one of the user's. */
function pairedGroupCard(
	pair: GroupPairRef,
	units: readonly ClassifiedUnit[],
	rowName: string,
	compare: CompareReport,
): Pick<TopDetail, "label" | "guide" | "user"> {
	const name = readerNames(compare).group(pair);
	const yours = name ? `your ${name} group` : "your group";
	const gems = units.flatMap((u) => (u.kind === "support" ? [u] : []));
	const missing = gems.filter((u) => u.op === "add").map((u) => u.name);
	const off = gems.filter((u) => u.op === "toggle").map((u) => u.name);
	if (gems.length === 0) {
		const groupOff = compare.units.some(
			(u) =>
				u.kind === "skill-group" &&
				u.op === "toggle" &&
				u.key === pair.groupKey &&
				u.occurrence === pair.groupOccurrence &&
				u.user !== null &&
				!isGroupOn(u.user),
		);
		return {
			label: rowName,
			guide: [rowName],
			user: [groupOff ? `${yours} (disabled)` : yours],
		};
	}
	const without =
		missing.length === 0
			? []
			: off.length === 0
				? [`${yours}, without these gems`]
				: [`${yours} without ${missing.join(", ")}`];
	return {
		label: name ? `Skill group: ${name}` : rowName,
		guide: uniq(gems.map((u) => u.name)),
		user: [...uniq(off).map((n) => `${n} (disabled)`), ...without],
	};
}

/** A loop measurement that covers a Compare row and changes more than it. */
export type CombinedMeasurement = {
	/** What it changes, for a line's label and inside a sentence. */
	label: string;
	together: string;
	/** All of it, as the thing a part is weighed against. */
	whole: string;
	gainsMore: string;
	setKey: string;
	/** What the row alone changes. */
	alone: string;
	dpsPercent: number;
	ehpPercent: number;
	ehpNotMeasured?: true;
	ehpNotMeasuredSet?: 1 | 2;
};

/** A jewel that opens sockets, measured together with the jewels for them; its units claim no row. */
export const isJewelSet = (setKey: string): boolean =>
	setKey.startsWith("jewelset:");

const jewelOfSet = (rowKey: string, compare: CompareReport) =>
	compare.units.find(
		(u) =>
			u.kind === "jewel" &&
			`jewel:${u.nodeId}` === rowKey &&
			isJewelSet(setKeyOf(u)),
	);

/** R-11-card: the item-set, support swap or jewel set that also covers `rowKey`, if one was measured. */
export function combinedMeasurement(
	rowKey: string,
	compare: CompareReport,
): CombinedMeasurement | undefined {
	const unit =
		claimsOf(rowKey, compare).find((u) =>
			/^(slotset|gem-set-swap|gem-swap):/.test(setKeyOf(u)),
		) ?? jewelOfSet(rowKey, compare);
	if (unit?.measuredBy !== "loop") return undefined;
	const setKey = setKeyOf(unit);
	let words: Pick<
		CombinedMeasurement,
		"label" | "together" | "whole" | "gainsMore" | "alone"
	>;
	if (setKey.startsWith("slotset:")) {
		const slots = setKey.slice("slotset:".length).split("+");
		const what = slots.every((s) => s.startsWith("Ring "))
			? "both rings"
			: slots.join(" and ");
		words = {
			label: `${what.charAt(0).toUpperCase()}${what.slice(1)} together`,
			together: `if you change ${what} together`,
			whole: `${what} together`,
			gainsMore: `${what} together gain more`,
			alone: `changing ${rowKey.slice("slot:".length)} alone`,
		};
	} else if (unit.kind === "jewel") {
		words = {
			label: "Whole jewel set",
			together: "if you use the whole jewel set",
			whole: "the whole jewel set",
			gainsMore: "the whole jewel set gains more",
			alone: `using ${unit.guide?.name} alone`,
		};
	} else {
		const names = (role: "add" | "remove") =>
			compare.units
				.flatMap((u) =>
					u.kind === "support" &&
					supportRole(u) === role &&
					setKeyOf(u) === setKey
						? [u.name]
						: [],
				)
				.join(", ");
		words = {
			label: `Support swap (your ${names("remove")} for ${names("add")})`,
			together: "if you make the whole support swap",
			whole: "the whole support swap",
			gainsMore: "the whole support swap gains more",
			alone: rowKey.startsWith("group:")
				? "adding the guide's gems alone"
				: `adding ${rowUnits(rowKey, compare)
						.flatMap((u) => (u.kind === "support" ? [u.name] : []))
						.join(", ")} alone`,
		};
	}
	return {
		...words,
		setKey,
		dpsPercent: unit.dpsPct,
		ehpPercent: unit.ehpPct,
		...(unit.ehpNotMeasured ? { ehpNotMeasured: true as const } : {}),
		...(unit.ehpNotMeasuredSet !== undefined
			? { ehpNotMeasuredSet: unit.ehpNotMeasuredSet }
			: {}),
	};
}

/** Mods of an entry: capped at MAX_MODS, except unique-vs-unique explicit lines (per-side cap). */
function entryMods(pieces: readonly Piece[]): string[] {
	const withMods = pieces.filter((p) => p.mods.length > 0);
	if (withMods.length > 0 && withMods.every((p) => p.groups?.unique === true)) {
		const explicit = capPerSide(
			withMods.flatMap((p) => p.groups?.explicit ?? []),
			MAX_UNIQUE_EXPLICIT_PER_SIDE,
		);
		const implicit = withMods.flatMap((p) => p.groups?.implicit ?? []);
		return [
			...explicit,
			...implicit.slice(0, Math.max(0, MAX_MODS - explicit.length)),
		];
	}
	return pieces.flatMap((p) => p.mods).slice(0, MAX_MODS);
}

/**
 * Detail for one ranked entry. `members` are the entry's own units (loop entries); compare entries
 * find theirs by Compare row key.
 */
export function buildEntryDetail(
	entry: { source: "compare" | "loop"; key: string; name: string },
	compare: CompareReport,
	members?: readonly ClassifiedUnit[],
	row?: Row,
): TopDetail {
	let units: readonly ClassifiedUnit[] = members ?? [];
	if (entry.source === "compare") {
		// The row's own change: a support unit's "swap X for Y" note belongs to the loop measurement.
		units = rowUnits(entry.key, compare).map((u) =>
			u.kind === "support" && u.measuredBy === "loop"
				? { ...u, note: undefined }
				: u,
		);
	}
	units = units.filter((u) => u.kind !== undefined);
	const pieces = units.map((u) => pieceOf(u, compare));
	const labels: string[] = [];
	if (units.some((u) => u.kind === "item")) labels.push(itemsLabel(units));
	if (units.some((u) => u.kind === "jewel")) labels.push(jewelsLabel(units));
	for (let i = 0; i < units.length; i++) {
		const k = (units[i] as ClassifiedUnit).kind;
		if (k !== "item" && k !== "jewel") labels.push((pieces[i] as Piece).label);
	}
	let label = uniq(labels).join("; ");
	if (label.length === 0) {
		label = humanKeyLabel(entry.key, row?.name ?? entry.name);
	}
	// A config row without a unit: the title is the option text, the two values come from the row's own "(you -> guide)" tail.
	const cfg =
		units.length === 0 && entry.key.startsWith("config:")
			? parseConfigRowName(row?.name ?? entry.name)
			: undefined;
	if (cfg) label = cfg.label;
	// A Compare tree row measured through a multi-node unit: the unit's label is the same for every row of that
	// unit, so the card is titled with the row's own node (R-11-top, cards must be told apart).
	const nodeRow =
		entry.source === "compare" &&
		/^node:\d+$/.test(entry.key) &&
		units.length > 0 &&
		units.every((u) => u.kind === "tree")
			? (row?.name ?? entry.name).trim()
			: "";
	if (nodeRow) label = `Passives: ${nodeRow}`;
	const rowName = (row?.name ?? entry.name).trim();
	const pair =
		entry.source === "compare" ? pairOfGroupRow(entry.key, compare) : undefined;
	const group = pair
		? pairedGroupCard(pair, units, rowName, compare)
		: undefined;
	if (group) label = group.label;
	label = label.replaceAll("`", "'");
	const mods = entryMods(pieces);
	const modsTotal = pieces.reduce((n, p) => n + p.mods.length, 0);
	let guide = uniq(pieces.flatMap((p) => p.guide));
	let user = uniq(pieces.flatMap((p) => p.user));
	if (nodeRow) {
		// The row measures this node alone, so the sides name it alone, never its path (R-11-card). The row's name
		// already says its weapon set (`nameNodeRow`).
		const name = (op: "add" | "remove") =>
			units.some((u) => u.kind === "tree" && u.op === op) ? [nodeRow] : [];
		guide = name("add");
		user = name("remove");
	}
	if (cfg) {
		guide = [cfg.guide];
		user = [cfg.user];
	}
	if (group) {
		guide = group.guide;
		user = group.user;
	}
	if (units.length > 0 && guide.length === 0 && user.length === 0) {
		// Never two "(none)" sides for an entry with member units: name the units.
		for (const u of units) {
			const name = "name" in u && typeof u.name === "string" ? u.name : "";
			if (!name) continue;
			if ("op" in u && u.op === "remove") user.push(name);
			else guide.push(name);
		}
		guide = uniq(guide);
		user = uniq(user);
	}
	if (
		entry.source === "compare" &&
		GUIDE_THING_KEY.test(entry.key) &&
		guide.length === 0 &&
		user.length === 0
	) {
		// No unit describes the row (a group the guide's items or tree grant): Compare's own name is the guide's
		// thing it adds; a group's name lists its gems.
		guide = uniq(
			entry.key.startsWith("group:") ? rowName.split(" + ") : [rowName],
		);
	}
	return {
		label,
		guide,
		user,
		...(mods.length > 0 ? { mods } : {}),
		...(mods.length > 0 && modsTotal > mods.length ? { modsTotal } : {}),
		...placedJewel(row?.place),
	};
}
