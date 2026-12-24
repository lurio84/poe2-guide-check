/** R-19: pick which of the guide's in-code sets (tree Spec, SkillSet, ItemSet, ConfigSet) is compared. */
import {
	type BuildInfo,
	maskXmlNoise,
	openTags,
	ParseError,
	parseBuild,
	type SetRef,
} from "./parse.ts";
import { cleanText } from "./util/text.ts";
import {
	comparedTreeVersion,
	isDroppedTreeVersion,
	type VersionCheck,
	versionCheck,
} from "./version.ts";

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

/** The guide's active set of each kind: what is compared without a selection. */
export function activeGuideSets(info: BuildInfo): Record<GuideSetKind, string> {
	const { specId, skillSetId, itemSetId, configSetId } = info.active;
	return {
		tree: specId,
		skills: skillSetId,
		items: itemSetId,
		config: configSetId,
	};
}

/** True when the selection names at least one kind. */
export function hasGuideSetSelection(
	sel: GuideSetSelection | undefined,
): sel is GuideSetSelection {
	return sel !== undefined && GUIDE_SET_KINDS.some((k) => sel[k] !== undefined);
}

/** The one title rule: exact, but for case and outer spaces. */
const sameTitle = (a: string, b: string) =>
	a.trim().toLowerCase() === b.trim().toLowerCase();

const listing = (list: readonly SetRef[]) =>
	list.length > 0
		? list
				.map((s) => `${cleanText(s.id)} "${cleanText(plainTitle(s.title))}"`)
				.join(", ")
		: "(none)";

/** The sets a selection value matches: by id, else by exact title, else by the title as a player reads it. */
export function setsMatching(
	list: readonly SetRef[],
	value: string,
): readonly SetRef[] {
	const wanted = value.trim();
	if (wanted === "") return [];
	const byId = list.filter((s) => s.id === wanted);
	if (byId.length > 0) return byId;
	const exact = list.filter((s) => sameTitle(s.title, wanted));
	return exact.length > 0
		? exact
		: list.filter((s) => sameTitle(plainTitle(s.title), wanted));
}

function resolveSet(
	kind: GuideSetKind,
	value: string,
	list: readonly SetRef[],
): string {
	const { label } = GUIDE_SET_META[kind];
	const available = `Available ${label}s: ${listing(list)}`;
	const found = setsMatching(list, value);
	if (found.length === 1) return (found[0] as SetRef).id;
	if (found.length > 1)
		throw new ParseError(
			`Guide ${label} "${cleanText(value)}" is ambiguous: ${found.length} ${label}s match. ${available}`,
		);
	throw new ParseError(
		`No guide ${label} matches "${cleanText(value)}". ${available}`,
	);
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

// ---------------------------------------------------------------- stages

/** A guide stage: one set of each kind the guide has several of, linked by the author's names. */
export type GuideStage = { name: string; sets: GuideSetSelection };

/**
 * Why a comparison refuses a stage or set. `earlyAccess`: its passive tree is a 0.x one (R-34 item 7);
 * `weaponSet3`: its item set was saved with weapon set 3 active (R-30), present only when so.
 */
type Refusal = { earlyAccess: boolean; weaponSet3?: true };

/** What the browser app's stage picker shows. Kinds with a single set are left out everywhere. */
export type GuideStages = {
	/** The guide's active sets: the default, also when they are no stage (a mix). */
	saved: GuideSetSelection;
	/** In the guide's own order. */
	stages: (GuideStage & { saved: boolean } & Refusal)[];
	/** Every set of each kind, to pick them one by one. */
	kinds: {
		kind: GuideSetKind;
		sets: ({ id: string; name: string } & Refusal)[];
	}[];
	/** True when some set belongs to no comparable stage, so the stages alone do not reach it. */
	pickEach: boolean;
};

type SetLists = Readonly<Record<GuideSetKind, readonly SetRef[]>>;

/** A set title as a player reads it: no PoB colour codes, single spaces. */
export const plainTitle = (title: string) =>
	title
		.replace(/\^x[0-9A-Fa-f]{6}/g, "")
		.replace(/\^\d/g, "")
		.replace(/\s+/g, " ")
		.trim();

/** PoB's name for a set without a title. */
const UNTITLED = "Default";
/** PoB's loadout link inside a title: "Endgame {1}", "Endgame {1,2}". */
const LINK = /\{([A-Za-z0-9,]+)\}/;

const nameOf = (title: string) => plainTitle(title) || UNTITLED;
const linksOf = (title: string) =>
	LINK.exec(title)?.[1]?.split(",").filter(Boolean) ?? [];
const stageName = (title: string) => nameOf(title.replace(LINK, ""));

const kindsWithSeveral = (lists: SetLists) =>
	GUIDE_SET_KINDS.filter((kind) => lists[kind].length > 1);

/** Adds its suffix to every name that appears more than once. */
function tellApart<T extends { name: string }>(
	items: readonly T[],
	suffix: (item: T) => string,
): T[] {
	const times = new Map<string, number>();
	for (const { name } of items) times.set(name, (times.get(name) ?? 0) + 1);
	return items.map((item) =>
		times.get(item.name) === 1
			? item
			: { ...item, name: `${item.name}${suffix(item)}` },
	);
}

/** The sets of `list` a title goes with by the author's names: same title, or a `{link}` in common. */
export function linkedSets(list: readonly SetRef[], title: string): string[] {
	const links = linksOf(title);
	return list
		.filter((t) => {
			const own = linksOf(t.title);
			return links.length === 0
				? own.length === 0 && sameTitle(nameOf(t.title), nameOf(title))
				: own.some((link) => links.includes(link));
		})
		.map((t) => t.id);
}

/** The guide's trees a comparison refuses: the Early Access (0.x) ones (R-34 item 7). */
export function refusedTreeIds(info: BuildInfo): string[] {
	return info.specs
		.map((s) => s.id)
		.filter((specId) =>
			isDroppedTreeVersion(
				comparedTreeVersion({ ...info, active: { ...info.active, specId } }),
			),
		);
}

/** The only set of `list` linked to a title (or to one of its `{links}`); undefined when none or several are. */
function linkedSet(
	list: readonly SetRef[],
	title: string,
	link: string | undefined,
): string | undefined {
	const found = list.filter((s) =>
		link === undefined
			? linksOf(s.title).length === 0 &&
				sameTitle(nameOf(s.title), nameOf(title))
			: linksOf(s.title).includes(link),
	);
	return found.length === 1 ? found[0]?.id : undefined;
}

/** The complete stages that start at one set: one per `{link}` in its title, else one by its title. */
function stagesFrom(
	{ id, title }: SetRef,
	lead: GuideSetKind,
	rest: readonly GuideSetKind[],
	lists: SetLists,
) {
	const links = linksOf(title);
	return (links.length > 0 ? links : [undefined]).flatMap((link) => {
		const sets: GuideSetSelection = { [lead]: id };
		for (const kind of rest) {
			const linked = linkedSet(lists[kind], title, link);
			if (linked === undefined) return [];
			sets[kind] = linked;
		}
		return [{ name: stageName(title), sets, link, leadId: id }];
	});
}

/**
 * The guide's stages, linked as PoB links loadouts (`SyncLoadouts` in `Modules/Build.lua`): a tree and
 * the sets with its same title, or with its same `{link}`; a kind with a single set goes with every
 * stage. Unlike PoB, the tree's version is not part of the name, a tree whose title fits two sets of a
 * kind is no stage (never a guess), and with a single tree the next kind that has several sets leads.
 */
export function linkedStages(lists: SetLists): GuideStage[] {
	const [lead, ...rest] = kindsWithSeveral(lists);
	if (lead === undefined) return [];
	const all = lists[lead].flatMap((set) => stagesFrom(set, lead, rest, lists));
	const found = all.filter(
		(s, i) => !all.slice(0, i).some((before) => sameSets(before.sets, s.sets)),
	);
	const byLink = tellApart(found, (f) => (f.link ? ` {${f.link}}` : ""));
	return tellApart(
		byLink,
		(f) => ` (${GUIDE_SET_META[lead].label} ${f.leadId})`,
	).map(({ name, sets }) => ({ name, sets }));
}

/** True when `used` holds every set `sets` names. */
const sameSets = (sets: GuideSetSelection, used: GuideSetSelection) =>
	GUIDE_SET_KINDS.every((k) => sets[k] === undefined || sets[k] === used[k]);

/** The name of the stage these sets are; undefined when they are a mix of stages. */
export function stageNameOf(
	lists: SetLists,
	used: Readonly<Record<GuideSetKind, string>>,
): string | undefined {
	return linkedStages(lists).find((s) => sameSets(s.sets, used))?.name;
}

/** Why no set of this guide can be compared, whatever is picked; undefined when some can. */
export function guideRefusal(
	info: BuildInfo,
	refusedItems: readonly string[] = [],
): "early-access" | "weapon-set-3" | undefined {
	if (refusedTreeIds(info).length === info.specs.length) return "early-access";
	return refusedItems.length > 0 && refusedItems.length === info.itemSets.length
		? "weapon-set-3"
		: undefined;
}

/**
 * The stages to offer for this guide; undefined when there is nothing to pick (one set of each kind, or
 * every tree or every item set refused). `refusedItems`: the item sets saved with weapon set 3 active.
 */
export function guideStages(
	info: BuildInfo,
	refusedItems: readonly string[] = [],
): GuideStages | undefined {
	const lists = guideSetLists(info);
	const kinds = kindsWithSeveral(lists);
	const active = activeGuideSets(info);
	const refused = refusedTreeIds(info);
	if (kinds.length === 0 || guideRefusal(info, refusedItems) !== undefined)
		return undefined;
	const refusal = (tree?: string, items?: string): Refusal => ({
		earlyAccess: tree !== undefined && refused.includes(tree),
		...(items !== undefined && refusedItems.includes(items)
			? { weaponSet3: true as const }
			: {}),
	});
	const comparable = (r: Refusal) => !r.earlyAccess && !r.weaponSet3;
	const stages = linkedStages(lists).map((s) => ({
		...s,
		saved: sameSets(s.sets, active),
		...refusal(s.sets.tree ?? active.tree, s.sets.items ?? active.items),
	}));
	const each = kinds.map((kind) => ({
		kind,
		sets: tellApart(
			lists[kind].map(({ id, title }) => ({
				id,
				name: nameOf(title),
				...refusal(
					kind === "tree" ? id : undefined,
					kind === "items" ? id : undefined,
				),
			})),
			(s) => ` (${s.id})`,
		),
	}));
	return {
		saved: Object.fromEntries(kinds.map((kind) => [kind, active[kind]])),
		stages,
		kinds: each,
		pickEach: each.some(({ kind, sets }) =>
			sets.some(
				(s) =>
					comparable(s) &&
					!stages.some((st) => comparable(st) && st.sets[kind] === s.id),
			),
		),
	};
}
