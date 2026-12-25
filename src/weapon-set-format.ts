/** R-30: PoB2 v0.25 weaponSet="1|2|3" normalization and active weapon-set-3 refusal. */
import { maskXmlNoise, openTags, ParseError } from "./parse.ts";

export class UnsupportedWeaponSetError extends ParseError {
	constructor(message: string) {
		super(message);
		this.name = "UnsupportedWeaponSetError";
	}
}

/** R-33d rule 2: a build's main skill is computed in the third weapon set (typed so the browser app can show a card). */
export class UnsupportedMainSkillWeaponSetError extends ParseError {
	constructor(message: string) {
		super(message);
		this.name = "UnsupportedMainSkillWeaponSetError";
	}
}

const WEAPON_SET_TAG_RE = /<(Items|ItemSet)(?=[\s/>])[^<>]*>/g;
const WEAPON_SET_ATTR_RE = /\sweaponSet\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const USE_SECOND_ATTR_RE = /(\s)useSecondWeaponSet\s*=\s*(?:"[^"]*"|'[^']*')/g;

function parseIntegerAttr(raw: string | undefined): number | null {
	if (raw === undefined) return null;
	const trimmed = raw.trim();
	if (!/^[+-]?\d+$/.test(trimmed)) return null;
	const n = Number(trimmed);
	return Number.isSafeInteger(n) ? n : null;
}

function weaponSetFromTag(tag: string): number | null {
	const m = WEAPON_SET_ATTR_RE.exec(tag);
	if (!m) return null;
	return parseIntegerAttr(m[1] ?? m[2]);
}

function rewriteUseSecondWeaponSet(
	tag: string,
	wanted: "true" | "false",
): string {
	let written = false;
	const replaced = tag.replace(USE_SECOND_ATTR_RE, (_m, ws: string) => {
		if (written) return "";
		written = true;
		return `${ws}useSecondWeaponSet="${wanted}"`;
	});
	if (written) return replaced;
	return tag.replace(/(\s*\/?>)$/, ` useSecondWeaponSet="${wanted}"$1`);
}

/**
 * R-30: maps integer `weaponSet` (1 -> "false", 2 -> "true") on every real `<Items>` and
 * `<ItemSet>` open tag onto `useSecondWeaponSet` (giving `weaponSet` precedence over any stale
 * value, keeping `weaponSet` itself). Comments, CDATA and `<Notes>` are never touched.
 * Old-format XML (no `weaponSet`) and non-integer values are returned byte-identical.
 */
export function normalizeWeaponSetFormat(xml: string): string {
	if (!xml.includes("weaponSet")) return xml;
	const masked = maskXmlNoise(xml);
	const parts: string[] = [];
	let copied = 0;
	let changed = false;

	for (const m of masked.matchAll(WEAPON_SET_TAG_RE)) {
		const start = m.index;
		const end = start + m[0].length;
		const old = xml.slice(start, end);
		const ws = weaponSetFromTag(old);
		if (ws !== 1 && ws !== 2) continue;
		const next = rewriteUseSecondWeaponSet(old, ws === 2 ? "true" : "false");
		if (next === old) continue;
		if (start > copied) parts.push(xml.slice(copied, start));
		parts.push(next);
		copied = end;
		changed = true;
	}

	if (!changed) return xml;
	if (copied < xml.length) parts.push(xml.slice(copied));
	return parts.join("");
}

/** The item sets saved with weapon set 3 active, which a comparison refuses (`assertNoActiveWeaponSet3`). */
export function weaponSet3ItemSets(xml: string): string[] {
	if (!xml.includes("weaponSet")) return [];
	return openTags(xml, "ItemSet").flatMap((t, i) =>
		parseIntegerAttr(t.weaponSet) === 3 ? [t.id ?? String(i + 1)] : [],
	);
}

/**
 * R-17u: the build as saved on weapon set `set`: written on `<Items>` and on the active `<ItemSet>`, in both formats
 * (PoB2 reads the active item set's, `activeWeaponSet` reads `<Items>`).
 */
export function savedOnWeaponSet(xml: string, set: 1 | 2): string {
	const itemsTag = openTags(xml, "Items")[0];
	const setIds = openTags(xml, "ItemSet").map((t, i) => t.id ?? String(i + 1));
	const active = setIds.indexOf(itemsTag?.activeItemSet ?? setIds[0] ?? "");
	const parts: string[] = [];
	let copied = 0;
	let itemSet = 0;
	for (const m of maskXmlNoise(xml).matchAll(WEAPON_SET_TAG_RE)) {
		if (m[1] === "ItemSet" && itemSet++ !== active) continue;
		const end = m.index + m[0].length;
		const tag = rewriteUseSecondWeaponSet(
			xml.slice(m.index, end),
			set === 2 ? "true" : "false",
		);
		parts.push(
			xml.slice(copied, m.index),
			WEAPON_SET_ATTR_RE.test(tag)
				? tag.replace(WEAPON_SET_ATTR_RE, ` weaponSet="${set}"`)
				: tag.replace(/(\s*\/?>)$/, ` weaponSet="${set}"$1`),
		);
		copied = end;
	}
	return parts.join("") + xml.slice(copied);
}

/**
 * R-30: refuses a build whose effective active item set has `weaponSet="3"` (the `<ItemSet>`
 * named by `<Items activeItemSet>`, or `<Items>` itself when there are no `<ItemSet>` elements).
 * Weapon set 3 on an inactive `<ItemSet>` is allowed.
 */
export function assertNoActiveWeaponSet3(
	xml: string,
	opts: { label: string },
): void {
	if (!xml.includes("weaponSet")) return;
	const itemsTag = openTags(xml, "Items")[0];
	if (!itemsTag) return;
	const itemSets = openTags(xml, "ItemSet");
	let effectiveWeaponSet: string | undefined;
	if (itemSets.length === 0) {
		effectiveWeaponSet = itemsTag.weaponSet;
	} else {
		const activeId = itemsTag.activeItemSet ?? itemSets[0]?.id ?? "1";
		const activeSet = itemSets.find(
			(t, i) => (t.id ?? String(i + 1)) === activeId,
		);
		effectiveWeaponSet = activeSet ? activeSet.weaponSet : itemsTag.weaponSet;
	}
	if (parseIntegerAttr(effectiveWeaponSet) === 3) {
		throw new UnsupportedWeaponSetError(
			`${opts.label} has weapon set 3 active, which this tool does not support yet. In Path of Building 2, switch to weapon set 1 or 2 and copy the code again.`,
		);
	}
}
