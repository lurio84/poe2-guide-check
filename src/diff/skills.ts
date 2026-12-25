/** R-07 units (6) skill group, (7) support gem in a matched group, (8) gem level/quality. Contract: contracts/R-07-skills.md. */
import type { GemFact, SkillGroupFact, SkillsFacts } from "./skills-types.ts";
import type { Locked } from "./tree-connection.ts";

export type SkillGroupUnit = {
	kind: "skill-group";
	/** add: guide-only group; remove: user-only group; toggle: matched, only one side has it on (`isGroupOn`). */
	op: "add" | "remove" | "toggle";
	/** Skill id of the group's first enabled active gem, else of its first active gem; null when it has none. */
	key: string | null;
	/** Display name of that gem, "" when key is null. */
	name: string;
	/** 1-based position among the groups with this key in the build(s) that have it. */
	occurrence: number;
	guide: SkillGroupFact | null;
	user: SkillGroupFact | null;
	/** R-08-usable item 8, set by the report: a passive the player has not grants the skill of this guide-only group. */
	locked?: Locked;
};

export type SupportUnit = {
	kind: "support";
	op: "add" | "remove" | "toggle";
	groupKey: string | null;
	/** Display name of the user's group (`IndexedGroup.name`); absent when it has no active gem. */
	groupName?: string;
	groupOccurrence: number;
	/** `skillId ?? name` of the gem. */
	gemKey: string;
	name: string;
	/** 1-based position among this gem's duplicates in its group. */
	occurrence: number;
	guide: GemFact | null;
	user: GemFact | null;
};

/**
 * R-08-toggle: what the guide does to this gem, counting enabled gems only. "neither": only one side has it,
 * and disabled there. A `toggle` that is an "add" is the user's own gem, to be switched on.
 */
export function supportRole(unit: SupportUnit): "add" | "remove" | "neither" {
	if (unit.op === "toggle") return unit.user?.enabled ? "remove" : "add";
	const gem = unit.op === "add" ? unit.guide : unit.user;
	return gem?.enabled === false ? "neither" : unit.op;
}

/** The gem's name on one side, marked when that side has it disabled. */
export const gemSideName = (gem: GemFact): string =>
	gem.enabled === false ? `${gem.name} (disabled)` : gem.name;

/**
 * R-08-group-toggle: a group works only when it is switched on and at least one of its active gems is (a group of
 * supports alone has only its own switch).
 */
export const isGroupOn = (group: SkillGroupFact): boolean => {
	const active = group.gems.filter((g) => !g.support);
	return (
		group.enabled && (active.length === 0 || active.some((g) => g.enabled))
	);
};

/** A group's name, with "(disabled)" when it does not work: `gemSideName` for a whole group. */
export const groupSideName = (name: string, group: SkillGroupFact): string =>
	isGroupOn(group) ? name : `${name} (disabled)`;

export type GemLevelUnit = {
	kind: "gem-level";
	groupKey: string | null;
	/** As in `SupportUnit`. */
	groupName?: string;
	groupOccurrence: number;
	gemKey: string;
	name: string;
	occurrence: number;
	causes: ("level" | "corruption" | "quality")[];
	guide: GemLevelSide;
	user: GemLevelSide;
};

export type GemLevelSide = {
	level: number;
	corruptLevel: number;
	/** `max(level + corruptLevel, 1)`, the level PoB2 computes the skill at. */
	effectiveLevel: number;
	quality: number;
};

/** Level fields of a gem as PoB2 computes it (`CalcSetup.lua:2298`). */
function levelSide(gem: GemFact): GemLevelSide {
	return {
		level: gem.level,
		corruptLevel: gem.corruptLevel,
		effectiveLevel: Math.max(gem.level + gem.corruptLevel, 1),
		quality: gem.quality,
	};
}

export type SkillDiffUnit = SkillGroupUnit | SupportUnit | GemLevelUnit;

export type IndexedGroup = {
	index: number;
	key: string | null;
	name: string;
	occurrence: number;
	granted: boolean;
	gemKeys: Set<string>;
	group: SkillGroupFact;
};

type CandidatePair = {
	guideIndex: number;
	userIndex: number;
	overlap: number;
	flagsDiffer: number;
};

function gemKey(gem: GemFact): string {
	return gem.skillId ?? gem.name;
}

/** A user group's `[set1, set2]` flags as compared with the guide's (default: raw). */
export type SetFlags = [boolean, boolean, boolean];
/** Weapon-set flags of both sides after a candidate mapping (user flags in the guide's numbering). */
export type UserFlags = {
	guide: (group: IndexedGroup) => SetFlags;
	user: (group: IndexedGroup) => SetFlags;
};

const rawSetFlags = (g: IndexedGroup): SetFlags => [
	g.group.set1,
	g.group.set2,
	g.group.set3 !== false,
];
const rawFlags: UserFlags = { guide: rawSetFlags, user: rawSetFlags };

export function indexGroups(groups: SkillGroupFact[]): IndexedGroup[] {
	const counts = new Map<string | null, number>();
	return groups.map((group, index) => {
		const actives = group.gems.filter((g) => !g.support);
		const active = actives.find((g) => g.enabled) ?? actives[0];
		const key = active ? gemKey(active) : null;
		const name = active ? active.name : "";
		const occurrence = (counts.get(key) ?? 0) + 1;
		counts.set(key, occurrence);
		const gemKeys = new Set(group.gems.map(gemKey));
		const granted = group.source !== null;
		return { index, key, name, occurrence, granted, gemKeys, group };
	});
}

function countOverlap(a: Set<string>, b: Set<string>): number {
	let count = 0;
	for (const k of a) {
		if (b.has(k)) count += 1;
	}
	return count;
}

function flagsDiffer(
	g: IndexedGroup,
	u: IndexedGroup,
	userFlags: UserFlags,
): number {
	const a = userFlags.guide(g);
	const b = userFlags.user(u);
	return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] ? 0 : 1;
}

function groupByKey<T, K>(items: T[], getKey: (item: T) => K): Map<K, T[]> {
	const map = new Map<K, T[]>();
	for (const item of items) {
		const key = getKey(item);
		const list = map.get(key);
		if (list) list.push(item);
		else map.set(key, [item]);
	}
	return map;
}

function pairKeyBucket(
	gList: IndexedGroup[],
	uList: IndexedGroup[],
	guideGroups: IndexedGroup[],
	guideForUser: Map<number, IndexedGroup>,
	pairedGuideIndices: Set<number>,
	userFlags: UserFlags,
): void {
	const candidates: CandidatePair[] = [];
	for (const g of gList) {
		for (const u of uList) {
			candidates.push({
				guideIndex: g.index,
				userIndex: u.index,
				overlap: countOverlap(g.gemKeys, u.gemKeys),
				flagsDiffer: flagsDiffer(g, u, userFlags),
			});
		}
	}

	candidates.sort(
		(a, b) =>
			b.overlap - a.overlap ||
			a.flagsDiffer - b.flagsDiffer ||
			a.guideIndex - b.guideIndex ||
			a.userIndex - b.userIndex,
	);

	for (const c of candidates) {
		if (pairedGuideIndices.has(c.guideIndex) || guideForUser.has(c.userIndex)) {
			continue;
		}
		const guideEntry = guideGroups[c.guideIndex];
		if (!guideEntry) continue;
		pairedGuideIndices.add(c.guideIndex);
		guideForUser.set(c.userIndex, guideEntry);
	}
}

export function pairGroups(
	guideGroups: IndexedGroup[],
	userGroups: IndexedGroup[],
	userFlags: UserFlags = rawFlags,
): {
	guideForUser: Map<number, IndexedGroup>;
	pairedGuideIndices: Set<number>;
} {
	const bucket = (entry: IndexedGroup): string =>
		JSON.stringify([entry.granted, entry.key]);
	const guideByKey = groupByKey(guideGroups, bucket);
	const userByKey = groupByKey(userGroups, bucket);
	const guideForUser = new Map<number, IndexedGroup>();
	const pairedGuideIndices = new Set<number>();

	for (const [key, gList] of guideByKey) {
		const uList = userByKey.get(key);
		if (!uList) continue;
		pairKeyBucket(
			gList,
			uList,
			guideGroups,
			guideForUser,
			pairedGuideIndices,
			userFlags,
		);
	}

	return { guideForUser, pairedGuideIndices };
}

type GroupRef = Pick<SupportUnit, "groupKey" | "groupName" | "groupOccurrence">;

function diffGemPair(
	group: GroupRef,
	gk: string,
	occ: number,
	guideGem: GemFact,
	userGem: GemFact,
	supportUnits: SupportUnit[],
	gemLevelUnits: GemLevelUnit[],
): void {
	if (guideGem.enabled !== userGem.enabled) {
		supportUnits.push({
			kind: "support",
			op: "toggle",
			...group,
			gemKey: gk,
			name: userGem.name,
			occurrence: occ,
			guide: guideGem,
			user: userGem,
		});
	}
	const g = levelSide(guideGem);
	const u = levelSide(userGem);
	if (g.effectiveLevel !== u.effectiveLevel || g.quality !== u.quality) {
		const causes: GemLevelUnit["causes"] = [];
		if (g.effectiveLevel !== u.effectiveLevel) {
			if (g.level !== u.level) causes.push("level");
			if (g.corruptLevel !== u.corruptLevel) causes.push("corruption");
		}
		if (g.quality !== u.quality) causes.push("quality");
		gemLevelUnits.push({
			kind: "gem-level",
			...group,
			gemKey: gk,
			name: userGem.name,
			occurrence: occ,
			causes,
			guide: g,
			user: u,
		});
	}
}

/**
 * The guide's copy paired with each of the user's copies of one gem (indices into `guide`). Copies pair in list
 * order; for a support, enabled copies pair first and then an enabled one with a disabled one, so the same
 * enabled copies in another order are no difference (R-08-toggle).
 */
function pairCopies(
	guide: readonly GemFact[],
	user: readonly GemFact[],
): (number | undefined)[] {
	if (!user[0]?.support)
		return user.map((_, i) => (i < guide.length ? i : undefined));
	const out: (number | undefined)[] = user.map(() => undefined);
	const free = new Set(guide.keys());
	for (const [guideOn, userOn] of [
		[true, true],
		[true, false],
		[false, true],
		[false, false],
	]) {
		for (const [i, gem] of user.entries()) {
			if (out[i] !== undefined || gem.enabled !== userOn) continue;
			const g = [...free].find((k) => guide[k]?.enabled === guideOn);
			if (g === undefined) break;
			free.delete(g);
			out[i] = g;
		}
	}
	return out;
}

function diffPairedGems(
	guideEntry: IndexedGroup,
	userEntry: IndexedGroup,
	supportUnits: SupportUnit[],
	gemLevelUnits: GemLevelUnit[],
): void {
	const group: GroupRef = {
		groupKey: userEntry.key,
		...(userEntry.name ? { groupName: userEntry.name } : {}),
		groupOccurrence: userEntry.occurrence,
	};
	const skip = userEntry.granted ? 1 : 0;
	const guideGems = guideEntry.group.gems.slice(skip);
	const userGems = userEntry.group.gems.slice(skip);
	const guideByKey = groupByKey(guideGems, gemKey);
	const pairs = new Map(
		[...groupByKey(userGems, gemKey)].map(([key, copies]) => [
			key,
			pairCopies(guideByKey.get(key) ?? [], copies),
		]),
	);

	const userCounts = new Map<string, number>();
	for (const userGem of userGems) {
		const gk = gemKey(userGem);
		const occ = (userCounts.get(gk) ?? 0) + 1;
		userCounts.set(gk, occ);
		const paired = pairs.get(gk)?.[occ - 1];
		const guideGem =
			paired === undefined ? undefined : guideByKey.get(gk)?.[paired];
		if (!guideGem) {
			supportUnits.push({
				kind: "support",
				op: "remove",
				...group,
				gemKey: gk,
				name: userGem.name,
				occurrence: occ,
				guide: null,
				user: userGem,
			});
			continue;
		}
		diffGemPair(group, gk, occ, guideGem, userGem, supportUnits, gemLevelUnits);
	}

	const guideCounts = new Map<string, number>();
	for (const guideGem of guideGems) {
		const gk = gemKey(guideGem);
		const occ = (guideCounts.get(gk) ?? 0) + 1;
		guideCounts.set(gk, occ);
		if (!pairs.get(gk)?.includes(occ - 1)) {
			supportUnits.push({
				kind: "support",
				op: "add",
				...group,
				gemKey: gk,
				name: guideGem.name,
				occurrence: occ,
				guide: guideGem,
				user: null,
			});
		}
	}
}

export function diffSkills(
	guide: SkillsFacts,
	user: SkillsFacts,
	userFlags?: UserFlags,
): SkillDiffUnit[] {
	const guideGroups = indexGroups(guide.groups);
	const userGroups = indexGroups(user.groups);
	const { guideForUser, pairedGuideIndices } = pairGroups(
		guideGroups,
		userGroups,
		userFlags,
	);

	const groupUnits: SkillGroupUnit[] = [];
	const supportUnits: SupportUnit[] = [];
	const gemLevelUnits: GemLevelUnit[] = [];

	for (const userEntry of userGroups) {
		const guideEntry = guideForUser.get(userEntry.index);
		if (!guideEntry) {
			if (userEntry.granted) continue;
			groupUnits.push({
				kind: "skill-group",
				op: "remove",
				key: userEntry.key,
				name: userEntry.name,
				occurrence: userEntry.occurrence,
				guide: null,
				user: userEntry.group,
			});
			continue;
		}
		const guideOn = isGroupOn(guideEntry.group);
		const toggled = guideOn !== isGroupOn(userEntry.group);
		if (toggled) {
			groupUnits.push({
				kind: "skill-group",
				op: "toggle",
				key: userEntry.key,
				name: userEntry.name,
				occurrence: userEntry.occurrence,
				guide: guideEntry.group,
				user: userEntry.group,
			});
		}
		const gemUnits: SupportUnit[] = [];
		diffPairedGems(guideEntry, userEntry, gemUnits, gemLevelUnits);
		// The group's toggle switches these active gems too, so they are no second difference.
		const inToggle = (u: SupportUnit): boolean =>
			toggled &&
			u.op === "toggle" &&
			u.guide?.support !== true &&
			u.guide?.enabled === guideOn;
		supportUnits.push(...gemUnits.filter((u) => !inToggle(u)));
	}

	for (const guideEntry of guideGroups) {
		if (pairedGuideIndices.has(guideEntry.index) || guideEntry.granted)
			continue;
		groupUnits.push({
			kind: "skill-group",
			op: "add",
			key: guideEntry.key,
			name: guideEntry.name,
			occurrence: guideEntry.occurrence,
			guide: guideEntry.group,
			user: null,
		});
	}

	return [...groupUnits, ...supportUnits, ...gemLevelUnits];
}
