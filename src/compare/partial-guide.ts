/** R-32b/R-32e (spec/R-32.md): partial-guide filtering and notMeasured summary for `.build` guides. */
import {
	type IndexedGroup,
	indexGroups,
	pairGroups,
	type UserFlags,
} from "../diff/skills.ts";
import type { SkillGroupFact } from "../diff/skills-types.ts";
import type { BuildFacts, ItemFact } from "../diff/types.ts";
import {
	isThreeSetComparison,
	userFlagsFor,
	type WeaponSetMapping,
} from "../diff/weaponsets.ts";
import { maskXmlNoise } from "../parse.ts";
import type {
	ClassifiedUnit,
	CompareProfiles,
	DpsStat,
	MainSkill,
	PartialGuideNotMeasuredKind,
	PartialGuideReport,
	Row,
	SkippedSupport,
} from "./types.ts";

/** R-32b: strips guide-side DPS totals from `mainSkill.guide`, keeping skill identity/metadata. */
export function stripGuideMainSkillTotals(guide: MainSkill): MainSkill {
	const {
		CombinedDPS: _c,
		FullDPS: _f,
		TotalDPS: _t,
		AverageDamage: _a,
		minion,
		...rest
	} = guide;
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
	"skipped-support",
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
	"skipped-support":
		"The guide file names a support gem Path of Building does not know yet, so the support rows of that guide group are not measured.",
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

function partialGuideReason(
	what: PartialGuideNotMeasuredKind,
	dpsStat?: DpsStat,
): string {
	if (dpsStat === "AverageDamage") {
		if (what === "item-ehp") {
			return "Item-slot EHP on rebuilt .build items is not measured (average hit is kept).";
		}
		if (what === "guide-totals") {
			return "Guide average hit, EHP, profiles, Spirit totals and the one-line summary are omitted because a .build file lacks gem levels, jewels, config and item rolls.";
		}
	}
	return PARTIAL_GUIDE_REASONS[what];
}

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

type XmlSkillEntry = {
	source: string | null;
	skillId: string | null;
	skippedSupport: boolean;
};

function parseXmlSkills(guideXml: string): XmlSkillEntry[] {
	const masked = maskXmlNoise(guideXml);
	const entries: XmlSkillEntry[] = [];
	for (const m of masked.matchAll(/<Skill(?=[\s/>])[^<>]*>/g)) {
		const openTag = guideXml.slice(m.index, m.index + m[0].length);
		const source = attrValue(openTag, "source");
		const skippedSupport = attrValue(openTag, "skippedSupport") === "true";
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
		entries.push({ source, skillId, skippedSupport });
	}
	return entries;
}

/**
 * R-32b rule 4: `<Skill source="...">` elements actually carried by the rebuilt XML, mapped from
 * `source` to the first gem's `skillId` (or null when no gem with `skillId` is inside).
 */
export function findCarriedGrantedSkills(
	guideXml: string,
): Map<string, Set<string | null>> {
	const carried = new Map<string, Set<string | null>>();
	for (const entry of parseXmlSkills(guideXml)) {
		if (!entry.source) continue;
		const set = carried.get(entry.source);
		if (set) set.add(entry.skillId);
		else carried.set(entry.source, new Set([entry.skillId]));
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

/**
 * R-08-granted item 7: a `.build` guide's facts without the skills its items grant that the file did not carry.
 * The weapon-set matching (R-07) reads these: a skill the file says nothing about must not decide it.
 */
export function withoutUncarriedItemSkills(
	guideFacts: BuildFacts,
	guideXml: string,
): BuildFacts {
	const carried = findCarriedGrantedSkills(guideXml);
	const groups = guideFacts.skills.groups.filter(
		(g) => !g.source?.startsWith("Item:") || isCarriedGrantedGroup(g, carried),
	);
	return { ...guideFacts, skills: { ...guideFacts.skills, groups } };
}

export const isUnique = (item: ItemFact | null): boolean =>
	item !== null &&
	(item.rarity.toUpperCase() === "UNIQUE" ||
		/^Rarity:\s*UNIQUE\b/im.test(item.text));

/** Slots whose guide item is a unique (in a `.build` file, rebuilt from a unique name only). */
export function findUniqueGuideSlots(guideFacts: BuildFacts): Set<string> {
	const slots = new Set<string>();
	for (const entry of guideFacts.items.slots) {
		if (isUnique(entry.item)) slots.add(entry.slot);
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

/**
 * R-32e rule 7: maps guide groups that lost an unknown support to their `indexedGuide` indices.
 * Prefers the `skippedSupport="true"` marker emitted by `fromBuildFile` (aligned 1-to-1 with
 * non-granted groups in order, and granted groups by `source` + first gem `skillId`) so two file
 * groups sharing an active gem stay distinct even when granted groups or skipped default attacks
 * shift PoB's numbering. Falls back to matching by active gem name when the XML carries no markers.
 */
function findSkippedSupportGuideIndices(
	xmlSkills: readonly XmlSkillEntry[],
	indexedGuide: readonly IndexedGroup[],
	skippedSupports: readonly SkippedSupport[],
): Set<number> {
	const guideIndices = new Set<number>();
	if (skippedSupports.length === 0) return guideIndices;

	if (xmlSkills.some((s) => s.skippedSupport)) {
		const nonGranted = indexedGuide.filter((g) => g.group.source === null);
		const granted = indexedGuide.filter((g) => g.group.source !== null);
		const usedGranted = new Set<number>();
		let nonGrantedPos = 0;
		for (const s of xmlSkills) {
			if (s.source === null) {
				const match = nonGranted[nonGrantedPos++];
				if (s.skippedSupport && match) guideIndices.add(match.index);
			} else {
				const match = granted.find(
					(g) =>
						!usedGranted.has(g.index) &&
						g.group.source === s.source &&
						(s.skillId === null ||
							(g.group.gems[0]?.skillId ?? null) === s.skillId),
				);
				if (match) {
					usedGranted.add(match.index);
					if (s.skippedSupport) guideIndices.add(match.index);
				}
			}
		}
		return guideIndices;
	}

	const skippedSkills = new Set(skippedSupports.map((s) => s.skill));
	for (const g of indexedGuide) {
		if (skippedSkills.has(g.name)) guideIndices.add(g.index);
	}
	return guideIndices;
}

function findPartialGuideSkillGroups(
	guideXml: string,
	guideGroups: SkillGroupFact[],
	userGroups: SkillGroupFact[],
	skippedSupports: readonly SkippedSupport[],
	userFlags?: UserFlags,
): {
	guideGroupNumbers: Set<number>;
	userGroupIds: Set<string>;
	skippedSupportGuideGroups: Set<number>;
	skippedSupportGuideOnlyGroups: Set<number>;
	skippedSupportGuideGroupIds: Set<string>;
	skippedSupportUserGroups: Set<string>;
} {
	const xmlSkills = parseXmlSkills(guideXml);
	const carried = new Map<string, Set<string | null>>();
	for (const entry of xmlSkills) {
		if (!entry.source) continue;
		const set = carried.get(entry.source);
		if (set) set.add(entry.skillId);
		else carried.set(entry.source, new Set([entry.skillId]));
	}
	const indexedGuide = indexGroups(guideGroups);
	const indexedUser = indexGroups(userGroups);
	const { guideForUser, pairedGuideIndices } = pairGroups(
		indexedGuide,
		indexedUser,
		userFlags,
	);

	const guideGroupNumbers = new Set<number>();
	for (const g of indexedGuide) {
		if (g.group.source !== null && !isCarriedGrantedGroup(g.group, carried)) {
			guideGroupNumbers.add(g.index + 1);
		}
	}

	const skippedGuideIndices = findSkippedSupportGuideIndices(
		xmlSkills,
		indexedGuide,
		skippedSupports,
	);
	const skippedSupportGuideGroups = new Set<number>();
	const skippedSupportGuideOnlyGroups = new Set<number>();
	const skippedSupportGuideGroupIds = new Set<string>();
	for (const g of indexedGuide) {
		if (skippedGuideIndices.has(g.index)) {
			skippedSupportGuideGroups.add(g.index + 1);
			if (!pairedGuideIndices.has(g.index) && !g.granted) {
				skippedSupportGuideOnlyGroups.add(g.index + 1);
				skippedSupportGuideGroupIds.add(groupPairKey(g.key, g.occurrence));
			}
		}
	}

	const userGroupIds = new Set<string>();
	const skippedSupportUserGroups = new Set<string>();
	for (const u of indexedUser) {
		const paired = guideForUser.get(u.index);
		if (!paired) continue;
		const pairKey = groupPairKey(u.key, u.occurrence);
		if (guideGroupNumbers.has(paired.index + 1)) {
			userGroupIds.add(pairKey);
		}
		if (skippedGuideIndices.has(paired.index)) {
			skippedSupportUserGroups.add(pairKey);
		}
	}

	return {
		guideGroupNumbers,
		userGroupIds,
		skippedSupportGuideGroups,
		skippedSupportGuideOnlyGroups,
		skippedSupportGuideGroupIds,
		skippedSupportUserGroups,
	};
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
	delete copy.offHandNeeds;
	delete copy.reason;
	delete copy.place;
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
	skippedSupportUserGroups: ReadonlySet<string>,
): PartialGuideNotMeasuredKind | null {
	if (
		(u.kind === "support" || u.kind === "gem-level") &&
		uncarriedUserGroups.has(groupPairKey(u.groupKey, u.groupOccurrence))
	) {
		return "granted-group";
	}
	if (
		u.kind === "weapon-set-group" &&
		uncarriedUserGroups.has(groupPairKey(u.key, u.occurrence))
	) {
		return "granted-group";
	}
	if (
		u.kind === "support" &&
		skippedSupportUserGroups.has(groupPairKey(u.groupKey, u.groupOccurrence))
	) {
		return "skipped-support";
	}
	if (u.kind === "gem-level" || u.kind === "jewel" || u.kind === "anoint") {
		return u.kind;
	}
	if (u.kind === "config" && u.key.startsWith("quest")) {
		return "quest-reward";
	}
	if (u.kind === "item") {
		// The guide item of the slot itself is another charm (R-08-charm-place).
		if (u.place) return isUnique(u.guide) ? "unique-name-item" : null;
		return slotKinds.get(u.slot) ?? null;
	}
	return null;
}

function findSuppressedLoopSets(
	units: readonly ClassifiedUnit[],
	slotKinds: SlotKinds,
	uncarriedUserGroups: ReadonlySet<string>,
	skippedSupportUserGroups: ReadonlySet<string>,
	present: Set<PartialGuideNotMeasuredKind>,
): Set<string> {
	const suppressed = new Set<string>();
	for (const u of units) {
		if (u.measuredBy !== "loop" || !u.setKey) continue;
		const kind = directSuppressKind(
			u,
			slotKinds,
			uncarriedUserGroups,
			skippedSupportUserGroups,
		);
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
	skippedSupportUserGroups: ReadonlySet<string>,
	skippedSupportGuideGroupIds: ReadonlySet<string>,
	suppressedSetKeys: ReadonlySet<string>,
	present: Set<PartialGuideNotMeasuredKind>,
): ClassifiedUnit {
	const direct = directSuppressKind(
		u,
		slotKinds,
		uncarriedUserGroups,
		skippedSupportUserGroups,
	);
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
	if (
		u.kind === "skill-group" &&
		u.op === "add" &&
		(u.measuredBy === "compare" || u.measuredBy === "loop") &&
		skippedSupportGuideGroupIds.has(groupPairKey(u.key, u.occurrence))
	) {
		return {
			...u,
			flags: withFlag(u.flags, "partial-guide-skipped-support"),
		};
	}
	return u;
}

function filterPartialGuideRow(
	r: Row,
	slotKinds: SlotKinds,
	uncarriedGuideGroups: ReadonlySet<number>,
	skippedSupportGuideGroups: ReadonlySet<number>,
	skippedSupportGuideOnlyGroups: ReadonlySet<number>,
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
	const groupMatch = /^group:(\d+)$/.exec(r.key);
	if (groupMatch) {
		const groupNum = Number(groupMatch[1]);
		if (skippedSupportGuideOnlyGroups.has(groupNum)) {
			return {
				...r,
				flags: withFlag(r.flags, "partial-guide-skipped-support"),
			};
		}
		if (skippedSupportGuideGroups.has(groupNum)) {
			present.add("skipped-support");
			return { ...r, partialGuideExcluded: true as const };
		}
	}
	const supportMatch = /^support:(\d+):/.exec(r.key);
	if (supportMatch) {
		const groupNum = Number(supportMatch[1]);
		if (uncarriedGuideGroups.has(groupNum)) {
			present.add("granted-group");
			return { ...r, partialGuideExcluded: true as const };
		}
		if (skippedSupportGuideGroups.has(groupNum)) {
			present.add("skipped-support");
			return { ...r, partialGuideExcluded: true as const };
		}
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
	/** R-32e rule 7: support gems skipped because PoB lacks them (`fromBuildFile`'s `skippedSupports`). */
	skippedSupports?: readonly SkippedSupport[];
	/** The chosen weapon-set mapping, so groups pair as the diff did (R-07). */
	weaponSetMapping: WeaponSetMapping;
	/** R-17n: when `"AverageDamage"`, partial-guide reasons say "average hit" instead of "DPS". */
	dpsStat?: DpsStat;
}): {
	units: ClassifiedUnit[];
	rows: Row[];
	partialGuide: PartialGuideReport;
} {
	const skippedSlots = input.skippedSlots ?? [];
	const skippedSupports = input.skippedSupports ?? [];
	const slotKinds = guideSlotKinds(input.guideFacts, skippedSlots);
	const skillGroups = findPartialGuideSkillGroups(
		input.guideXml,
		input.guideFacts.skills.groups,
		input.userFacts.skills.groups,
		skippedSupports,
		userFlagsFor(
			input.weaponSetMapping,
			isThreeSetComparison(input.guideFacts, input.userFacts),
		),
	);
	const present = new Set<PartialGuideNotMeasuredKind>(["guide-totals"]);
	// R-32e: a skipped guide item or support is listed even when no unit or row falls on it.
	if (skippedSlots.length > 0) present.add("skipped-item");
	if (skippedSupports.length > 0) present.add("skipped-support");
	const suppressedSetKeys = findSuppressedLoopSets(
		input.units,
		slotKinds,
		skillGroups.userGroupIds,
		skillGroups.skippedSupportUserGroups,
		present,
	);

	const units = input.units.map((u) =>
		filterPartialGuideUnit(
			u,
			slotKinds,
			skillGroups.userGroupIds,
			skillGroups.skippedSupportUserGroups,
			skillGroups.skippedSupportGuideGroupIds,
			suppressedSetKeys,
			present,
		),
	);
	const rows = input.rows.map((r) =>
		filterPartialGuideRow(
			r,
			slotKinds,
			skillGroups.guideGroupNumbers,
			skillGroups.skippedSupportGuideGroups,
			skillGroups.skippedSupportGuideOnlyGroups,
			present,
		),
	);

	const partialGuide: PartialGuideReport = {
		notMeasured: PARTIAL_GUIDE_ORDER.filter((what) => present.has(what)).map(
			(what) => ({
				what,
				reason: partialGuideReason(what, input.dpsStat),
			}),
		),
	};

	return { units, rows, partialGuide };
}
