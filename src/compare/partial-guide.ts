/** R-32b/R-32e (spec/R-32.md): partial-guide filtering and notMeasured summary for `.build` guides. */
import { indexGroups, pairGroups } from "../diff/skills.ts";
import type { SkillGroupFact } from "../diff/skills-types.ts";
import type { BuildFacts } from "../diff/types.ts";
import { maskXmlNoise } from "../parse.ts";
import type {
	ClassifiedUnit,
	CompareProfiles,
	MainSkill,
	PartialGuideNotMeasuredKind,
	PartialGuideReport,
	Row,
} from "./types.ts";

/** R-32b: strips guide-side DPS totals from `mainSkill.guide`, keeping skill identity/metadata. */
export function stripGuideMainSkillTotals(guide: MainSkill): MainSkill {
	const { CombinedDPS: _c, FullDPS: _f, TotalDPS: _t, minion, ...rest } = guide;
	return {
		...rest,
		...(minion !== undefined
			? { minion: minion === null ? null : { name: minion.name } }
			: {}),
	} as unknown as MainSkill;
}

/** R-32b: strips the guide side from `profiles`, keeping only `user` totals. */
export function stripGuideProfiles(profiles: CompareProfiles): CompareProfiles {
	return {
		guideConfig: { user: profiles.guideConfig.user },
		realistic: { user: profiles.realistic.user },
		pobDefault: { user: profiles.pobDefault.user },
	} as unknown as CompareProfiles;
}

const PARTIAL_GUIDE_ORDER: readonly PartialGuideNotMeasuredKind[] = [
	"gem-level",
	"unique-name-item",
	"skipped-item",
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
	"skipped-item":
		"The guide file's item for a slot could not be rebuilt (a unique not yet in Path of Building's data, or item text it could not read), so that slot is not measured instead of being read as empty in the guide.",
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

/**
 * Guide slots not measured as items, with the kind that lists them: slots whose `.build` item was
 * skipped (R-32e) and slots holding a guide unique (R-32b). A skipped slot has no item, so the two
 * never overlap; `skipped-item` wins if they ever do.
 */
type SlotKinds = ReadonlyMap<string, PartialGuideNotMeasuredKind>;

function guideSlotKinds(
	guideFacts: BuildFacts,
	skippedSlots: readonly string[],
): Map<string, PartialGuideNotMeasuredKind> {
	const kinds = new Map<string, PartialGuideNotMeasuredKind>();
	for (const slot of findUniqueGuideSlots(guideFacts))
		kinds.set(slot, "unique-name-item");
	for (const slot of skippedSlots) kinds.set(slot, "skipped-item");
	return kinds;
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

/** `kind`: the not-measured kind; a skipped `.build` item (R-32e) marks the unit `guideNotRebuilt`. */
function toPartialGuideNone(
	unit: ClassifiedUnit,
	kind?: PartialGuideNotMeasuredKind,
): ClassifiedUnit {
	const copy = { ...unit } as Record<string, unknown>;
	delete copy.rowKeys;
	delete copy.dpsPct;
	delete copy.ehpPct;
	delete copy.setKey;
	delete copy.ehpNotMeasured;
	delete copy.ehpNotMeasuredSet;
	delete copy.flags;
	delete copy.note;
	delete copy.outsideMetric;
	delete copy.mainSkillChange;
	delete copy.reason;
	copy.measuredBy = "none";
	copy.reason = "partial-guide";
	if (kind === "skipped-item" && unit.kind === "item")
		copy.guideNotRebuilt = true;
	return copy as unknown as ClassifiedUnit;
}

function withFlag(
	existing: readonly string[] | undefined,
	flag: string,
): string[] {
	if (!existing || existing.length === 0) return [flag];
	return existing.includes(flag) ? [...existing] : [...existing, flag];
}

function directSuppressKind(
	u: ClassifiedUnit,
	slotKinds: SlotKinds,
	uncarriedUserGroups: ReadonlySet<string>,
): PartialGuideNotMeasuredKind | null {
	if (
		(u.kind === "support" || u.kind === "gem-level") &&
		uncarriedUserGroups.has(groupPairKey(u.groupKey, u.groupOccurrence))
	) {
		return "granted-group";
	}
	if (u.kind === "gem-level" || u.kind === "jewel" || u.kind === "anoint") {
		return u.kind;
	}
	if (u.kind === "config" && u.key.startsWith("quest")) {
		return "quest-reward";
	}
	if (u.kind === "item") {
		return slotKinds.get(u.slot) ?? null;
	}
	return null;
}

function findSuppressedLoopSets(
	units: readonly ClassifiedUnit[],
	slotKinds: SlotKinds,
	uncarriedUserGroups: ReadonlySet<string>,
	present: Set<PartialGuideNotMeasuredKind>,
): Set<string> {
	const suppressed = new Set<string>();
	for (const u of units) {
		if (u.measuredBy !== "loop" || !u.setKey) continue;
		const kind = directSuppressKind(u, slotKinds, uncarriedUserGroups);
		if (kind !== null) {
			suppressed.add(u.setKey);
			present.add(kind);
			continue;
		}
		if (u.setKey.startsWith("slotset:")) {
			const slots = u.setKey.slice("slotset:".length).split("+");
			const hit = slots.map((s) => slotKinds.get(s)).find((k) => k);
			if (hit) {
				suppressed.add(u.setKey);
				present.add(hit);
			}
		}
	}
	return suppressed;
}

function filterPartialGuideUnit(
	u: ClassifiedUnit,
	slotKinds: SlotKinds,
	uncarriedUserGroups: ReadonlySet<string>,
	suppressedSetKeys: ReadonlySet<string>,
	present: Set<PartialGuideNotMeasuredKind>,
): ClassifiedUnit {
	const direct = directSuppressKind(u, slotKinds, uncarriedUserGroups);
	if (direct !== null) {
		present.add(direct);
		if (direct === "granted-group" && u.kind === "gem-level") {
			present.add("gem-level");
		}
		return toPartialGuideNone(u, direct);
	}
	if (u.measuredBy === "loop" && u.setKey && suppressedSetKeys.has(u.setKey)) {
		return toPartialGuideNone(u);
	}
	if (u.kind === "item") {
		const isWeapon = u.slot.startsWith("Weapon ");
		if (u.measuredBy === "loop") {
			present.add("item-ehp");
			const { ehpNotMeasuredSet: _drop, ...rest } = u;
			return {
				...rest,
				ehpNotMeasured: true as const,
				...(isWeapon
					? { flags: withFlag(u.flags, "partial-guide-understated") }
					: {}),
			};
		}
		if (u.measuredBy === "compare") {
			present.add("item-ehp");
			return {
				...u,
				ehpNotMeasured: true as const,
				...(isWeapon
					? { flags: withFlag(u.flags, "partial-guide-understated") }
					: {}),
			};
		}
	}
	return u;
}

function filterPartialGuideRow(
	r: Row,
	slotKinds: SlotKinds,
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
		const kind = slotKinds.get(slot);
		if (kind) {
			present.add(kind);
			return { ...r, partialGuideExcluded: true as const };
		}
		if (!r.zero) present.add("item-ehp");
		const isWeapon = slot.startsWith("Weapon ");
		return {
			...r,
			ehpNotMeasured: true as const,
			...(isWeapon
				? { flags: withFlag(r.flags, "partial-guide-understated") }
				: {}),
		};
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
	/** R-32e: PoB slots whose `.build` item could not be rebuilt (`fromBuildFile`'s `skippedSlots`). */
	skippedSlots?: readonly string[];
}): {
	units: ClassifiedUnit[];
	rows: Row[];
	partialGuide: PartialGuideReport;
} {
	const skippedSlots = input.skippedSlots ?? [];
	const slotKinds = guideSlotKinds(input.guideFacts, skippedSlots);
	const uncarried = findUncarriedGrantedGroups(
		input.guideXml,
		input.guideFacts.skills.groups,
		input.userFacts.skills.groups,
	);
	const present = new Set<PartialGuideNotMeasuredKind>(["guide-totals"]);
	// R-32e: a skipped guide item is listed even when no unit or row falls on its slot.
	if (skippedSlots.length > 0) present.add("skipped-item");
	const suppressedSetKeys = findSuppressedLoopSets(
		input.units,
		slotKinds,
		uncarried.userGroupIds,
		present,
	);

	const units = input.units.map((u) =>
		filterPartialGuideUnit(
			u,
			slotKinds,
			uncarried.userGroupIds,
			suppressedSetKeys,
			present,
		),
	);
	const rows = input.rows.map((r) =>
		filterPartialGuideRow(r, slotKinds, uncarried.guideGroupNumbers, present),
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
