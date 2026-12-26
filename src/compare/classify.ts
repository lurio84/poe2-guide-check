/** R-17 slice 2: classify R-07 diff units against ComparePowerBuilder rows. */
import {
	type AnointUnit,
	anointsWith,
	itemAnoints,
	sameAnointSet,
	setItemAnoints,
} from "../diff/anoints.ts";
import type { DiffUnit } from "../diff/index.ts";
import type { ItemUnit, JewelUnit } from "../diff/items.ts";
import type { UnplacedReason } from "../diff/placement.ts";
import {
	type GemLevelUnit,
	type IndexedGroup,
	indexGroups,
	isGroupOn,
	pairGroups,
	type SkillGroupUnit,
	type SupportUnit,
	supportRole,
	type UserFlags,
} from "../diff/skills.ts";
import type { GemFact, SkillGroupFact } from "../diff/skills-types.ts";
import type {
	AscendancyUnit,
	PassiveChoiceUnit,
	TreeUnit,
} from "../diff/tree.ts";
import type { Locked } from "../diff/tree-connection.ts";
import { type ItemFact, type JewelFact, rawItemText } from "../diff/types.ts";
import {
	isTwoSetMapping,
	userSetOf,
	userSlotFor,
	WEAPON_SWAP,
	type WeaponSetMapping,
	weaponSetSlots,
} from "../diff/weaponsets.ts";
import { charmTries, placeCharm, type TickedByCharm } from "./charm-places.ts";
import { keepsPassives } from "./jewel-places.ts";
import { FAILED_NOTE } from "./loop-recovery.ts";
import { type MainSkillChange, mainSkillChange } from "./main-skill-change.ts";
import {
	INFINITE_DPS,
	isGroupAtSupportLimit,
	isOtherSetSlot,
	movesWeaponSet1,
} from "./rows.ts";
import type {
	Candidate,
	ClassifiedUnit,
	LoopGemOp,
	LoopJewelSetRequest,
	LoopRequest,
	LoopResult,
	LoopSlotsetRequest,
	Measurement,
	Row,
	UnmeasuredReason,
} from "./types.ts";
import { needsWeaponPair, type WeaponPairCheck } from "./weapon-pairs.ts";
import type { WeaponSetNodes } from "./weapon-set-nodes.ts";

export type SlotEntry = { slot: string; item: ItemFact | null };

export type RowLike = Pick<
	Row,
	"key" | "category" | "name" | "dps" | "dpsPercent" | "ehp" | "ehpPercent"
> &
	Partial<
		Pick<Row, "zero" | "ambiguous" | "ambiguousKeys" | "locked" | "grantedBy">
	>;

export type ClassifyInput = {
	units: readonly DiffUnit[];
	rows: readonly RowLike[];
	/** R-08-jewel-place: guide sockets whose jewel row already holds the measured place, inner jewels included. */
	placedJewels?: ReadonlySet<number>;
	candidates?: readonly Candidate[];
	weaponSetMapping: WeaponSetMapping;
	/** User flags under the chosen mapping, so pairing matches the diff's (R-07). */
	userFlags: UserFlags;
	/** The guide's socket groups, so a skill-group unit finds its `group:<index>` (1-based). */
	guideGroups: SkillGroupFact[];
	/** Optional user socket groups, so gem loop units resolve R-07 paired group/gem indices. */
	userGroups?: SkillGroupFact[];
	/** Optional 1-based user main socket group index, for `outsideMetric` on non-main gem loop units. */
	userMainGroup?: number;
	/** Optional full slot lists so ring checks (Kalandra's Touch, other-slot rings) see unchanged ring slots too. */
	guideSlots?: readonly SlotEntry[];
	userSlots?: readonly SlotEntry[];
	/** R-08-charm-place: the user's charms that alone give a condition the profile has ticked. */
	tickedByCharm?: TickedByCharm;
	/** Optional guide jewels (with `grantedSockets`), so socket-granting jewels group with their granted sockets. */
	guideJewels?: readonly JewelFact[];
	/** Optional user jewels (with `grantedSockets`), so user granted-socket remove units fold into a parent swap set. */
	userJewels?: readonly JewelFact[];
	/** Optional allocated user passive node IDs, so jewelsets in unallocated parent sockets carry `outsideMetric: true`. */
	userAllocatedNodeIds?: ReadonlySet<number> | readonly number[];
	/** Results from `loopMeasure`, keyed by request id; when provided, loop-eligible units become `measuredBy: "loop"`. */
	loopResults?: readonly LoopResult[];
	/** R-08-recover: what the engine failed on: loop request ids, and keys of rows it could not check or place. */
	failedLoops?: ReadonlySet<string>;
	/** R-08-granted item 8: keys of the Compare rows PoB2 failed on. */
	failedRows?: ReadonlySet<string>;
	/** R-11d: PoB `var -> ifSkill[]` map from ConfigOptions.lua, attached to `kind: "config"` units. */
	configIfSkill?: ReadonlyMap<string, readonly string[]>;
	/**
	 * R-08-swap: each build's active weapon set (`<Items useSecondWeaponSet>`), or its main skill's set when
	 * R-07b chose the mapping by main skill; the guide's enables the swapped slotset.
	 */
	guideActiveWeaponSet?: 1 | 2;
	userActiveWeaponSet?: 1 | 2;
	/** R-33e rule 2: both builds' main skills are computed in weapon set 3. */
	mainSkillInSet3?: boolean;
	/** R-33f: `false` for the guide passives that are listed but not measured, by node id. */
	nodeSets?: WeaponSetNodes["nodeSets"];
	/** R-33f: the guide's set of each set-bound passive, so the note says whose third set it is. */
	guideNodeSets?: WeaponSetNodes["guideSets"];
	/** R-08-weapon-pair: which weapon changes of the measured set PoB2 allows on their own. */
	weaponPairs?: WeaponPairCheck;
};

const KALANDRA_NAME = "Kalandra's Touch";
export const KALANDRA_SET_KEY = "slotset:Ring 1+Ring 2";
const RING_SLOTS = new Set(["Ring 1", "Ring 2"]);

const isWeaponSlot = (slot: string): boolean => slot in WEAPON_SWAP;
const isRingSlot = (slot: string): boolean => RING_SLOTS.has(slot);

const other = (note: string): Measurement => ({
	measuredBy: "none",
	reason: "other",
	note,
});

const unmeasured = (
	reason: Exclude<UnmeasuredReason, "other">,
): Measurement => ({
	measuredBy: "none",
	reason,
});

function findGuideGroupIndex(
	indexed: readonly IndexedGroup[],
	unit: SkillGroupUnit,
): number | null {
	if (unit.guide !== null) {
		const byRef = indexed.find((g) => g.group === unit.guide);
		if (byRef) return byRef.index + 1;
	}
	const byKey = indexed.find(
		(g) => g.key === unit.key && g.occurrence === unit.occurrence,
	);
	return byKey ? byKey.index + 1 : null;
}

function findUserGroupIndex(
	indexed: readonly IndexedGroup[],
	unit: SkillGroupUnit,
): number | null {
	if (unit.user !== null) {
		const byRef = indexed.find((g) => g.group === unit.user);
		if (byRef) return byRef.index + 1;
	}
	const byKey = indexed.find(
		(g) => g.key === unit.key && g.occurrence === unit.occurrence,
	);
	return byKey ? byKey.index + 1 : null;
}

type PairedGroup = {
	userEntry: IndexedGroup;
	guideEntry: IndexedGroup;
};

type GemContext = {
	pairedByGroup: ReadonlyMap<string, PairedGroup>;
	swapByGroup: ReadonlyMap<string, { add: SupportUnit; remove: SupportUnit }>;
	setSwapByGroup: ReadonlyMap<
		string,
		{ adds: SupportUnit[]; removes: SupportUnit[] }
	>;
};

type JewelSetPlan = {
	id: string;
	parentNodeId: number;
	memberNodeIds: number[];
	request: LoopJewelSetRequest;
};

/** R-08-swap: the guide's active-set weapons measured as one slotset on their mapped user slots. */
type SwapSetPlan = {
	setKey: string;
	guideSlots: readonly string[];
	/** The user's active set is not the mapped counterpart: the swap touches only an inactive set. */
	inactive: boolean;
	request: LoopSlotsetRequest;
};

type ClassifyCtx = {
	rows: readonly RowLike[];
	rowByKey: ReadonlyMap<string, RowLike>;
	ambiguousKeys: ReadonlySet<string>;
	indexedGuide: readonly IndexedGroup[];
	indexedUser: readonly IndexedGroup[];
	weaponSetMapping: WeaponSetMapping;
	claim: (keys: string[]) => Measurement;
	claimed: Set<string>;
	hasKalandra: boolean;
	hasCrossSlotAmbiguousRing: boolean;
	guideRingBySlot: ReadonlyMap<string, ItemFact | null>;
	userRingBySlot: ReadonlyMap<string, ItemFact | null>;
	jewelSetByNodeId: ReadonlyMap<number, JewelSetPlan>;
	swapSet: SwapSetPlan | null;
	thirdSet: SwapSetPlan | null;
	pairSet: SwapSetPlan | null;
	userSlots: readonly SlotEntry[];
	tickedByCharm: TickedByCharm | undefined;
	weaponPairs: WeaponPairCheck | undefined;
	mainSkillInSet3: boolean;
	userAllocatedNodes: ReadonlySet<number> | null;
	gemCtx: GemContext | null;
	userMainGroup: number | undefined;
	loopResultsById: ReadonlyMap<string, LoopResult>;
	loopRequests: LoopRequest[];
	loopRequestIds: Set<string>;
	/** The request the unit being measured asked for, or the key of its Compare row when PoB2 failed on that. */
	unitRequest?: string;
	failedRows: ReadonlySet<string>;
	nodeSets: WeaponSetNodes["nodeSets"];
	guideNodeSets: WeaponSetNodes["guideSets"];
};

function addLoopRequest(ctx: ClassifyCtx, req: LoopRequest): void {
	ctx.unitRequest = req.id;
	if (ctx.loopRequestIds.has(req.id)) return;
	ctx.loopRequestIds.add(req.id);
	ctx.loopRequests.push(req);
}

function measureSingle(key: string, ctx: ClassifyCtx): Measurement | null {
	if (ctx.failedRows.has(key)) {
		ctx.unitRequest = key;
		return other(FAILED_NOTE);
	}
	if (ctx.ambiguousKeys.has(key)) return other("ambiguous");
	return ctx.rowByKey.has(key) ? ctx.claim([key]) : null;
}

/** R-33f rule 2: the unit's target, or without a target every node, is a passive that is not measured. */
function isUnmeasuredSetPath(unit: TreeUnit, ctx: ClassifyCtx): boolean {
	return decidingNodes(unit).every((id) => ctx.nodeSets[String(id)] === false);
}

const decidingNodes = (unit: TreeUnit): number[] =>
	unit.target !== null ? [unit.target] : unit.nodes;

/** Whose third weapon set keeps the path from being measured: the guide's, the user's or both. */
function thirdSetNote(unit: TreeUnit, ctx: ClassifyCtx): string {
	const sets = new Set(
		decidingNodes(unit).map((id) => ctx.guideNodeSets.get(id) ?? 3),
	);
	const [set = 3] = sets;
	if (userSetOf(3, ctx.weaponSetMapping) === 3)
		return "only in the third weapon set";
	if (sets.size > 1) return "only in the guide's or your third weapon set";
	return set === 3
		? "only in the guide's third weapon set"
		: `only in the guide's weapon set ${set}, which is your third weapon set`;
}

/** "A", "A and B", "A, B and C" */
const listed = (names: readonly string[]): string =>
	names.length > 1
		? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
		: names.join("");

function lockedNote({ way, until, only, orItem }: Locked): string {
	const who = only && `only ${/^[aeiou]/i.test(only) ? "an" : "a"} ${only}`;
	if (who)
		return orItem
			? `you need an item that grants it (${who} can take ${listed(until)})`
			: `${who} can have it (${listed(until)})`;
	return `${way ? "the way to it" : "it"} is locked until you take ${listed(until)}${orItem ? " or wear an item that grants it" : ""}`;
}

/** R-08-path rules 4 and 7: why a unit the player cannot take as it is has no figure. */
function apartNote({ apart = [], after, locked }: TreeUnit): string {
	if (locked) return lockedNote(locked);
	if (after !== undefined)
		return after === null
			? "it connects once you take other guide paths"
			: `it connects once you take the path to ${after}`;
	return apart.length === 0
		? "it does not connect to your tree"
		: `it connects only through your weapon set ${apart.join(" and ")} points`;
}

/** R-08-path: the whole path is one change; its `node:` rows are its parts and are never ranked beside it. */
function measurePath(
	unit: TreeUnit,
	keys: readonly string[],
	ctx: ClassifyCtx,
): Measurement {
	const rowKeys = keys.filter((k) => ctx.rowByKey.has(k));
	for (const k of rowKeys) ctx.claimed.add(k);
	const id = `path:${unit.target ?? unit.nodes[0]}`;
	addLoopRequest(ctx, {
		id,
		kind: "path",
		nodes: unit.nodes.flatMap((node) => {
			const set = ctx.nodeSets[String(node)] ?? 0;
			return set === false ? [] : [{ id: node, set }];
		}),
	});
	const res = ctx.loopResultsById.get(id);
	return res
		? { measuredBy: "loop", ...loopFigures(res), rowKeys }
		: other("not evaluated");
}

function measureTree(unit: TreeUnit, ctx: ClassifyCtx): Measurement {
	if (unit.op === "remove") return other("removal");
	if (isUnmeasuredSetPath(unit, ctx)) {
		return other(thirdSetNote(unit, ctx));
	}
	const keys = unit.nodes.map((id) => `node:${id}`);
	if (unit.apart) {
		// The rows of passives nobody can take as they are belong to this unit, not to "unmapped".
		for (const k of keys) ctx.claimed.add(k);
		return other(apartNote(unit));
	}
	if (unit.nodes.length > 1) return measurePath(unit, keys, ctx);
	if (keys.some((k) => ctx.ambiguousKeys.has(k))) return other("ambiguous");
	const rowKeys = keys.filter((k) => ctx.rowByKey.has(k));
	return rowKeys.length > 0 ? ctx.claim(rowKeys) : other("not evaluated");
}

function measureAscendancy(
	unit: AscendancyUnit,
	ctx: ClassifyCtx,
): Measurement {
	if (unit.op === "remove") return other("removal");
	return measureSingle(`node:${unit.nodeId}`, ctx) ?? other("not evaluated");
}

const rawTextOf = (item: ItemFact | null | undefined): string | null =>
	item ? rawItemText(item) : null;

function measureKalandraRing(ctx: ClassifyCtx): Measurement {
	ctx.claimed.add("slot:Ring 1");
	ctx.claimed.add("slot:Ring 2");
	// `false` empties the slot: a null would shorten the list on its way to Lua.
	const guideTexts = ["Ring 1", "Ring 2"].map(
		(slot) => rawTextOf(ctx.guideRingBySlot.get(slot)) ?? false,
	);
	addLoopRequest(ctx, {
		id: KALANDRA_SET_KEY,
		kind: "slotset",
		slots: ["Ring 1", "Ring 2"],
		guideTexts,
		...(guideTexts.includes(false) ? { explicitEmpty: true } : {}),
	});
	const res = ctx.loopResultsById.get(KALANDRA_SET_KEY);
	if (res) {
		const rowKeys = ["slot:Ring 1", "slot:Ring 2"].filter(
			(k) => ctx.rowByKey.has(k) && !ctx.ambiguousKeys.has(k),
		);
		return {
			measuredBy: "loop",
			dpsPct: res.dpsPct,
			ehpPct: res.ehpPct,
			setKey: KALANDRA_SET_KEY,
			...(rowKeys.length > 0 ? { rowKeys } : {}),
		};
	}
	return unmeasured("same-name-item");
}

function isAmbiguousRing(unit: ItemUnit, ctx: ClassifyCtx): boolean {
	if (!isRingSlot(unit.slot) || unit.guide === null) return false;
	const otherSlot = unit.slot === "Ring 1" ? "Ring 2" : "Ring 1";
	const otherUserRing = ctx.userRingBySlot.get(otherSlot) ?? null;
	return otherUserRing !== null && otherUserRing.name === unit.guide.name;
}

function measureSameNameItem(unit: ItemUnit, ctx: ClassifyCtx): Measurement {
	if (isAmbiguousRing(unit, ctx)) return unmeasured("ambiguous-replacement");
	if (unit.guide === null) return unmeasured("same-name-item");
	const id = `slot:${unit.slot}`;
	// Another base ("Runemastered") is another name to PoB, so Compare has measured it already.
	if (ctx.rowByKey.has(id) && !ctx.ambiguousKeys.has(id))
		return ctx.claim([id]);
	addLoopRequest(ctx, {
		id,
		kind: "item",
		slot: unit.slot,
		guideText: rawItemText(unit.guide),
	});
	const res = ctx.loopResultsById.get(id);
	return res
		? { measuredBy: "loop", ...loopFigures(res) }
		: unmeasured("same-name-item");
}

/**
 * R-08-anoint: when the guide and user anoint sets on the slot differ, the guide item text with
 * its anoints replaced by the user's (removed when the user has none); null when the sets match.
 */
function anointAdjustedGuideText(
	guide: ItemFact,
	user: ItemFact | null,
): { text: string | null; note: string } | null {
	const guideAnoints = itemAnoints(rawItemText(guide));
	const userAnoints = user ? itemAnoints(rawItemText(user)) : [];
	if (sameAnointSet(guideAnoints, userAnoints)) return null;
	return {
		text: setItemAnoints(rawItemText(guide), userAnoints),
		note:
			userAnoints.length === 0
				? `without the guide's anoint ${guideAnoints.join(", ")}`
				: `with your anoint ${userAnoints.join(", ")}`,
	};
}

function anointAdjustedGuide(
	unit: ItemUnit,
): { text: string | null; note: string } | null {
	if (unit.guide === null) return null;
	return anointAdjustedGuideText(unit.guide, unit.user);
}

/**
 * Ring slots measured as a Kalandra set or flagged as ambiguous keep their measurement whole:
 * their anoints are not split, so nothing is counted twice.
 */
function ringSplitBlocked(
	slot: string,
	guide: ItemFact | null,
	ctx: ClassifyCtx,
): boolean {
	if (!isRingSlot(slot)) return false;
	if (ctx.hasKalandra || ctx.hasCrossSlotAmbiguousRing) return true;
	if (guide === null) return false;
	const otherSlot = slot === "Ring 1" ? "Ring 2" : "Ring 1";
	return ctx.userRingBySlot.get(otherSlot)?.name === guide.name;
}

function measureAnointAdjustedItem(
	unit: ItemUnit,
	adjusted: { text: string | null; note: string },
	ctx: ClassifyCtx,
): Measurement {
	const id = `slot:${unit.slot}`;
	// The Compare row mixes the item with the anoint; this unit and the anoint unit replace it.
	ctx.claimed.add(id);
	if (adjusted.text === null) return other("anoint edit: no Implicits line");
	addLoopRequest(ctx, {
		id,
		kind: "item",
		slot: unit.slot,
		guideText: adjusted.text,
	});
	const res = ctx.loopResultsById.get(id);
	if (!res) return other("not evaluated");
	const rowKeys =
		ctx.rowByKey.has(id) && !ctx.ambiguousKeys.has(id) ? [id] : [];
	return {
		measuredBy: "loop",
		...loopFigures(res),
		note: adjusted.note,
		...(rowKeys.length > 0 ? { rowKeys } : {}),
	};
}

function isUnmeasuredWeaponSlot(slot: string, ctx: ClassifyCtx): boolean {
	if (ctx.mainSkillInSet3) {
		if (!isTwoSetMapping(ctx.weaponSetMapping)) {
			return isWeaponSlot(slot) || isOtherSetSlot(slot);
		}
		return isWeaponSlot(slot);
	}
	return (
		(movesWeaponSet1(ctx.weaponSetMapping) && isWeaponSlot(slot)) ||
		isOtherSetSlot(slot)
	);
}

function measureAnoint(unit: AnointUnit, ctx: ClassifyCtx): Measurement {
	if (isUnmeasuredWeaponSlot(unit.slot, ctx)) return unmeasured("swap-slot");
	if (unit.user === null) return other("no user item on this slot");
	const anoints = anointsWith(
		itemAnoints(rawItemText(unit.user)),
		unit.guideAnoints,
		unit.notable,
	);
	const text = setItemAnoints(rawItemText(unit.user), anoints);
	if (text === null) return other("anoint edit: no Implicits line");
	const id = `anoint:${unit.slot}:${unit.notable}`;
	addLoopRequest(ctx, {
		id,
		kind: "item",
		slot: unit.userSlot ?? unit.slot,
		guideText: text,
	});
	const res = ctx.loopResultsById.get(id);
	return res
		? { measuredBy: "loop", dpsPct: res.dpsPct, ehpPct: res.ehpPct }
		: other("not evaluated");
}

/** The figures of a loop unit, with what else it does: another main skill, the keystone the user's off-hand needed. */
function loopFigures(res: LoopResult): {
	dpsPct: number;
	ehpPct: number;
	mainSkillChange?: MainSkillChange;
	offHandNeeds?: string;
} {
	const change = mainSkillChange(res.mainSkillBefore, res.mainSkillAfter);
	return {
		dpsPct: res.dpsPct,
		ehpPct: res.ehpPct,
		...(change ? { mainSkillChange: change } : {}),
		...(res.offHandNeeds ? { offHandNeeds: res.offHandNeeds } : {}),
	};
}

/** R-08-swap (spec/R-08-swap.md): a guide active-set weapon unit under a swapped mapping. */
function measureSwapSet(plan: SwapSetPlan, ctx: ClassifyCtx): Measurement {
	addLoopRequest(ctx, plan.request);
	const res = ctx.loopResultsById.get(plan.setKey);
	if (!res) return unmeasured("swap-slot");
	return {
		measuredBy: "loop",
		...loopFigures(res),
		// One slot is an ordinary single change, not a set.
		...(plan.request.slots.length > 1 ? { setKey: plan.setKey } : {}),
		...(plan.inactive && res.dpsPct === 0 && res.ehpPct === 0
			? { outsideMetric: true as const }
			: {}),
	};
}

function measureThirdSetItem(unit: ItemUnit, ctx: ClassifyCtx): Measurement {
	if (unit.guide === null) return other("removal");
	const adjusted = anointAdjustedGuide(unit);
	if (adjusted && adjusted.text === null) {
		return other("anoint edit: no Implicits line");
	}
	const id = `slot:${unit.slot}`;
	addLoopRequest(ctx, {
		id,
		kind: "item",
		slot: unit.userSlot ?? unit.slot,
		guideText: adjusted?.text ?? rawItemText(unit.guide),
	});
	const res = ctx.loopResultsById.get(id);
	return res
		? {
				measuredBy: "loop",
				...loopFigures(res),
				...(adjusted ? { note: adjusted.note } : {}),
			}
		: unmeasured("swap-slot");
}

/** R-07: a guide charm or jewel with no place on the user's build is listed with one of these. */
const UNPLACED_NOTES: Readonly<Record<UnplacedReason, string>> = {
	"guide-charm-limit":
		"over the guide's own charm limit, so the guide's build does not count it, and your build has no place left for it",
	"guide-charm-worn":
		"you already wear this charm; the guide's own build does not count it (over its charm limit)",
	"guide-charm-unticked":
		"unticked in the guide's PoB, so it is not counted under preset none; presets pinnacle-boss and mapping count it",
	"no-free-charm-slot": "all your charm slots are in use",
	"no-charm-slots": "you have no charm slots",
	"no-free-socket": "no free jewel socket to try it in",
};

/** The user's jewel, in a socket they have allocated, may keep passives no path reaches. */
const mayKeepPassives = (unit: JewelUnit, ctx: ClassifyCtx): boolean =>
	unit.user !== null &&
	ctx.userAllocatedNodes?.has(unit.nodeId) !== false &&
	keepsPassives(unit.user);

const keptPassivesNote = (res: LoopResult): { note?: string } =>
	res.lostPassives
		? {
				note:
					res.lostPassives === 1
						? "1 passive depends on this jewel"
						: `${res.lostPassives} passives depend on this jewel`,
			}
		: {};

/** R-08-kept-passives: the guide's jewel really put in the socket, so the passives go; it replaces the Compare row. */
function measurePassiveKeepingJewel(
	unit: JewelUnit,
	guide: ItemFact,
	ctx: ClassifyCtx,
): Measurement {
	const id = `jewel:${unit.nodeId}`;
	ctx.claimed.add(id);
	addLoopRequest(ctx, {
		id,
		kind: "jewelset",
		entries: [{ nodeId: unit.nodeId, text: rawItemText(guide) }],
	});
	const res = ctx.loopResultsById.get(id);
	return res
		? {
				measuredBy: "loop",
				...loopFigures(res),
				...keptPassivesNote(res),
			}
		: other("not evaluated");
}

/** R-07: a jewel paired with the same-named one in another socket (Compare skips equal names). */
function measureMovedSameNameJewel(
	unit: JewelUnit,
	guide: ItemFact,
	ctx: ClassifyCtx,
): Measurement {
	const id = `jewel:${unit.nodeId}`;
	addLoopRequest(ctx, {
		id,
		kind: "item",
		slot: `Jewel ${unit.nodeId}`,
		guideText: rawItemText(guide),
	});
	const res = ctx.loopResultsById.get(id);
	return res
		? { measuredBy: "loop", ...loopFigures(res) }
		: unmeasured("same-name-item");
}

/** R-08-weapon-pair item 5: why the guide's off-hand has no number, and what its main hand's number leaves out. */
function refusedPairNotes(check: WeaponPairCheck): {
	offHand: string;
	mainHand: string;
} {
	const needs = check.needs.join(" or ");
	const why = needs === "" ? "the pair is not allowed" : `needs ${needs}`;
	return {
		offHand:
			needs === ""
				? "Path of Building does not allow it next to the guide's weapon"
				: `next to the guide's weapon this needs ${needs}, which your build does not have`,
		mainHand: `without the guide's off-hand (${why})${check.mainAlone ? "" : " and without yours"}`,
	};
}

/**
 * R-08-weapon-pair: a guide weapon PoB2 does not allow on its own. Null when it does, and when the whole weapon
 * set moves together and the guide's pair fits.
 */
function measureWeaponPair(
	unit: ItemUnit,
	ctx: ClassifyCtx,
): Measurement | null {
	const check = ctx.weaponPairs;
	if (!check?.guideSlots.includes(unit.slot)) return null;
	if (check.wholeSet ? check.pair : !needsWeaponPair(unit.slot, check))
		return null;
	const notes = check.pair ? null : refusedPairNotes(check);
	if (notes && unit.slot === check.guideSlots[1]) return other(notes.offHand);
	const plan =
		ctx.pairSet ?? (ctx.mainSkillInSet3 ? ctx.thirdSet : ctx.swapSet);
	if (!plan) return unmeasured("swap-slot");
	const res = measureSwapSet(plan, ctx);
	return notes && res.measuredBy === "loop"
		? { ...res, note: notes.mainHand }
		: res;
}

/** R-08-weapon-pair item 5: a guide pair that does not fit on the user's build leaves only its main hand. */
function withoutRefusedOffHand(
	plan: SwapSetPlan | null,
	check: WeaponPairCheck | undefined,
): SwapSetPlan | null {
	if (!plan || !check || check.pair) return plan;
	const { slots, guideTexts } = plan.request;
	const main = guideTexts[0] ?? false;
	return {
		...plan,
		request: check.mainAlone
			? { ...plan.request, slots: slots.slice(0, 1), guideTexts: [main] }
			: { ...plan.request, guideTexts: [main, false] },
	};
}

/**
 * R-08-charm-place: a charm with no slot left, tried in the user's slots. With a number from any of them it is the
 * swap in its best slot; else it stays listed as before, and `ctx.unitRequest` is a try that failed.
 */
function measureLeftOverCharm(
	unit: ItemUnit,
	ctx: ClassifyCtx,
): { unit: ItemUnit; measurement: Measurement } {
	for (const request of charmTries(unit)) addLoopRequest(ctx, request);
	const placed = placeCharm(
		unit,
		ctx.loopResultsById,
		(slot) => ctx.userSlots.find((s) => s.slot === slot)?.item ?? null,
		ctx.tickedByCharm,
	);
	if (!placed) {
		const { tryIn: _, ...listed } = unit;
		return { unit: listed, measurement: measureItem(listed, ctx) };
	}
	ctx.unitRequest = placed.result.id;
	return {
		unit: placed.unit,
		measurement: { measuredBy: "loop", ...loopFigures(placed.result) },
	};
}

function measureItem(unit: ItemUnit, ctx: ClassifyCtx): Measurement {
	if (unit.unplaced) return other(UNPLACED_NOTES[unit.unplaced]);
	const paired = measureWeaponPair(unit, ctx);
	if (paired) return paired;
	const plan = ctx.mainSkillInSet3 ? ctx.thirdSet : ctx.swapSet;
	if (plan?.guideSlots.includes(unit.slot)) {
		const res = measureSwapSet(plan, ctx);
		if (ctx.mainSkillInSet3 && res.measuredBy === "loop") {
			const adjusted = anointAdjustedGuide(unit);
			if (adjusted) return { ...res, note: adjusted.note };
		}
		return res;
	}
	if (
		ctx.mainSkillInSet3 &&
		isTwoSetMapping(ctx.weaponSetMapping) &&
		unit.slot.endsWith(" Set 3")
	) {
		return measureThirdSetItem(unit, ctx);
	}
	if (isUnmeasuredWeaponSlot(unit.slot, ctx)) return unmeasured("swap-slot");
	if (ctx.hasKalandra && isRingSlot(unit.slot)) {
		return measureKalandraRing(ctx);
	}
	if (ctx.hasCrossSlotAmbiguousRing && isRingSlot(unit.slot)) {
		ctx.claimed.add(`slot:${unit.slot}`);
		return unmeasured("ambiguous-replacement");
	}
	const adjusted = ringSplitBlocked(unit.slot, unit.guide, ctx)
		? null
		: anointAdjustedGuide(unit);
	if (adjusted) return measureAnointAdjustedItem(unit, adjusted, ctx);
	if (unit.sameName) return measureSameNameItem(unit, ctx);
	return (
		measureSingle(`slot:${unit.slot}`, ctx) ??
		other(unit.guide === null ? "removal" : "not evaluated")
	);
}

function measureJewel(unit: JewelUnit, ctx: ClassifyCtx): Measurement {
	if (unit.unplaced) return other(UNPLACED_NOTES[unit.unplaced]);
	const measureHere = mayKeepPassives(unit, ctx)
		? measurePassiveKeepingJewel
		: undefined;
	if (unit.sameName)
		return unit.guide !== null && unit.guideNodeId !== undefined
			? (measureHere ?? measureMovedSameNameJewel)(unit, unit.guide, ctx)
			: unmeasured("same-name-item");
	const jewelSet = ctx.jewelSetByNodeId.get(unit.nodeId);
	if (jewelSet) {
		const memberKeys = jewelSet.memberNodeIds.map(
			(nodeId) => `jewel:${nodeId}`,
		);
		const claimRes = ctx.claim(memberKeys);
		if (claimRes.measuredBy === "none") return claimRes;
		addLoopRequest(ctx, jewelSet.request);
		const res = ctx.loopResultsById.get(jewelSet.id);
		if (res) {
			const parentUnallocated =
				ctx.userAllocatedNodes !== null &&
				!ctx.userAllocatedNodes.has(jewelSet.parentNodeId);
			return {
				measuredBy: "loop",
				...loopFigures(res),
				setKey: jewelSet.id,
				...keptPassivesNote(res),
				...(parentUnallocated && res.dpsPct === 0 && res.ehpPct === 0
					? { outsideMetric: true as const }
					: {}),
			};
		}
		return other("not evaluated");
	}
	if (measureHere && unit.guide !== null)
		return measureHere(unit, unit.guide, ctx);
	return (
		measureSingle(`jewel:${unit.nodeId}`, ctx) ??
		other(unit.guide === null ? "removal" : "not evaluated")
	);
}

function measureSkillGroupRemoval(
	unit: SkillGroupUnit,
	ctx: ClassifyCtx,
): Measurement {
	if (ctx.indexedUser.length === 0) return other("removal");
	const idx = findUserGroupIndex(ctx.indexedUser, unit);
	const userGroup = idx !== null ? ctx.indexedUser[idx - 1]?.group : unit.user;
	if (idx === null || !userGroup || !isGroupOn(userGroup))
		return other("removal");
	if (ctx.userMainGroup !== undefined && idx === ctx.userMainGroup) {
		return unmeasured("main-group");
	}
	const id = `group-disable:${idx}`;
	addLoopRequest(ctx, { id, kind: "group-disable", group: idx });
	const res = ctx.loopResultsById.get(id);
	if (!res) return other("removal");
	return {
		measuredBy: "loop",
		dpsPct: res.dpsPct,
		ehpPct: res.ehpPct,
		...(isOutsideMetric(idx, res, ctx.userMainGroup)
			? { outsideMetric: true as const }
			: {}),
	};
}

/** True when the user's own group does nothing. PoB computes the main group even when the group is off. */
const isSkillOff = (pair: PairedGroup, ctx: ClassifyCtx): boolean => {
	const { group, index } = pair.userEntry;
	return !isGroupOn(
		index + 1 === ctx.userMainGroup ? { ...group, enabled: true } : group,
	);
};
const SKILL_OFF_NOTE =
	"your skill is disabled, so this changes nothing until you switch it on";
const MAIN_SKILL_OFF_NOTE =
	"your main skill is disabled in your PoB, so there is no damage to compare: switch it on";
const overSpiritFlag = (over: number): string =>
	`switching it on puts you ${Math.ceil(over)} Spirit over your limit`;

/** The user's own active gems to switch on so that as many copies of each are on as in the guide. */
function activeGemsToEnable(pair: PairedGroup): UserGemRef[] {
	const missing = new Map<string, number>();
	const count = (entry: IndexedGroup, step: number) => {
		for (const g of entry.group.gems) {
			if (g.support || !g.enabled) continue;
			missing.set(gemKeyOf(g), (missing.get(gemKeyOf(g)) ?? 0) + step);
		}
	};
	count(pair.guideEntry, 1);
	count(pair.userEntry, -1);
	return pair.userEntry.group.gems.flatMap((g, i) => {
		const left = missing.get(gemKeyOf(g)) ?? 0;
		if (g.support || g.enabled || left <= 0) return [];
		missing.set(gemKeyOf(g), left - 1);
		return [{ index: i + 1, userSkillId: g.skillId, userNameSpec: g.name }];
	});
}

/** The request that gives the user's own group the guide's state: on (its active gems too) or off. */
function groupToggleRequest(pair: PairedGroup): LoopRequest {
	const { group: userGroup, index } = pair.userEntry;
	const group = index + 1;
	if (isGroupOn(userGroup))
		return { id: `group-disable:${group}`, kind: "group-disable", group };
	const enables = activeGemsToEnable(pair);
	return {
		id: `group-enable:${group}`,
		kind: "gem",
		ops: [
			...(userGroup.enabled ? [] : [{ kind: "groupEnable" as const, group }]),
			...(enables.length > 0
				? [
						{
							kind: "gemSupportSetSwap" as const,
							group,
							removes: [],
							adds: [],
							enables,
						},
					]
				: []),
		],
		spirit: true,
	};
}

/** R-08-group-toggle: the user's own group switched on (or off) as the guide has it. */
function measureSkillGroupToggle(
	unit: SkillGroupUnit,
	ctx: ClassifyCtx,
): Measurement {
	const pair = ctx.gemCtx?.pairedByGroup.get(
		groupPairKey(unit.key, unit.occurrence),
	);
	if (!pair) return other("not evaluated");
	const idx = pair.userEntry.index + 1;
	if (idx === ctx.userMainGroup)
		return isSkillOff(pair, ctx)
			? other(MAIN_SKILL_OFF_NOTE)
			: unmeasured("main-group");
	const request = groupToggleRequest(pair);
	addLoopRequest(ctx, request);
	const res = ctx.loopResultsById.get(request.id);
	if (!res) return other("not evaluated");
	const rowKeys = claimCompareGroupRow(pair, ctx);
	return {
		measuredBy: "loop",
		dpsPct: res.dpsPct,
		ehpPct: res.ehpPct,
		...(rowKeys.length > 0 ? { rowKeys } : {}),
		...(isOutsideMetric(idx, res, ctx.userMainGroup)
			? { outsideMetric: true as const }
			: {}),
		...(res.spiritOver !== undefined
			? { flags: [overSpiritFlag(res.spiritOver)] }
			: {}),
	};
}

function measureSkillGroup(
	unit: SkillGroupUnit,
	ctx: ClassifyCtx,
): Measurement {
	if (unit.op === "remove") return measureSkillGroupRemoval(unit, ctx);
	if (unit.op === "toggle") return measureSkillGroupToggle(unit, ctx);
	const idx = findGuideGroupIndex(ctx.indexedGuide, unit);
	if (idx === null) return other("not evaluated");
	if (unit.locked) {
		// Its row belongs to this unit, not to "unmapped".
		ctx.claimed.add(`group:${idx}`);
		return other(lockedNote(unit.locked));
	}
	return measureSingle(`group:${idx}`, ctx) ?? other("not evaluated");
}

function measureConfig(key: string, ctx: ClassifyCtx): Measurement {
	const prefix = `config:${key}`;
	for (const ak of ctx.ambiguousKeys) {
		if (ak === prefix || ak.startsWith(`${prefix}#`)) {
			return other("ambiguous");
		}
	}
	const matching = ctx.rows
		.filter((r) => r.key === prefix || r.key.startsWith(`${prefix}#`))
		.map((r) => r.key);
	return matching.length > 0 ? ctx.claim(matching) : other("not evaluated");
}

const groupPairKey = (key: string | null, occ: number): string =>
	`${key ?? ""}\0${occ}`;

const gemKeyOf = (gem: GemFact): string => gem.skillId ?? gem.name;

function findGemIndex(
	group: SkillGroupFact,
	targetKey: string,
	occurrence: number,
	granted: boolean,
): { index: number; isGrantedGem: boolean } | null {
	const start = granted ? 1 : 0;
	let seen = 0;
	for (let i = start; i < group.gems.length; i++) {
		const g = group.gems[i];
		if (g && gemKeyOf(g) === targetKey) {
			seen += 1;
			if (seen === occurrence) {
				return { index: i + 1, isGrantedGem: false };
			}
		}
	}
	if (
		granted &&
		occurrence === 1 &&
		group.gems[0] &&
		gemKeyOf(group.gems[0]) === targetKey
	) {
		return { index: 1, isGrantedGem: true };
	}
	return null;
}

function isOutsideMetric(
	userGroupIdx: number,
	res: LoopResult,
	userMainGroup: number | undefined,
): boolean {
	return (
		userMainGroup !== undefined &&
		userGroupIdx !== userMainGroup &&
		res.dpsPct === 0 &&
		res.ehpPct === 0
	);
}

function locateSupportGem(
	unit: SupportUnit,
	pair: PairedGroup,
): { index: number; isGrantedGem: boolean } | null {
	const entry = unit.op === "add" ? pair.guideEntry : pair.userEntry;
	return findGemIndex(entry.group, unit.gemKey, unit.occurrence, entry.granted);
}

function isSupportGem(unit: SupportUnit, pair: PairedGroup): boolean {
	const fact = unit.op === "add" ? unit.guide : unit.user;
	if (fact !== null) return fact.support === true;
	const loc = locateSupportGem(unit, pair);
	if (!loc) return false;
	const entry = unit.op === "add" ? pair.guideEntry : pair.userEntry;
	return entry.group.gems[loc.index - 1]?.support === true;
}

function collectGroupSupports(
	units: readonly DiffUnit[],
	pairedByGroup: ReadonlyMap<string, PairedGroup>,
): Map<string, { adds: SupportUnit[]; removes: SupportUnit[] }> {
	const byGroup = new Map<
		string,
		{ adds: SupportUnit[]; removes: SupportUnit[] }
	>();
	for (const u of units) {
		if (u.kind !== "support") continue;
		const role = supportRole(u);
		if (role === "neither") continue;
		const gKey = groupPairKey(u.groupKey, u.groupOccurrence);
		const pair = pairedByGroup.get(gKey);
		if (
			!pair ||
			locateSupportGem(u, pair)?.isGrantedGem ||
			!isSupportGem(u, pair)
		) {
			continue;
		}
		let bucket = byGroup.get(gKey);
		if (!bucket) {
			bucket = { adds: [], removes: [] };
			byGroup.set(gKey, bucket);
		}
		if (role === "add") bucket.adds.push(u);
		else bucket.removes.push(u);
	}
	return byGroup;
}

function buildGemContext(
	input: ClassifyInput,
	indexedGuide: IndexedGroup[],
): GemContext | null {
	if (input.userGroups === undefined) return null;
	const indexedUser = indexGroups(input.userGroups);
	const { guideForUser } = pairGroups(
		indexedGuide,
		indexedUser,
		input.userFlags,
	);
	const pairedByGroup = new Map<string, PairedGroup>();
	for (const userEntry of indexedUser) {
		const guideEntry = guideForUser.get(userEntry.index);
		if (!guideEntry) continue;
		pairedByGroup.set(groupPairKey(userEntry.key, userEntry.occurrence), {
			userEntry,
			guideEntry,
		});
	}

	const swapByGroup = new Map<
		string,
		{ add: SupportUnit; remove: SupportUnit }
	>();
	const setSwapByGroup = new Map<
		string,
		{ adds: SupportUnit[]; removes: SupportUnit[] }
	>();
	for (const [gKey, { adds, removes }] of collectGroupSupports(
		input.units,
		pairedByGroup,
	)) {
		if (adds.length === 1 && removes.length === 1) {
			const [add] = adds;
			const [remove] = removes;
			if (add && remove) swapByGroup.set(gKey, { add, remove });
		} else if (adds.length >= 1 && removes.length >= 1) {
			setSwapByGroup.set(gKey, { adds, removes });
		}
	}

	return { pairedByGroup, swapByGroup, setSwapByGroup };
}

function gemLoopMeasurement(
	userGroupIdx: number,
	res: LoopResult | undefined,
	userMainGroup: number | undefined,
	extra?: { setKey?: string; note?: string; rowKeys?: string[] },
): Measurement {
	if (!res) return unmeasured("group-merged");
	return {
		measuredBy: "loop",
		dpsPct: res.dpsPct,
		ehpPct: res.ehpPct,
		...extra,
		...(isOutsideMetric(userGroupIdx, res, userMainGroup)
			? { outsideMetric: true as const }
			: {}),
	};
}

function claimCompareGroupRow(pair: PairedGroup, ctx: ClassifyCtx): string[] {
	if (pair.guideEntry.key === null) return [];
	const key = `group:${pair.guideEntry.index + 1}`;
	if (!ctx.rowByKey.has(key) || ctx.ambiguousKeys.has(key)) return [];
	ctx.claimed.add(key);
	return [key];
}

function claimCompareSupportRow(
	pair: PairedGroup,
	guideUnit: SupportUnit,
	ctx: ClassifyCtx,
): string[] {
	// R-08-toggle: PoB makes no row for a gem its main group has, disabled or not. A row with this name adds the
	// gem to another group than the unit's, so it is not this unit's.
	if (guideUnit.op === "toggle") return [];
	// R-17s: PoB adds the gem to the user's main group, whichever group it comes from.
	if (
		ctx.userMainGroup !== undefined &&
		pair.userEntry.index + 1 !== ctx.userMainGroup
	)
		return [];
	const base = `support:${pair.guideEntry.index + 1}:${guideUnit.name}`;
	const key =
		guideUnit.occurrence > 1 ? `${base}#${guideUnit.occurrence}` : base;
	const rowKey = ctx.rowByKey.has(key)
		? key
		: ctx.rowByKey.has(base)
			? base
			: null;
	if (!rowKey) return [];
	ctx.claimed.add(rowKey);
	return [rowKey];
}

/** The op that replaces one of the user's supports, or switches on the user's own disabled gem in its place. */
function supportSwapOp(
	swap: { add: SupportUnit; remove: SupportUnit },
	pair: PairedGroup,
): LoopGemOp | null {
	if (swap.add.op === "toggle") {
		return supportSetSwapOp({ adds: [swap.add], removes: [swap.remove] }, pair);
	}
	const guideGem = locateSupportGem(swap.add, pair);
	const userGem = locateSupportGem(swap.remove, pair);
	if (!guideGem || !userGem) return null;
	const guideFact =
		pair.guideEntry.group.gems[guideGem.index - 1] ?? swap.add.guide;
	const userFact =
		pair.userEntry.group.gems[userGem.index - 1] ?? swap.remove.user;
	return {
		kind: "gemReplace",
		group: pair.userEntry.index + 1,
		index: userGem.index,
		userSkillId: userFact?.skillId ?? null,
		userNameSpec: userFact?.name ?? swap.remove.name,
		guideGroup: pair.guideEntry.index + 1,
		guideGem: guideGem.index,
		guideSkillId: guideFact?.skillId ?? null,
		guideNameSpec: guideFact?.name ?? swap.add.name,
	};
}

function measureSupportSwap(
	swap: { add: SupportUnit; remove: SupportUnit },
	pair: PairedGroup,
	ctx: ClassifyCtx,
): Measurement {
	const op = supportSwapOp(swap, pair);
	if (!op) return unmeasured("group-merged");
	const userGroupIdx = pair.userEntry.index + 1;
	const rowKeys = claimCompareSupportRow(pair, swap.add, ctx);
	const id = `gem-swap:${userGroupIdx}:${swap.remove.gemKey}#${swap.remove.occurrence}->${swap.add.gemKey}#${swap.add.occurrence}`;
	addLoopRequest(ctx, { id, kind: "gem", ops: [op] });
	const res = ctx.loopResultsById.get(id);
	if (res) {
		rowKeys.push(...claimCompareGroupRow(pair, ctx));
	}
	return gemLoopMeasurement(userGroupIdx, res, ctx.userMainGroup, {
		setKey: id,
		note: `swap ${swap.remove.name} for ${swap.add.name}`,
		...(rowKeys.length > 0 ? { rowKeys } : {}),
	});
}

function measureSupportAdd(
	unit: SupportUnit,
	pair: PairedGroup,
	ctx: ClassifyCtx,
): Measurement {
	const guideGem = locateSupportGem(unit, pair);
	if (!guideGem) return unmeasured("group-merged");
	const userGroupIdx = pair.userEntry.index + 1;
	const guideGroupIdx = pair.guideEntry.index + 1;
	const guideFact =
		pair.guideEntry.group.gems[guideGem.index - 1] ?? unit.guide;
	const rowKeys = claimCompareSupportRow(pair, unit, ctx);
	const id = `gem-add:${userGroupIdx}:${unit.gemKey}#${unit.occurrence}`;
	addLoopRequest(ctx, {
		id,
		kind: "gem",
		ops: [
			{
				kind: "gemAdd",
				group: userGroupIdx,
				guideGroup: guideGroupIdx,
				guideGem: guideGem.index,
				guideSkillId: guideFact?.skillId ?? null,
				guideNameSpec: guideFact?.name ?? unit.name,
			},
		],
	});
	const res = ctx.loopResultsById.get(id);
	if (res) {
		rowKeys.push(...claimCompareGroupRow(pair, ctx));
	}
	return gemLoopMeasurement(
		userGroupIdx,
		res,
		ctx.userMainGroup,
		rowKeys.length > 0 ? { rowKeys } : undefined,
	);
}

/** R-08-toggle: a support the user has and the guide has enabled: the user's own gem, switched on. */
function measureSupportEnable(
	unit: SupportUnit,
	pair: PairedGroup,
	ctx: ClassifyCtx,
): Measurement {
	const op = supportSetSwapOp({ adds: [unit], removes: [] }, pair);
	if (!op) return unmeasured("group-merged");
	const userGroupIdx = pair.userEntry.index + 1;
	const id = `gem-enable:${userGroupIdx}:${unit.gemKey}#${unit.occurrence}`;
	addLoopRequest(ctx, { id, kind: "gem", ops: [op] });
	const res = ctx.loopResultsById.get(id);
	const rowKeys = res ? claimCompareGroupRow(pair, ctx) : [];
	const measured = gemLoopMeasurement(
		userGroupIdx,
		res,
		ctx.userMainGroup,
		rowKeys.length > 0 ? { rowKeys } : undefined,
	);
	// No Compare row says so for this gem: PoB finds its name in the group and skips it.
	return measured.measuredBy === "loop" &&
		isGroupAtSupportLimit(pair.userEntry.group)
		? { ...measured, flags: ["illegal"] }
		: measured;
}

type UserGemRef = {
	index: number;
	userSkillId: string | null;
	userNameSpec: string;
};

function resolveUserSupports(
	units: readonly SupportUnit[],
	pair: PairedGroup,
): UserGemRef[] | null {
	const out: UserGemRef[] = [];
	for (const unit of units) {
		const loc = locateSupportGem(unit, pair);
		if (!loc) return null;
		const fact = pair.userEntry.group.gems[loc.index - 1] ?? unit.user;
		out.push({
			index: loc.index,
			userSkillId: fact?.skillId ?? null,
			userNameSpec: fact?.name ?? unit.name,
		});
	}
	return out;
}

/** Takes the removes out, switches on the user's own disabled gems and copies in the guide's others. */
function supportSetSwapOp(
	swap: { adds: SupportUnit[]; removes: SupportUnit[] },
	pair: PairedGroup,
): LoopGemOp | null {
	const removes = resolveUserSupports(swap.removes, pair);
	const enables = resolveUserSupports(
		swap.adds.filter((u) => u.op === "toggle"),
		pair,
	);
	if (!removes || !enables) return null;
	const adds: Extract<LoopGemOp, { kind: "gemSupportSetSwap" }>["adds"] = [];
	for (const add of swap.adds) {
		if (add.op === "toggle") continue;
		const loc = locateSupportGem(add, pair);
		if (!loc) return null;
		const fact = pair.guideEntry.group.gems[loc.index - 1] ?? add.guide;
		adds.push({
			guideGroup: pair.guideEntry.index + 1,
			guideGem: loc.index,
			guideSkillId: fact?.skillId ?? null,
			guideNameSpec: fact?.name ?? add.name,
		});
	}
	return {
		kind: "gemSupportSetSwap",
		group: pair.userEntry.index + 1,
		removes,
		adds,
		...(enables.length > 0 ? { enables } : {}),
	};
}

function measureSupportSetSwap(
	swap: { adds: SupportUnit[]; removes: SupportUnit[] },
	pair: PairedGroup,
	ctx: ClassifyCtx,
): Measurement {
	const userGroupIdx = pair.userEntry.index + 1;
	const op = supportSetSwapOp(swap, pair);
	if (!op) return unmeasured("group-merged");
	const rowKeys = swap.adds.flatMap((add) =>
		claimCompareSupportRow(pair, add, ctx),
	);
	const remPart = swap.removes
		.map((u) => `${u.gemKey}#${u.occurrence}`)
		.join("+");
	const addPart = swap.adds.map((g) => `${g.gemKey}#${g.occurrence}`).join("+");
	const id = `gem-set-swap:${userGroupIdx}:${remPart}->${addPart}`;
	addLoopRequest(ctx, { id, kind: "gem", ops: [op] });
	const res = ctx.loopResultsById.get(id);
	if (res) {
		rowKeys.push(...claimCompareGroupRow(pair, ctx));
	}
	return gemLoopMeasurement(userGroupIdx, res, ctx.userMainGroup, {
		setKey: id,
		...(rowKeys.length > 0 ? { rowKeys } : {}),
	});
}

/** Why a gem of a paired group is never measured, or null when it can be. */
function unmeasuredGem(
	unit: SupportUnit,
	pair: PairedGroup,
): Measurement | null {
	const granted = locateSupportGem(unit, pair)?.isGrantedGem === true;
	if (granted || !isSupportGem(unit, pair)) {
		if (unit.op === "toggle") return unmeasured("group-merged");
		return granted
			? unmeasured("granted")
			: other("active gem in paired group");
	}
	if (supportRole(unit) !== "neither") return null;
	return other(
		unit.op === "add"
			? "the guide has it disabled, so it counts for neither build"
			: "yours is disabled, so it counts for neither build",
	);
}

function measureSupport(unit: SupportUnit, ctx: ClassifyCtx): Measurement {
	if (!ctx.gemCtx) return unmeasured("group-merged");
	const gKey = groupPairKey(unit.groupKey, unit.groupOccurrence);
	const pair = ctx.gemCtx.pairedByGroup.get(gKey);
	if (!pair) return unmeasured("group-merged");
	const never = unmeasuredGem(unit, pair);
	if (never) return never;
	if (isSkillOff(pair, ctx)) return other(SKILL_OFF_NOTE);
	const setSwap = ctx.gemCtx.setSwapByGroup.get(gKey);
	if (setSwap) return measureSupportSetSwap(setSwap, pair, ctx);
	const swap = ctx.gemCtx.swapByGroup.get(gKey);
	if (swap) return measureSupportSwap(swap, pair, ctx);
	const toggled = unit.op === "toggle";
	if (supportRole(unit) === "remove") {
		return other(toggled ? "removal, the guide has it disabled" : "removal");
	}
	return toggled
		? measureSupportEnable(unit, pair, ctx)
		: measureSupportAdd(unit, pair, ctx);
}

function measureGemLevel(unit: GemLevelUnit, ctx: ClassifyCtx): Measurement {
	if (!ctx.gemCtx) return unmeasured("group-merged");
	const pair = ctx.gemCtx.pairedByGroup.get(
		groupPairKey(unit.groupKey, unit.groupOccurrence),
	);
	if (!pair) return unmeasured("group-merged");

	const userGem = findGemIndex(
		pair.userEntry.group,
		unit.gemKey,
		unit.occurrence,
		pair.userEntry.granted,
	);
	if (!userGem) return unmeasured("group-merged");
	if (userGem.isGrantedGem) return unmeasured("granted");
	if (isSkillOff(pair, ctx)) return other(SKILL_OFF_NOTE);

	const userGroupIdx = pair.userEntry.index + 1;
	const userFact = pair.userEntry.group.gems[userGem.index - 1];
	const id = `gem-level:${userGroupIdx}:${unit.gemKey}#${unit.occurrence}`;
	addLoopRequest(ctx, {
		id,
		kind: "gem",
		ops: [
			{
				kind: "gemLevel",
				group: userGroupIdx,
				index: userGem.index,
				userSkillId: userFact?.skillId ?? null,
				userNameSpec: userFact?.name ?? unit.name,
				level: unit.guide.level,
				quality: unit.guide.quality,
				corruptLevel: unit.guide.corruptLevel,
			},
		],
	});
	return gemLoopMeasurement(
		userGroupIdx,
		ctx.loopResultsById.get(id),
		ctx.userMainGroup,
	);
}

/** R-08-choice: the guide's option made on the user's build; quest rewards are listed only (R-09q). */
function measurePassiveChoice(
	unit: PassiveChoiceUnit,
	ctx: ClassifyCtx,
): Measurement {
	if (unit.questReward) return other("quest reward, picked once");
	// R-08-usable item 8: the skill of the guide's option is part of this change.
	for (const r of ctx.rows)
		if (r.locked && r.grantedBy?.passive === unit.nodeId)
			ctx.claimed.add(r.key);
	const id = `choice:${unit.nodeId}`;
	addLoopRequest(ctx, {
		id,
		kind: "choice",
		nodeId: unit.nodeId,
		effectId: unit.guide.effectId,
	});
	const res = ctx.loopResultsById.get(id);
	if (!res) return other("not evaluated");
	if (res.mainSkillLost) {
		return other(
			"this choice changes your main skill, so there is no fair number for it",
		);
	}
	return { measuredBy: "loop", ...loopFigures(res) };
}

function measureUnit(unit: DiffUnit, ctx: ClassifyCtx): Measurement {
	switch (unit.kind) {
		case "tree":
			return measureTree(unit, ctx);
		case "ascendancy":
			return measureAscendancy(unit, ctx);
		case "attribute":
			return (
				measureSingle(`node:${unit.nodeId}`, ctx) ?? other("not evaluated")
			);
		case "passive-choice":
			return measurePassiveChoice(unit, ctx);
		case "item":
			return measureItem(unit, ctx);
		case "jewel":
			return measureJewel(unit, ctx);
		case "anoint":
			return measureAnoint(unit, ctx);
		case "skill-group":
			return measureSkillGroup(unit, ctx);
		case "support":
			return measureSupport(unit, ctx);
		case "gem-level":
			return measureGemLevel(unit, ctx);
		case "config":
			return measureConfig(unit.key, ctx);
		default:
			return other("not evaluated");
	}
}

function isRowClaimed(row: RowLike, claimed: ReadonlySet<string>): boolean {
	if (claimed.has(row.key)) return true;
	return row.ambiguousKeys?.some((k) => claimed.has(k)) ?? false;
}

function indexRows(rows: readonly RowLike[]): {
	rowByKey: Map<string, RowLike>;
	ambiguousKeys: Set<string>;
} {
	const rowByKey = new Map<string, RowLike>();
	const ambiguousKeys = new Set<string>();
	for (const r of rows) {
		rowByKey.set(r.key, r);
		if (r.ambiguous) ambiguousKeys.add(r.key);
		for (const k of r.ambiguousKeys ?? []) ambiguousKeys.add(k);
	}
	return { rowByKey, ambiguousKeys };
}

function collectRingSlots(
	slots: readonly SlotEntry[] | undefined,
): Map<string, ItemFact | null> {
	const map = new Map<string, ItemFact | null>();
	for (const s of slots ?? []) {
		if (isRingSlot(s.slot)) map.set(s.slot, s.item);
	}
	return map;
}

function hasCrossSlotRingAmbiguity(
	guideRingBySlot: ReadonlyMap<string, ItemFact | null>,
	userRingBySlot: ReadonlyMap<string, ItemFact | null>,
): boolean {
	for (const [slot, otherSlot] of [
		["Ring 1", "Ring 2"],
		["Ring 2", "Ring 1"],
	] as const) {
		const guide = guideRingBySlot.get(slot) ?? null;
		if (!guide) continue;
		const userSame = userRingBySlot.get(slot) ?? null;
		const userOther = userRingBySlot.get(otherSlot) ?? null;
		if (userSame?.name !== guide.name && userOther?.name === guide.name) {
			return true;
		}
	}
	return false;
}

function buildRingContext(input: ClassifyInput): {
	guideRingBySlot: Map<string, ItemFact | null>;
	userRingBySlot: Map<string, ItemFact | null>;
	hasKalandra: boolean;
	hasCrossSlotAmbiguousRing: boolean;
} {
	const guideRingBySlot = collectRingSlots(input.guideSlots);
	const userRingBySlot = collectRingSlots(input.userSlots);
	for (const u of input.units) {
		if (u.kind !== "item" || !isRingSlot(u.slot)) continue;
		if (!guideRingBySlot.has(u.slot)) guideRingBySlot.set(u.slot, u.guide);
		if (!userRingBySlot.has(u.slot)) userRingBySlot.set(u.slot, u.user);
	}
	const hasKalandra = [
		guideRingBySlot.get("Ring 1"),
		guideRingBySlot.get("Ring 2"),
		userRingBySlot.get("Ring 1"),
		userRingBySlot.get("Ring 2"),
	].some((item) => item?.name === KALANDRA_NAME);
	const hasCrossSlotAmbiguousRing = hasCrossSlotRingAmbiguity(
		guideRingBySlot,
		userRingBySlot,
	);
	return {
		guideRingBySlot,
		userRingBySlot,
		hasKalandra,
		hasCrossSlotAmbiguousRing,
	};
}

function makeJewelSetPlan(
	gj: JewelFact,
	grantedSockets: readonly number[],
	guideByNode: ReadonlyMap<number, JewelFact>,
	userByNode: ReadonlyMap<number, JewelFact>,
): JewelSetPlan {
	const id = `jewelset:${gj.nodeId}`;
	const userGranted = userByNode.get(gj.nodeId)?.grantedSockets ?? [];
	const memberNodeIds = [
		...new Set([gj.nodeId, ...grantedSockets, ...userGranted]),
	];
	const entries = [
		{ nodeId: gj.nodeId, text: rawItemText(gj.item) },
		...grantedSockets.map((childId) => ({
			nodeId: childId,
			text: rawTextOf(guideByNode.get(childId)?.item),
		})),
	];
	return {
		id,
		parentNodeId: gj.nodeId,
		memberNodeIds,
		request: { id, kind: "jewelset", entries },
	};
}

function buildSwapSetPlan(input: ClassifyInput): SwapSetPlan | null {
	if (input.mainSkillInSet3) return null;
	const guideSet = input.guideActiveWeaponSet;
	const userSet = input.userActiveWeaponSet;
	// Every input the slotset needs must be known; otherwise the units stay swap-slot.
	if (
		input.weaponSetMapping !== "swapped" ||
		guideSet === undefined ||
		userSet === undefined ||
		input.guideSlots === undefined
	) {
		return null;
	}
	const guideSlots = weaponSetSlots(guideSet);
	const entries = guideSlots.map((slot) =>
		input.guideSlots?.find((s) => s.slot === slot),
	);
	if (entries.some((e) => e === undefined)) return null;
	const setKey = `slotset:${guideSlots.join("+")}`;
	const counterpart = guideSet === 1 ? 2 : 1;
	return {
		setKey,
		guideSlots,
		inactive: userSet !== counterpart,
		request: {
			id: setKey,
			kind: "slotset",
			slots: guideSlots.map((slot) => WEAPON_SWAP[slot] ?? slot),
			guideTexts: entries.map((e) => rawTextOf(e?.item) ?? false),
			explicitEmpty: true,
			mainSkill: true,
		},
	};
}

/** R-33e rule 2: when both main skills are in set 3 and set 3 stays on set 3, measure set-3 weapons as a slotset. */
function buildThirdSetPlan(input: ClassifyInput): SwapSetPlan | null {
	if (
		!input.mainSkillInSet3 ||
		!isTwoSetMapping(input.weaponSetMapping) ||
		input.guideSlots === undefined
	) {
		return null;
	}
	const guideSlots = weaponSetSlots(3);
	const entries = guideSlots.map((slot) =>
		input.guideSlots?.find((s) => s.slot === slot),
	);
	if (entries.some((e) => e === undefined)) return null;
	const userBySlot = new Map<string, ItemFact | null>(
		(input.userSlots ?? []).map((s) => [s.slot, s.item]),
	);
	for (const u of input.units) {
		if (u.kind !== "item") continue;
		const userSlot = u.userSlot ?? u.slot;
		if (!userBySlot.has(userSlot)) userBySlot.set(userSlot, u.user);
	}
	const slots = guideSlots.map((slot) =>
		userSlotFor(slot, input.weaponSetMapping),
	);
	const guideTexts: (string | false)[] = [];
	for (let i = 0; i < guideSlots.length; i++) {
		const guideItem = entries[i]?.item ?? null;
		if (guideItem === null) {
			guideTexts.push(false);
			continue;
		}
		const userItem = userBySlot.get(slots[i] as string) ?? null;
		const adjusted = anointAdjustedGuideText(guideItem, userItem);
		if (adjusted) {
			if (adjusted.text === null) return null;
			guideTexts.push(adjusted.text);
		} else {
			guideTexts.push(rawItemText(guideItem));
		}
	}
	const setKey = `slotset:${guideSlots.join("+")}`;
	return {
		setKey,
		guideSlots,
		inactive: false,
		request: {
			id: setKey,
			kind: "slotset",
			slots,
			guideTexts,
			explicitEmpty: true,
			mainSkill: true,
		},
	};
}

/** R-08-weapon-pair item 4: both of the guide's hands at once, where the two sides' weapon set is the same. */
function buildPairSetPlan(input: ClassifyInput): SwapSetPlan | null {
	const check = input.weaponPairs;
	if (!check || check.wholeSet || input.guideSlots === undefined) return null;
	if (!check.guideSlots.some((slot) => needsWeaponPair(slot, check)))
		return null;
	const setKey = `slotset:${check.guideSlots.join("+")}`;
	return {
		setKey,
		guideSlots: check.guideSlots,
		inactive:
			input.userActiveWeaponSet !== undefined &&
			input.userActiveWeaponSet !== 1,
		request: {
			id: setKey,
			kind: "slotset",
			slots: [...check.guideSlots],
			guideTexts: check.guideSlots.map(
				(slot) =>
					rawTextOf(input.guideSlots?.find((s) => s.slot === slot)?.item) ??
					false,
			),
			explicitEmpty: true,
			mainSkill: true,
		},
	};
}

function buildJewelSetContext(input: ClassifyInput): Map<number, JewelSetPlan> {
	const byNodeId = new Map<number, JewelSetPlan>();
	if (!input.guideJewels || input.guideJewels.length === 0) return byNodeId;
	const guideByNode = new Map<number, JewelFact>(
		input.guideJewels.map((j) => [j.nodeId, j]),
	);
	const userByNode = new Map<number, JewelFact>(
		(input.userJewels ?? []).map((j) => [j.nodeId, j]),
	);
	const jewelUnitByNode = new Map<number, JewelUnit>();
	for (const u of input.units) {
		if (u.kind === "jewel") jewelUnitByNode.set(u.nodeId, u);
	}
	for (const gj of input.guideJewels) {
		if (!gj.grantedSockets || gj.grantedSockets.length === 0) continue;
		if (input.placedJewels?.has(gj.nodeId)) continue;
		const parentUnit = jewelUnitByNode.get(gj.nodeId);
		if (!parentUnit || parentUnit.guide === null || parentUnit.sameName) {
			continue;
		}
		const plan = makeJewelSetPlan(
			gj,
			gj.grantedSockets,
			guideByNode,
			userByNode,
		);
		for (const nodeId of plan.memberNodeIds) {
			byNodeId.set(nodeId, plan);
		}
	}
	return byNodeId;
}

/**
 * R-08-recover item 4: the Compare `group:` rows of the groups a failed support change is in. Such a row adds the
 * guide's whole group next to the player's; a measured support change replaces it (R-17j), so a failed one must not
 * bring it back.
 */
function groupRowsOfFailedSupports(
	units: readonly ClassifiedUnit[],
	ctx: ClassifyCtx,
): string[] {
	return units.flatMap((u) => {
		if (u.kind !== "support" || u.measuredBy !== "none") return [];
		if (u.reason !== "other" || u.note !== FAILED_NOTE) return [];
		const pair = ctx.gemCtx?.pairedByGroup.get(
			groupPairKey(u.groupKey, u.groupOccurrence),
		);
		return pair ? claimCompareGroupRow(pair, ctx) : [];
	});
}

/**
 * Classifies every R-07 unit as measured by Compare rows (`measuredBy: "compare"` + `rowKeys`),
 * measured by the R-08 loop (`measuredBy: "loop"` + `dpsPct`/`ehpPct`), or unmeasured
 * (`measuredBy: "none"` + `reason` and optional `note`), preserving unit order, and returns
 * the keys of all nonzero rows (`zero` not true) claimed by no unit plus any R-08 loop requests.
 * `failedGroupRows`: Compare `group:` rows to leave out, because a support change of theirs failed.
 */
export function classifyUnits(input: ClassifyInput): {
	units: ClassifiedUnit[];
	unmappedRows: string[];
	loopRequests: LoopRequest[];
	/** The loop request (or failed Compare row) behind each unit, by position in `units`. */
	unitRequests: (string | undefined)[];
	failedGroupRows: string[];
} {
	const { rowByKey, ambiguousKeys } = indexRows(input.rows);
	const {
		guideRingBySlot,
		userRingBySlot,
		hasKalandra,
		hasCrossSlotAmbiguousRing,
	} = buildRingContext(input);
	const jewelSetByNodeId = buildJewelSetContext(input);
	const userAllocatedNodes =
		input.userAllocatedNodeIds !== undefined
			? new Set(input.userAllocatedNodeIds)
			: null;
	const indexedGuide = indexGroups(input.guideGroups);
	const indexedUser = input.userGroups ? indexGroups(input.userGroups) : [];
	const gemCtx = buildGemContext(input, indexedGuide);
	const loopResultsById = new Map(
		(input.loopResults ?? []).map((r) => [r.id, r]),
	);

	const claimed = new Set<string>();
	const loopRequests: LoopRequest[] = [];
	const loopRequestIds = new Set<string>();
	const ctx: ClassifyCtx = {
		rows: input.rows,
		rowByKey,
		ambiguousKeys,
		indexedGuide,
		indexedUser,
		weaponSetMapping: input.weaponSetMapping,
		claim: (keys) => {
			if (keys.some((k) => ambiguousKeys.has(k))) return other("ambiguous");
			for (const k of keys) claimed.add(k);
			return { measuredBy: "compare", rowKeys: keys };
		},
		claimed,
		hasKalandra,
		hasCrossSlotAmbiguousRing,
		guideRingBySlot,
		userRingBySlot,
		jewelSetByNodeId,
		swapSet: withoutRefusedOffHand(buildSwapSetPlan(input), input.weaponPairs),
		thirdSet: withoutRefusedOffHand(
			buildThirdSetPlan(input),
			input.weaponPairs,
		),
		pairSet: withoutRefusedOffHand(buildPairSetPlan(input), input.weaponPairs),
		userSlots: input.userSlots ?? [],
		tickedByCharm: input.tickedByCharm,
		weaponPairs: input.weaponPairs,
		mainSkillInSet3: input.mainSkillInSet3 === true,
		userAllocatedNodes,
		gemCtx,
		userMainGroup: input.userMainGroup,
		loopResultsById,
		loopRequests,
		loopRequestIds,
		failedRows: input.failedRows ?? new Set(),
		nodeSets: input.nodeSets ?? {},
		guideNodeSets: input.guideNodeSets ?? new Map(),
	};

	const unitRequests: (string | undefined)[] = [];
	const units: ClassifiedUnit[] = input.units
		.filter(
			(unit) =>
				unit.kind !== "anoint" ||
				!ringSplitBlocked(
					unit.slot,
					guideRingBySlot.get(unit.slot) ?? null,
					ctx,
				),
		)
		.map((diffUnit) => {
			ctx.unitRequest = undefined;
			const { unit, measurement } =
				diffUnit.kind === "item" && diffUnit.tryIn
					? measureLeftOverCharm(diffUnit, ctx)
					: { unit: diffUnit, measurement: measureUnit(diffUnit, ctx) };
			const ifSkill =
				unit.kind === "config" ? input.configIfSkill?.get(unit.key) : undefined;
			unitRequests.push(ctx.unitRequest);
			const asked =
				measurement.measuredBy === "compare"
					? measurement.rowKeys
					: [ctx.unitRequest ?? ""];
			const failed = asked.some((id) => input.failedLoops?.has(id));
			return {
				...unit,
				...(ifSkill && ifSkill.length > 0 ? { ifSkill: [...ifSkill] } : {}),
				...(failed
					? other(FAILED_NOTE)
					: measurement.measuredBy === "loop" &&
							Number.isNaN(measurement.dpsPct)
						? other(INFINITE_DPS)
						: measurement),
			};
		});
	const failedGroupRows = groupRowsOfFailedSupports(units, ctx);
	const unmappedRows = input.rows
		// The unit of a locked skill, or of the choice that brings it, stands for every row of it.
		.filter((r) => r.zero !== true && !r.locked && !isRowClaimed(r, claimed))
		.map((r) => r.key);

	return { units, unmappedRows, loopRequests, unitRequests, failedGroupRows };
}
