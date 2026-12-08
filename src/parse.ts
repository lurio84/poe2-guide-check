/** R-02: build summary and set lists from PoB2 XML, plus set selection. */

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

function attrs(tag: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const m of tag.matchAll(/([\w:-]+)="([^"]*)"/g))
		out[m[1] as string] = xmlUnescape(m[2] as string);
	return out;
}

function openTags(xml: string, name: string): Record<string, string>[] {
	const tag = new RegExp(String.raw`<${name}(?=[\s/>])[^>]*>`, "g");
	return [...xml.matchAll(tag)].map((m) => attrs(m[0]));
}

function one(xml: string, name: string): Record<string, string> {
	const t = openTags(xml, name)[0];
	if (!t) throw new ParseError(`PoB XML has no <${name}> element.`);
	return t;
}

// PoB2 numbers sets 1..n in document order when an id is missing (Spec has no id attribute).
const refs = (tags: Record<string, string>[]): SetRef[] =>
	tags.map((t, i) => ({ id: t.id ?? String(i + 1), title: t.title ?? "" }));

export function parseBuild(xml: string): BuildInfo {
	const build = one(xml, "Build");
	const tree = one(xml, "Tree");
	const skills = one(xml, "Skills");
	const items = one(xml, "Items");
	const config = openTags(xml, "Config")[0] ?? {};
	const specTags = openTags(xml, "Spec");
	const specs = refs(specTags).map((r, i) => ({
		...r,
		treeVersion: specTags[i]?.treeVersion ?? "",
	}));
	const skillSets = refs(openTags(xml, "SkillSet"));
	const itemSets = refs(openTags(xml, "ItemSet"));
	const configSets = refs(openTags(xml, "ConfigSet"));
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
			const known = list.map((s) => `${s.id} "${s.title}"`).join(", ");
			throw new ParseError(`No ${kind} with id ${id}. Available: ${known}`);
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
