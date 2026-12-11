/** R-19: pick which of the guide's in-code sets (tree Spec, SkillSet, ItemSet, ConfigSet) is compared. */
import {
	type BuildInfo,
	maskXmlNoise,
	openTags,
	ParseError,
	parseBuild,
	type SetRef,
} from "./parse.ts";
import { type VersionCheck, versionCheck } from "./version.ts";

export type GuideSetKind = "tree" | "skills" | "items" | "config";

/** Each value is a set id (tree: the 1-based `<Spec>` position) or a set title. */
export type GuideSetSelection = Partial<Record<GuideSetKind, string>>;

export const GUIDE_SET_KINDS: readonly GuideSetKind[] = [
	"tree",
	"skills",
	"items",
	"config",
];

/** Human label (as in `selectSets`), the container tag and its active-set attribute per kind. */
export const GUIDE_SET_META: Readonly<
	Record<GuideSetKind, { label: string; tag: string; attr: string }>
> = {
	tree: { label: "passive tree", tag: "Tree", attr: "activeSpec" },
	skills: { label: "skill set", tag: "Skills", attr: "activeSkillSet" },
	items: { label: "item set", tag: "Items", attr: "activeItemSet" },
	config: { label: "config set", tag: "Config", attr: "activeConfigSet" },
};

/** The sets of each kind as `{ id, title }` (Spec ids are 1-based positions). */
export function guideSetLists(info: BuildInfo): Record<GuideSetKind, SetRef[]> {
	const ref = (s: SetRef): SetRef => ({ id: s.id, title: s.title });
	return {
		tree: info.specs.map(ref),
		skills: info.skillSets.map(ref),
		items: info.itemSets.map(ref),
		config: info.configSets.map(ref),
	};
}

/** True when the selection names at least one kind. */
export function hasGuideSetSelection(
	sel: GuideSetSelection | undefined,
): sel is GuideSetSelection {
	return sel !== undefined && GUIDE_SET_KINDS.some((k) => sel[k] !== undefined);
}

const listing = (list: readonly SetRef[]) =>
	list.length > 0
		? list.map((s) => `${s.id} "${s.title}"`).join(", ")
		: "(none)";

function resolveSet(
	kind: GuideSetKind,
	value: string,
	list: readonly SetRef[],
): string {
	const { label } = GUIDE_SET_META[kind];
	const wanted = value.trim();
	const available = `Available ${label}s: ${listing(list)}`;
	if (wanted !== "") {
		const byId = list.filter((s) => s.id === wanted);
		if (byId.length === 1) return (byId[0] as SetRef).id;
		const needle = wanted.toLowerCase();
		const byTitle =
			byId.length === 0
				? list.filter((s) => s.title.trim().toLowerCase() === needle)
				: byId;
		if (byTitle.length === 1) return (byTitle[0] as SetRef).id;
		if (byTitle.length > 1)
			throw new ParseError(
				`Guide ${label} "${value}" is ambiguous: ${byTitle.length} ${label}s match. ${available}`,
			);
	}
	throw new ParseError(`No guide ${label} matches "${value}". ${available}`);
}

const escapeAttr = (s: string) =>
	s
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");

/**
 * Sets `attr` on the first real `<tag>` open tag (comments, CDATA and Notes are skipped, as parseBuild
 * does), replacing the attribute whatever its quotes and dropping duplicates, or adding it when missing.
 */
function writeActive(xml: string, tag: string, attr: string, id: string) {
	const open = new RegExp(String.raw`<${tag}(?=[\s/>])[^<>]*>`).exec(
		maskXmlNoise(xml),
	);
	if (!open) throw new ParseError(`PoB XML has no <${tag}> element.`);
	const old = xml.slice(open.index, open.index + open[0].length);
	const value = `${attr}="${escapeAttr(id)}"`;
	const existing = new RegExp(
		String.raw`(\s)${attr}\s*=\s*(?:"[^"]*"|'[^']*')`,
		"g",
	);
	let written = false;
	const replaced = old.replace(existing, (_m, ws: string) => {
		if (written) return "";
		written = true;
		return `${ws}${value}`;
	});
	const next = written
		? replaced
		: `<${tag} ${value}${old.slice(tag.length + 1)}`;
	return xml.slice(0, open.index) + next + xml.slice(open.index + old.length);
}

/**
 * The weapon set saved on the `<ItemSet>` with this id (sets without an id are numbered 1..n in
 * document order, as in parseBuild). R-30: v0.25 `weaponSet` takes precedence over `useSecondWeaponSet`.
 */
function itemSetWeaponSet(
	xml: string,
	id: string,
): { useSecond: "true" | "false"; weaponSet: string | undefined } {
	const tag = openTags(xml, "ItemSet").find(
		(t, i) => (t.id ?? String(i + 1)) === id,
	);
	const raw = tag?.weaponSet?.trim();
	if (raw !== undefined && /^[+-]?\d+$/.test(raw)) {
		const n = Number(raw);
		return { useSecond: n === 2 ? "true" : "false", weaponSet: raw };
	}
	return {
		useSecond: tag?.useSecondWeaponSet === "true" ? "true" : "false",
		weaponSet: undefined,
	};
}

/**
 * R-19: writes the selected set ids into the guide XML (`<Tree activeSpec>`, `<Skills activeSkillSet>`,
 * `<Items activeItemSet>`, `<Config activeConfigSet>`). Every value is validated before anything is
 * written; an unknown or ambiguous value throws a ParseError naming the kind and listing its sets.
 * Selecting an item set also copies its `useSecondWeaponSet` onto `<Items>`, the attribute
 * `activeWeaponSet` reads (PoB2 uses the active ItemSet's own value), so both agree on the weapon set.
 * An empty selection returns the XML unchanged.
 */
export function applyGuideSets(
	xml: string,
	sel: GuideSetSelection | undefined,
): string {
	if (!hasGuideSetSelection(sel)) return xml;
	const lists = guideSetLists(parseBuild(xml));
	const chosen: [GuideSetKind, string][] = [];
	for (const kind of GUIDE_SET_KINDS) {
		const value = sel[kind];
		if (value === undefined) continue;
		chosen.push([kind, resolveSet(kind, value, lists[kind])]);
	}
	let out = xml;
	for (const [kind, id] of chosen) {
		const { tag, attr } = GUIDE_SET_META[kind];
		out = writeActive(out, tag, attr, id);
		if (kind !== "items") continue;
		const ws = itemSetWeaponSet(out, id);
		out = writeActive(out, "Items", "useSecondWeaponSet", ws.useSecond);
		const itemsHasWeaponSet =
			openTags(out, "Items")[0]?.weaponSet !== undefined;
		if (ws.weaponSet !== undefined || itemsHasWeaponSet) {
			out = writeActive(
				out,
				"Items",
				"weaponSet",
				ws.weaponSet ?? (ws.useSecond === "true" ? "2" : "1"),
			);
		}
	}
	return out;
}

/** The version check of a run, with the guide's selected sets applied (its tree version follows the chosen Spec). */
export function guideVersionCheck(
	guideXml: string,
	userXml: string,
	sel: GuideSetSelection | undefined,
): VersionCheck {
	return versionCheck(
		parseBuild(applyGuideSets(guideXml, sel)),
		parseBuild(userXml),
	);
}
