/** R-08-anoint (spec/R-08.md): anoints split from their item. */
import {
	type ItemFact,
	type ItemsFacts,
	rawItemText,
	type TreeFacts,
} from "./types.ts";
import {
	comparedSlots,
	isTwoSetMapping,
	userSlotFor,
	WEAPON_SWAP,
	type WeaponSetMapping,
} from "./weaponsets.ts";

export type AnointUnit = {
	kind: "anoint";
	/** Guide slot whose item carries the anoint (guide weapon-set numbering). */
	slot: string;
	/** The user's own slot, only when it differs from `slot` (renumbered weapon sets). */
	userSlot?: string;
	/** Notable the guide anoint allocates (the guide's casing). */
	notable: string;
	/** The user's item on that slot (null when the slot is empty). */
	user: ItemFact | null;
	/** Every anoint notable on the guide item of that slot, in item order. */
	guideAnoints: string[];
};

/** PoB tags in any order and number, then the notable; a number means jewel sockets (Voices). */
const ANOINT_RE = /^((?:\{[^{}]*\})*)Allocates (?!\d)(.+)$/;
const IMPLICITS_RE = /^Implicits:\s*(\d+)$/;

/** Case-insensitive key for a notable name. */
export const notableKey = (name: string): string => name.trim().toLowerCase();

function anointOfLine(line: string): string | null {
	const m = ANOINT_RE.exec(line.trim());
	if (!m || m[1]?.includes("{disabled}")) return null;
	return m[2]?.trim() || null;
}

/** Notables allocated by the item's anoint lines `Allocates <Notable>`, in item order. */
export function itemAnoints(text: string): string[] {
	const out: string[] = [];
	for (const line of text.split("\n")) {
		const notable = anointOfLine(line);
		if (notable !== null) out.push(notable);
	}
	return out;
}

/** True when both lists hold the same notables, ignoring order and case. */
export function sameAnointSet(
	a: readonly string[],
	b: readonly string[],
): boolean {
	const ka = [...new Set(a.map(notableKey))].sort();
	const kb = [...new Set(b.map(notableKey))].sort();
	return ka.length === kb.length && ka.every((k, i) => k === kb[i]);
}

/**
 * Returns `text` with its anoint lines set to `notables`: existing anoint lines are replaced in
 * place pairwise, extra ones are deleted (Implicits N-1 for each one it counts) and missing ones are
 * inserted after `Implicits: N` (N+1 each). Returns null when lines must be added and there is no
 * Implicits line.
 */
export function setItemAnoints(
	text: string,
	notables: readonly string[],
): string | null {
	const lines = text.split("\n");
	const implicitsIdx = lines.findIndex((l) => IMPLICITS_RE.test(l.trim()));
	const anointCount = lines.filter((l) => anointOfLine(l) !== null).length;
	const toAdd = notables.slice(anointCount);
	if (toAdd.length > 0 && implicitsIdx === -1) return null;
	const implicits = Number(
		IMPLICITS_RE.exec(lines[implicitsIdx]?.trim() ?? "")?.[1] ?? "0",
	);
	const isCounted = (line: string, i: number): boolean =>
		line.includes("{enchant}") ||
		(i > implicitsIdx && i <= implicitsIdx + implicits);
	let delta = toAdd.length;
	const eolOf = (l: string): string => (l.endsWith("\r") ? "\r" : "");
	const out: string[] = [];
	let replaced = 0;
	let implicitsOut = -1;
	lines.forEach((line, i) => {
		if (anointOfLine(line) !== null) {
			const next = notables[replaced];
			replaced += 1;
			if (next !== undefined) {
				out.push(`{enchant}Allocates ${next}${eolOf(line)}`);
			} else if (isCounted(line, i)) delta -= 1;
			return;
		}
		out.push(line);
		if (i === implicitsIdx) {
			implicitsOut = out.length - 1;
			for (const n of toAdd) out.push(`{enchant}Allocates ${n}${eolOf(line)}`);
		}
	});
	const implicitsLine = out[implicitsOut];
	if (delta !== 0 && implicitsLine !== undefined) {
		out[implicitsOut] =
			`Implicits: ${Math.max(0, implicits + delta)}${eolOf(implicitsLine)}`;
	}
	return out.join("\n");
}

/**
 * The user's item anoints after taking guide notable `notable`: it replaces the first user anoint
 * that is not on the guide item (`guideAnoints`), or is added when there is none.
 */
export function anointsWith(
	userAnoints: readonly string[],
	guideAnoints: readonly string[],
	notable: string,
): string[] {
	const guideKeys = new Set(guideAnoints.map(notableKey));
	const out = [...userAnoints];
	const displaced = out.findIndex((a) => !guideKeys.has(notableKey(a)));
	if (displaced === -1) out.push(notable);
	else out[displaced] = notable;
	return out;
}

/**
 * Inactive weapon-set slots: outside the rule-2 case, set 1 is calculated so " Swap" and " Set 3"
 * are inactive; in the rule-2 case (R-33e rule 6), set 3 is active and plain / " Swap" weapon
 * slots are inactive.
 */
const isInactiveWeaponSlot = (
	slot: string,
	mainSkillInSet3: boolean,
): boolean =>
	mainSkillInSet3
		? slot in WEAPON_SWAP
		: slot.endsWith(" Swap") || slot.endsWith(" Set 3");

/**
 * Notable keys the user owns from active sources: anoints on items outside the inactive weapon-set
 * slots, anoints on socketed jewels in allocated active sockets, and tree nodes allocated for both
 * weapon sets or for the active weapon set (allocMode 0 or 1; 0 or 3 in the R-33e rule-2 case).
 */
export function ownedNotables(
	user: ItemsFacts,
	tree: TreeFacts,
	mainSkillInSet3 = false,
): Set<string> {
	const owned = new Set<string>();
	const activeNodes = new Set<number>();
	const activeAllocMode = mainSkillInSet3 ? 3 : 1;
	for (const n of tree.nodes) {
		if (n.allocMode !== 0 && n.allocMode !== activeAllocMode) continue;
		activeNodes.add(n.id);
		// An anoint allocates a main-tree notable: an ascendancy one of the same name is another passive.
		if (n.ascendancy === null) owned.add(notableKey(n.name));
	}
	const addAnoints = (text: string): void => {
		for (const a of itemAnoints(text)) owned.add(notableKey(a));
	};
	for (const entry of user.slots) {
		if (entry.item && !isInactiveWeaponSlot(entry.slot, mainSkillInSet3)) {
			addAnoints(rawItemText(entry.item));
		}
	}
	for (const j of user.jewels) {
		// Ids >= 65536 are item-granted sockets, absent from the tree facts.
		if (j.nodeId >= 65536 || activeNodes.has(j.nodeId))
			addAnoints(rawItemText(j.item));
	}
	return owned;
}

/**
 * One unit per guide item anoint notable the user lacks (no active user source allocates it).
 * `threeSets` as in `diffItems`: two-set comparisons skip the " Set 3" slots.
 */
export function diffAnoints(
	guide: ItemsFacts,
	user: ItemsFacts,
	userTree: TreeFacts,
	mapping: WeaponSetMapping = "identity",
	threeSets: boolean = !isTwoSetMapping(mapping),
	mainSkillInSet3 = false,
): AnointUnit[] {
	const owned = ownedNotables(user, userTree, mainSkillInSet3);
	const userBySlot = new Map<string, ItemFact | null>(
		user.slots.map((e) => [e.slot, e.item]),
	);
	const units: AnointUnit[] = [];
	for (const entry of comparedSlots(guide.slots, threeSets)) {
		if (!entry.item) continue;
		const guideAnoints = itemAnoints(rawItemText(entry.item));
		const userSlot = userSlotFor(entry.slot, mapping);
		const seen = new Set<string>();
		for (const notable of guideAnoints) {
			const key = notableKey(notable);
			if (owned.has(key) || seen.has(key)) continue;
			seen.add(key);
			units.push({
				kind: "anoint",
				slot: entry.slot,
				...(userSlot !== entry.slot ? { userSlot } : {}),
				notable,
				user: userBySlot.get(userSlot) ?? null,
				guideAnoints,
			});
		}
	}
	return units;
}
