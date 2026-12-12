/** R-32b (spec/R-32.md): partial-guide filtering and notMeasured summary for `.build` guides. */
import { indexGroups, pairGroups } from "../diff/skills.ts";
import type { SkillGroupFact } from "../diff/skills-types.ts";
import type { BuildFacts } from "../diff/types.ts";
import { maskXmlNoise } from "../parse.ts";
import type {
	ClassifiedUnit,
	PartialGuideNotMeasuredKind,
	PartialGuideReport,
	Row,
} from "./types.ts";

const PARTIAL_GUIDE_ORDER: readonly PartialGuideNotMeasuredKind[] = [
	"gem-level",
	"unique-name-item",
	"jewel",
	"anoint",
	"quest-reward",
	"granted-group",
	"item-ehp",
	"guide-totals",
];

const PARTIAL_GUIDE_REASONS: Readonly<
	Record<PartialGuideNotMeasuredKind, string>
> = {
	"gem-level":
		"The .build file has no gem levels or quality (rebuilt at level 20 for active gems and level 1 for supports).",
	"unique-name-item":
		"The .build file names unique items without their mod rolls, corruptions or runes, so slots with a guide unique are not measured.",
	jewel: "The .build file does not include jewels.",
	anoint: "The .build file does not include item anoints.",
	"quest-reward":
		"The .build file has no PoB configuration, so campaign quest rewards are not compared.",
	"granted-group":
		"The .build file did not carry this PoB-granted skill group, so its supports and gem levels are not measured.",
	"item-ehp":
		"Item-slot EHP on rebuilt .build items is not measured (DPS is kept).",
	"guide-totals":
		"Guide DPS, EHP, profiles, Spirit totals and the one-line summary are omitted because a .build file lacks gem levels, jewels, config and item rolls.",
};

const xmlUnescape = (s: string) =>
	s
		.replaceAll("&quot;", '"')
		.replaceAll("&apos;", "'")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&");

function attrValue(tag: string, name: string): string | null {
	const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
	const raw = m?.[1] ?? m?.[2];
	return raw !== undefined ? xmlUnescape(raw) : null;
}

/**
 * R-32b rule 4: `<Skill source="...">` elements actually carried by the rebuilt XML, mapped from
 * `source` to the first gem's `skillId` (or null when no gem with `skillId` is inside).
 */
export function findCarriedGrantedSkills(
	guideXml: string,
): Map<string, Set<string | null>> {
	const masked = maskXmlNoise(guideXml);
	const carried = new Map<string, Set<string | null>>();
	for (const m of masked.matchAll(/<Skill(?=[\s/>])[^<>]*>/g)) {
		const openTag = guideXml.slice(m.index, m.index + m[0].length);
		const source = attrValue(openTag, "source");
		if (!source) continue;
		let skillId: string | null = null;
		if (!m[0].endsWith("/>")) {
			const bodyStart = m.index + m[0].length;
			const closeIdx = masked.indexOf("</Skill>", bodyStart);
			const body =
				closeIdx === -1
					? guideXml.slice(bodyStart)
					: guideXml.slice(bodyStart, closeIdx);
			const gemMatch = /<Gem(?=[\s/>])[^<>]*>/.exec(body);
			if (gemMatch) {
				skillId = attrValue(gemMatch[0], "skillId");
			}
		}
		const set = carried.get(source);
		if (set) set.add(skillId);
		else carried.set(source, new Set([skillId]));
	}
	return carried;
}

function isCarriedGrantedGroup(
	group: SkillGroupFact,
	carried: ReadonlyMap<string, ReadonlySet<string | null>>,
): boolean {
	if (group.source === null) return true;
	const skillIds = carried.get(group.source);
	if (!skillIds) return false;
	const firstSkillId = group.gems[0]?.skillId ?? null;
	return skillIds.has(null) || skillIds.has(firstSkillId);
}

/** Slots whose guide item is a unique (in a `.build` file, rebuilt from a unique name only). */
export function findUniqueGuideSlots(guideFacts: BuildFacts): Set<string> {
	const slots = new Set<string>();
	for (const entry of guideFacts.items.slots) {
		const item = entry.item;
		if (
			item !== null &&
			(item.rarity.toUpperCase() === "UNIQUE" ||
				/^Rarity:\s*UNIQUE\b/im.test(item.text))
		) {
			slots.add(entry.slot);
		}
	}
	return slots;
}

function groupPairKey(key: string | null, occurrence: number): string {
	return `${key ?? ""}\0${occurrence}`;
}

function findUncarriedGrantedGroups(
	guideXml: string,
	guideGroups: SkillGroupFact[],
	userGroups: SkillGroupFact[],
): {
	guideGroupNumbers: Set<number>;
	userGroupIds: Set<string>;
} {
	const carried = findCarriedGrantedSkills(guideXml);
	const indexedGuide = indexGroups(guideGroups);
	const indexedUser = indexGroups(userGroups);
	const { guideForUser } = pairGroups(indexedGuide, indexedUser);

	const guideGroupNumbers = new Set<number>();
	for (const g of indexedGuide) {
		if (g.group.source !== null && !isCarriedGrantedGroup(g.group, carried)) {
			guideGroupNumbers.add(g.index + 1);
		}
	}

	const userGroupIds = new Set<string>();
	for (const u of indexedUser) {
		const paired = guideForUser.get(u.index);
		if (paired && guideGroupNumbers.has(paired.index + 1)) {
			userGroupIds.add(groupPairKey(u.key, u.occurrence));
		}
	}

	return { guideGroupNumbers, userGroupIds };
}

function toPartialGuideNone(unit: ClassifiedUnit): ClassifiedUnit {
	const copy = { ...unit } as Record<string, unknown>;
	delete copy.rowKeys;
	delete copy.dpsPct;
	delete copy.ehpPct;
	delete copy.setKey;
	delete copy.ehpNotMeasured;
	delete copy.ehpNotMeasuredSet;
	delete copy.note;
	delete copy.outsideMetric;
	delete copy.mainSkillChange;
	delete copy.reason;
	copy.measuredBy = "none";
	copy.reason = "partial-guide";
	return copy as unknown as ClassifiedUnit;
}

function filterPartialGuideUnit(
	u: ClassifiedUnit,
	uniqueSlots: ReadonlySet<string>,
	uncarriedUserGroups: ReadonlySet<string>,
	present: Set<PartialGuideNotMeasuredKind>,
): ClassifiedUnit {
	if (
		(u.kind === "support" || u.kind === "gem-level") &&
		uncarriedUserGroups.has(groupPairKey(u.groupKey, u.groupOccurrence))
	) {
		present.add("granted-group");
		if (u.kind === "gem-level") present.add("gem-level");
		return toPartialGuideNone(u);
	}
	if (u.kind === "gem-level" || u.kind === "jewel" || u.kind === "anoint") {
		present.add(u.kind);
		return toPartialGuideNone(u);
	}
	if (u.kind === "config" && u.key.startsWith("quest")) {
		present.add("quest-reward");
		return toPartialGuideNone(u);
	}
	if (u.kind === "item") {
		if (uniqueSlots.has(u.slot)) {
			present.add("unique-name-item");
			return toPartialGuideNone(u);
		}
		if (u.measuredBy === "loop" || u.measuredBy === "compare") {
			present.add("item-ehp");
			return { ...u, ehpNotMeasured: true as const };
		}
	}
	return u;
}

function filterPartialGuideRow(
	r: Row,
	uniqueSlots: ReadonlySet<string>,
	uncarriedGuideGroups: ReadonlySet<number>,
	present: Set<PartialGuideNotMeasuredKind>,
): Row {
	if (r.key.startsWith("jewel:")) {
		present.add("jewel");
		return { ...r, partialGuideExcluded: true as const };
	}
	if (r.key.startsWith("config:quest")) {
		present.add("quest-reward");
		return { ...r, partialGuideExcluded: true as const };
	}
	if (r.key.startsWith("slot:")) {
		const slot = r.key.slice("slot:".length);
		if (uniqueSlots.has(slot)) {
			present.add("unique-name-item");
			return { ...r, partialGuideExcluded: true as const };
		}
		if (!r.zero) present.add("item-ehp");
		return { ...r, ehpNotMeasured: true as const };
	}
	const supportMatch = /^support:(\d+):/.exec(r.key);
	if (supportMatch && uncarriedGuideGroups.has(Number(supportMatch[1]))) {
		present.add("granted-group");
		return { ...r, partialGuideExcluded: true as const };
	}
	return r;
}

export function applyPartialGuide(input: {
	units: readonly ClassifiedUnit[];
	rows: readonly Row[];
	guideXml: string;
	guideFacts: BuildFacts;
	userFacts: BuildFacts;
}): {
	units: ClassifiedUnit[];
	rows: Row[];
	partialGuide: PartialGuideReport;
} {
	const uniqueSlots = findUniqueGuideSlots(input.guideFacts);
	const uncarried = findUncarriedGrantedGroups(
		input.guideXml,
		input.guideFacts.skills.groups,
		input.userFacts.skills.groups,
	);
	const present = new Set<PartialGuideNotMeasuredKind>(["guide-totals"]);

	const units = input.units.map((u) =>
		filterPartialGuideUnit(u, uniqueSlots, uncarried.userGroupIds, present),
	);
	const rows = input.rows.map((r) =>
		filterPartialGuideRow(r, uniqueSlots, uncarried.guideGroupNumbers, present),
	);

	const partialGuide: PartialGuideReport = {
		notMeasured: PARTIAL_GUIDE_ORDER.filter((what) => present.has(what)).map(
			(what) => ({
				what,
				reason: PARTIAL_GUIDE_REASONS[what],
			}),
		),
	};

	return { units, rows, partialGuide };
}
