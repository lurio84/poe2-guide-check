/** R-17: PoB2 ComparePowerBuilder rows, keyed so they map to R-07 units later. */
import type { RuleRow } from "../config/evaluate.ts";
import type { PresetConfig, PresetName } from "../config/presets.ts";
import type { ConfigValue } from "../diff/config-types.ts";
import type { DiffUnit } from "../diff/index.ts";
import type { ItemUnit } from "../diff/items.ts";
import type { Locked } from "../diff/tree-connection.ts";
import type { WeaponSetMapping } from "../diff/weaponsets.ts";
import type { SetRef } from "../parse.ts";

/** The user's sidebar DPS key as imported; "AverageDamage" for average-mode skills (R-17n); "none" = no DPS line, EHP rows only. */
export type DpsStat =
	| "FullDPS"
	| "CombinedDPS"
	| "TotalDPS"
	| "AverageDamage"
	| "none";

export type CompareCategory =
	| "Tree"
	| "Item"
	| "Skill gem"
	| "Support gem"
	| "Config";

/**
 * Something the builder considers. Keys: `node:<id>`, `slot:<slotName>`, `jewel:<socket nodeId>`,
 * `group:<guide group index>`, `support:<guide group>:<gem name>`, `config:<varName>`.
 */
export type Candidate = {
	category: string;
	key: string;
	/** False when the builder skips it before computing (empty modKey, same-name item, ...). */
	evaluated: boolean;
	/** The row name the builder gives it (escapes stripped), used to key rows that carry no id. */
	name?: string;
};

/** One row as the bridge's `comparePower` returns it (fields the builder sets). */
export type BuilderRow = {
	category: string;
	name: string;
	impact: number;
	impactPercent: number;
	nodeId?: number;
	pathDist?: number;
	perPoint?: number;
	slotName?: string;
	/** R-08-granted: the main skill before and after the row's item swap, when the swap changes it. */
	mainSkillChange?: { before: LoopMainSkill; after: LoopMainSkill };
	/** R-08-weapon-pair item 7: the keystone the swapped item took, when the user's off-hand leaves for lack of it. */
	offHandNeeds?: string;
	resist?: ResistLoss;
};

/**
 * R-11l: a change that loses 1 % of EHP or more and some of the resistances the sidebar shows (fire, cold, lightning,
 * chaos), as the bridge reads it next to the EHP change.
 */
export type ResistLoss = {
	before: number[];
	after: number[];
	/** The EHP change with exactly the lost points back; absent when Path of Building failed on it. */
	backPct?: number;
};

/** A builder row once given its candidate key. */
export type KeyedRow = {
	key: string;
	category: string;
	name: string;
	impact: number;
	impactPercent: number;
	perPoint?: number;
	/** R-17t: the stat is infinite with this change; the numbers are 0. */
	infinite?: true;
	/**
	 * Set when the row could not be told apart among several evaluated candidates with the same
	 * category and name (the builder dropped some of them as zero); `key` is then a synthetic
	 * `ambiguous:...` key and the impact is attributed to none of these candidates.
	 */
	ambiguousKeys?: string[];
	mainSkillChange?: BuilderRow["mainSkillChange"];
	offHandNeeds?: string;
	resist?: ResistLoss;
};

/** R-08-usable: one requirement a change would leave unmet that the build meets, or misses by less, today. */
export type Need = {
	/** For "Spirit", `need` is all the build would reserve and `have` its total. */
	what: "level" | "Str" | "Dex" | "Int" | "Spirit";
	/** The item, gem or "support gems" it belongs to: the change itself (`own`) or another piece; "Spirit" for the build's. */
	piece: string;
	own?: true;
	slot?: string;
	gemLevel?: number;
	need: number;
	have: number;
	/** The weapon set where the most is missing; absent when that is the calculated one. */
	weaponSet?: 1 | 2 | 3;
};

/** R-08-usable: a gem level change at the highest level the user can use now. */
export type UsableNow = {
	level: number;
	/** The corruption of the user's own gem, which the number counts; absent when it has none. */
	corruptLevel?: number;
	dpsPct: number;
	ehpPct: number;
};

/** R-08-jewel-place: `points` 0 is a socket the user has; `replaces` names the jewel in it. */
export type JewelPlace = { nodeId: number; points: number; replaces?: string };

/** R-08-charm-place: the user's slot where a guide charm they have no slot left for does best, and the charm in it. */
export type CharmPlace = {
	slot: string;
	replaces: string;
	/**
	 * The conditions (config keys) the profile ticks only because of the charm that goes. They stay ticked in the
	 * number, so such a place is taken only when there is no other.
	 */
	loses?: string[];
};

export type Usable = {
	needs?: Need[];
	usableNow?: UsableNow;
	/**
	 * What grants the guide this skill group: the user only gets it with that. An item and its slot, or with `passive`
	 * (the node id) a passive's name and its ascendancy ("" for one of the main tree).
	 */
	grantedBy?: { item: string; slot: string; passive?: number };
	/** Where the user could put this guide jewel, whose own socket they have not allocated. */
	place?: JewelPlace;
};

/** One candidate's impact on both stats; sign = the guide element adopted by the user. */
export type Row = {
	key: string;
	category: string;
	name: string;
	dps: number;
	dpsPercent: number;
	ehp: number;
	ehpPercent: number;
	/** DPS impact per passive point (tree rows the DPS builder returned), else null. */
	perPoint: number | null;
	/** EHP impact per passive point (tree rows the EHP builder returned), else null. */
	ehpPerPoint: number | null;
	/** True when the builder returned no row for this candidate in any stat computed. */
	zero: boolean;
	/**
	 * Candidate row: true when, in some stat, a builder row with its name could belong to it or to
	 * another candidate of the same name (that stat's value here is 0, not measured). Ambiguous
	 * builder row (key `ambiguous:<stat>:...`): absent; `ambiguousKeys` lists the candidates.
	 */
	ambiguous?: boolean;
	/** Ambiguous builder row only: the candidates it may belong to. */
	ambiguousKeys?: string[];
	/** R-17q: `node:` row of a guide passive of one weapon set: that set, in the guide's numbering. */
	weaponSet?: 1 | 2 | 3;
	/** Compare support row only: true when the paired user group is already at the 5-support socket cap. */
	illegal?: true;
	/** R-32b: EHP was not measured for this item-slot row (partial guide). */
	ehpNotMeasured?: true;
	/** R-31: the user's weapon set (1 or 2) the row's weapon sits in; set with `ehpNotMeasured` on swapped-weapon `slot:` rows. */
	ehpNotMeasuredSet?: 1 | 2;
	/** R-32b: Compare row excluded from ranking because the guide came from a `.build` file. */
	partialGuideExcluded?: true;
	/** R-08-usable item 8: `group:` row of a skill the player has to take a passive, or its option, for; its numbers are not used. */
	locked?: Locked;
	/** R-17s: on a `support:` row, the skill the guide uses the gem on, when the guide lacks the user's main skill. */
	guideSkill?: string;
	/** R-32b/R-32e: row-level flags carried into JSON/MCP/Markdown (e.g. `partial-guide-understated`, `partial-guide-skipped-support`). */
	flags?: string[];
} & Usable;

/**
 * R-17t: a DPS line of the user's sidebar that is not used: its value is infinite (`guide`/`user`: where), or it is
 * Full DPS and the guide counts no skill in it, or other skills than the user.
 */
export type SkippedDpsStat = {
	stat: Exclude<DpsStat, "none">;
	reason: "infinite" | "guide-has-none" | "other-skills";
	guide?: true;
	user?: true;
};

/** R-17x: the damaging ailments PoB2 gives a DPS of their own. */
export type DpsAilment = "poison" | "bleed" | "ignite";

/** R-17x: their DPS under the config the rows use; only the ones the sidebar shows. */
export type AilmentDps = { [A in DpsAilment]?: number };

/**
 * R-17x: the part of each build's DPS that is poison, bleed or ignite (no `guide` for a `.build` file). `line`: the
 * sidebar line that shows the DPS they are part of, `CombinedDPS` or a `With...DPS`.
 */
export type DpsAilments = {
	line: string;
	guide?: AilmentDps;
	user: AilmentDps;
};

/** A Compare row left out because PoB2 failed on its swap; `error` is PoB2's message. */
export type FailedRow = { key: string; error: string };

/** `failedRows`: present only when there are any. */
export type CompareRows = {
	dpsStat: DpsStat;
	rows: Row[];
	failedRows?: FailedRow[];
	/** R-11l, by row key: the rows whose EHP loss comes with lower resistances. */
	resist: ReadonlyMap<string, ResistLoss>;
};

export type UnmeasuredReason =
	| "swap-slot"
	| "same-name-item"
	| "group-merged"
	| "ambiguous-replacement"
	| "granted"
	| "main-group"
	| "partial-guide"
	| "other";

export type Measurement =
	| {
			measuredBy: "compare";
			rowKeys: string[];
			/** R-17s rule 4: on a support, the skill the guide uses it on, when that is not the user's main skill. */
			guideSkill?: string;
			ehpNotMeasured?: true;
			flags?: string[];
	  }
	| {
			measuredBy: "loop";
			dpsPct: number;
			ehpPct: number;
			rowKeys?: string[];
			setKey?: string;
			/** R-17s rule 4, as above. */
			guideSkill?: string;
			/** R-31: EHP was measured in a weapon set that does not hold this unit's items; `ehpPct` stays numeric (0). */
			ehpNotMeasured?: true;
			/** R-31: the user's weapon set (1 or 2) that holds the items; set with `ehpNotMeasured`. */
			ehpNotMeasuredSet?: 1 | 2;
			flags?: string[];
			note?: string;
			outsideMetric?: true;
			/** R-08-swap: the main skill (gem, minion) read while mutated differs from before. */
			mainSkillChange?: { before: string; after: string };
			/** R-08-weapon-pair item 7: the keystone the change takes, when the user's off-hand leaves for lack of it. */
			offHandNeeds?: string;
	  }
	| { measuredBy: "none"; reason: Exclude<UnmeasuredReason, "other"> }
	| { measuredBy: "none"; reason: "other"; note: string };

export type LoopItemRequest = {
	id: string;
	kind: "item";
	slot: string;
	guideText: string;
};

export type LoopSlotsetRequest = {
	id: string;
	kind: "slotset";
	slots: string[];
	/** One per slot; `false` (only with `explicitEmpty`) empties the slot. */
	guideTexts: (string | null | false)[];
	/** R-08-swap: every entry is a string or `false`; the bridge throws on anything else. */
	explicitEmpty?: true;
	/** R-08-swap: also read the main skill before and while mutated. */
	mainSkill?: true;
};

/** Main skill identity read inside the loop (gem name, minion name or null). */
export type LoopMainSkill = { gem: string; minion: string | null };

export type LoopGemOp =
	| {
			kind: "gemAdd";
			group: number;
			guideGroup: number;
			guideGem: number;
			guideSkillId: string | null;
			guideNameSpec: string;
			index?: number;
	  }
	| {
			kind: "gemReplace";
			group: number;
			index: number;
			userSkillId: string | null;
			userNameSpec: string;
			guideGroup: number;
			guideGem: number;
			guideSkillId: string | null;
			guideNameSpec: string;
	  }
	| {
			kind: "gemLevel";
			group: number;
			index: number;
			userSkillId: string | null;
			userNameSpec: string;
			level: number;
			quality: number;
			corruptLevel: number;
	  }
	| {
			kind: "gemSupportSetSwap";
			group: number;
			removes: {
				index: number;
				userSkillId: string | null;
				userNameSpec: string;
			}[];
			adds: {
				guideGroup: number;
				guideGem: number;
				guideSkillId: string | null;
				guideNameSpec: string;
			}[];
			/** R-08-toggle: the user's own disabled gems to switch on; with them `removes` and `adds` may be empty. */
			enables?: {
				index: number;
				userSkillId: string | null;
				userNameSpec: string;
			}[];
	  }
	/** R-08-group-toggle: switches the user's own group on. */
	| { kind: "groupEnable"; group: number };

export type LoopGemRequest = {
	id: string;
	kind: "gem";
	ops: LoopGemOp[];
	/** R-08-group-toggle: also return `spiritOver`. */
	spirit?: true;
};

export type LoopGroupDisableRequest = {
	id: string;
	kind: "group-disable";
	group: number;
};

export type LoopJewelSetEntry = {
	nodeId: number;
	text: string | null;
};

export type LoopJewelSetRequest = {
	id: string;
	kind: "jewelset";
	entries: LoopJewelSetEntry[];
};

/** R-08-choice: the guide's option made on a multiple-choice node the user holds. */
export type LoopChoiceRequest = {
	id: string;
	kind: "choice";
	nodeId: number;
	effectId: number;
};

/** R-08-path: every passive of a guide path at once; `set` is the user's weapon set, 0 for a passive of every set. */
export type LoopPathRequest = {
	id: string;
	kind: "path";
	nodes: { id: number; set: 0 | 1 | 2 | 3 }[];
};

export type LoopRequest =
	| LoopPathRequest
	| LoopItemRequest
	| LoopSlotsetRequest
	| LoopGemRequest
	| LoopGroupDisableRequest
	| LoopJewelSetRequest
	| LoopChoiceRequest;

export type LoopResult = {
	id: string;
	/** NaN when the change makes the DPS infinite (R-17t). */
	dpsPct: number;
	ehpPct: number;
	mainSkillBefore?: LoopMainSkill;
	mainSkillAfter?: LoopMainSkill;
	/** R-08-choice: the switch left the build with an unrelated main skill, so the numbers compare nothing. */
	mainSkillLost?: true;
	/** R-08-kept-passives: how many of the user's passives went with the jewel that was replaced. */
	lostPassives?: number;
	/** R-08-weapon-pair item 7, as in `BuilderRow`. */
	offHandNeeds?: string;
	/** With the request's `spirit`: how far over the user's Spirit the change ends, when it makes that worse. */
	spiritOver?: number;
	resist?: ResistLoss;
};

/** R-08-recover: a loop request the engine failed on. `error` is the engine's message, without folders. */
export type FailedChange = {
	id: string;
	error: string;
	/**
	 * R-08-charm-place: one try of a charm that has its number from another slot, or whose first failed try is
	 * already in the list: not one more change without a number.
	 */
	oneTry?: true;
};

export type ClassifiedUnit =
	| (Exclude<DiffUnit, ItemUnit> & Measurement & Usable)
	| (ItemUnit &
			Measurement &
			Omit<Usable, "place"> & {
				/** The user's charm this one was measured in place of. */
				place?: CharmPlace;
			});

export type MainSkillMinion = {
	name: string;
	CombinedDPS: number;
	TotalDPS: number;
	AverageDamage?: number;
};

export type MainSkill = {
	group: number;
	gem: string;
	CombinedDPS: number;
	FullDPS: number;
	TotalDPS: number;
	AverageDamage?: number;
	minion?: MainSkillMinion | null;
	/**
	 * True when this side's own PoB sidebar shows no DPS line (and AverageDamage gate is off). The guide's also when it
	 * shows an average hit and `dpsStat` is the Combined DPS of the player's other skill (R-17x).
	 */
	dpsNotMeasured?: true;
	/** True (with `dpsNotMeasured`) when this side's main skill creates a minion and PoB built no minion actor. */
	unmodeledMinion?: true;
	/** R-17v: true when it is the basic attack PoB adds for the weapon type (group `source` "Default Attack"). */
	defaultAttack?: true;
	/** R-17l: the guide's saved main skill, present only when the guide's main group was switched. */
	switchedFrom?: { group: number; gem: string };
	/** R-09k: present only when the main skill is multi-stage (`Multiplier:<Name>MaxStages` > 0). */
	stage?: SkillStage;
	/**
	 * R-09k: with `stage`, the gemList index of the gem PoB uses as the main skill and whether its
	 * group counts in FullDPS (`includeInFullDPS`); absent when the bridge could not locate the gem.
	 * `skillId` is the main skill's granted effect id (the bridge always sends it); the `skillStage`
	 * mutate checks the gem grants it.
	 */
	stageGem?: { index: number; inFullDPS: boolean; skillId?: string };
	/** R-09l: present only when the main skill's granted effect has more than one stat set. */
	statSet?: StatSetReading;
	/** R-37: damage types the computed main skill is flagged to deal none of; omitted when empty. */
	dealsNo?: string[];
	/**
	 * R-09l: with `statSet`, the gemList index of the gem PoB uses as the main skill and whether its
	 * group counts in FullDPS; absent when the bridge could not locate the gem.
	 */
	statSetGem?: { index: number; inFullDPS: boolean };
};

/** R-09l: the main skill's saved stat set (null = not saved, PoB uses 1), used set and set labels. */
export type StatSetReading = {
	skillId: string;
	saved: number | null;
	effective: number;
	labels: string[];
};

/** R-09l: one side of the stat set review row. */
export type StatSetSide = {
	saved: number | null;
	effective: number;
	label: string;
};

/** R-09l: the user's main gem measured with the guide's stat set; not a ranked row. */
export type StatSetReview = {
	key: string;
	status: "review";
	gem: string;
	guide: StatSetSide;
	user: StatSetSide;
	dpsStat: DpsStat;
	dps: number;
	dpsPercent: number;
	/** True when |dpsPercent| >= 25, or before is 0 and after is not. */
	topWarning: boolean;
};

/** R-09k: a multi-stage main skill's saved stage (null = not saved, PoB uses 1), used stage and cap. */
export type SkillStage = {
	saved: number | null;
	effective: number;
	max: number;
};

/** R-09k: the user's main gem measured at the guide's stage; not a ranked row. */
export type StageReview = {
	key: string;
	status: "review";
	gem: string;
	guide: SkillStage;
	user: SkillStage;
	measuredStage: number;
	dpsStat: DpsStat;
	dps: number;
	dpsPercent: number;
};

export type ConfigBasisEntry = {
	key: string;
	label: string;
	guide: ConfigValue | null;
	user: ConfigValue | null;
	setBy: "guide" | "user" | "both";
	same: boolean;
};

export type ProfileTotals = {
	/** R-17p: holds the report's `dpsStat` value (CombinedDPS when `dpsStat` is "none"); the field name is kept. */
	CombinedDPS: number;
	TotalEHP: number;
};

export type ProfilePair = {
	guide: ProfileTotals;
	user: ProfileTotals;
};

export type CompareProfiles = {
	guideConfig: ProfilePair;
	realistic: ProfilePair;
	pobDefault: ProfilePair;
};

export type RealisticConfigResult = {
	values: PresetConfig;
	rows: RuleRow[];
};

export type CompareBasis = {
	config: "each build's own active set";
	preset: "none" | PresetName;
	configSetId: { guide: string; user: string };
	rowsConfig?: "realistic";
	/** R-17k: each build's saved weapon set and the one its TotalEHP is measured in. */
	ehpWeaponSet?: { guide: EhpWeaponSet; user: EhpWeaponSet };
	/** R-17u: each build's saved weapon set and the one its DPS is measured in; only when a side's differ. */
	dpsWeaponSet?: { guide: DpsWeaponSet; user: DpsWeaponSet };
	/** R-19: the guide's sets of each kind and the compared one; only on multi-set guides or a selection. */
	guideSets?: GuideSetsBasis;
	/** R-32b: `"build-file"` when the guide XML was rebuilt from a GGG `.build` file; absent for a PoB guide. */
	guideSource?: "build-file";
	/** R-33e rule 7: `3` when both main skills are computed in weapon set 3; absent otherwise. */
	mainSkillWeaponSet?: 3;
};

type GuideSetKinds<T> = { tree: T; skills: T; items: T; config: T };

/** R-19: `used` holds the compared set id of each kind (tree: 1-based `<Spec>` position). */
export type GuideSetsBasis = {
	used: GuideSetKinds<string>;
	available: GuideSetKinds<SetRef[]>;
	/** Ids of the trees a comparison refuses (Early Access, R-34 item 7); present only when there is one. */
	refusedTrees?: string[];
	/** Ids of the item sets a comparison refuses (saved with weapon set 3 active, R-30); present only when there is one. */
	refusedItems?: string[];
};

/** A nonzero Compare row left out of the ranking, and why (R-12 / R-17k). */
export type UnrankedRow = { key: string; reason: "swap-slot" };

/**
 * R-17k: `measured` = the set TotalEHP is read in. `keptBy`: "main-skill-set" when PoB keeps the
 * build in its saved set (the main skill group is bound to it, so switching sets does not move it);
 * else "higher-ehp" (the set with the higher TotalEHP) or "equal" (relative difference ≤ 1e-9,
 * the set DPS is read in is kept: the saved one unless R-17u picked the other).
 */
export type EhpWeaponSet = {
	saved: 1 | 2 | 3;
	measured: 1 | 2 | 3;
	keptBy: "main-skill-set" | "higher-ehp" | "equal";
};

export type DpsWeaponSet = { saved: 1 | 2 | 3; measured: 1 | 2 | 3 };

export type SpiritGroup = {
	group: number;
	name: string;
	reserved: number;
	reservedPercent?: number;
	/** R-11e: the player's own gem of a buff an item or passive grants: PoB2 adds it up, the build's `reserved` does not. */
	notCounted?: true;
};

export type BuildSpirit = {
	total: number;
	reserved: number;
	unreserved: number;
	groups: SpiritGroup[];
	/** R-11h: the same figures without the quest rewards the profile added and the build does not have; absent when it added no Spirit. */
	withoutAddedQuests?:
		| { names: string[]; total: number; unreserved: number }
		/** R-08-recover: Path of Building failed on it. */
		| { notMeasured: true };
};

export type CompareSpirit = {
	guide: BuildSpirit;
	user: BuildSpirit;
};

/** R-10d: a card measured again with one Path of Building condition switched. */
export type ConditionCheck = {
	/** PoB2 config option */
	option: string;
	/** PoB2's own label of the option */
	label: string;
	/** the state it was measured in; the report's profile has the other one */
	on: boolean;
	/** the card's bigger change, measured in that state: one of the two */
	dpsPercent?: number;
	ehpPercent?: number;
	/** R-08-recover: instead of a figure, when it could not be measured */
	notMeasured?: true;
};

/** What the number of one of the report's cards rests on, by the card's entry. */
export type CardCheck = {
	source: "compare" | "loop";
	key: string;
	/** R-10d: only on cards the player is told to adopt */
	conditions?: ConditionCheck[];
	/** R-08-recover: Path of Building failed when the conditions were read, so nobody knows them. */
	conditionsNotRead?: true;
	/** R-11i: the DPS change without PoB2's Culling Strike multiplier; only when that is half of the change or more */
	dpsWithoutCulling?: number;
	/** R-08-recover: Path of Building failed when that part was measured. */
	cullingNotMeasured?: true;
	/** R-11i: the DPS change without PoB2's multiplier for enemy Life reservation; only when that is 1 point or more */
	dpsWithoutReservation?: number;
	/** R-08-recover: Path of Building failed when that part was measured. */
	reservationNotMeasured?: true;
	/** R-11l: how much of the EHP loss is resistances; only when the points bring back a tenth of it or more */
	resist?: ResistCheck;
};

/** R-11l: the shown resistances (fire, cold, lightning, chaos) without and with the change, and the EHP change with the lost points back. */
export type ResistCheck = {
	before: number[];
	after: number[];
	back: number;
};

export type BuildTreeSummary = {
	level: number;
	passivePoints: number;
	ascendancyPoints: number;
	weaponSet1Points: number;
	weaponSet2Points: number;
	/** R-33: present only when above 0. */
	weaponSet3Points?: number;
};

export type CompareTree = {
	guide: BuildTreeSummary;
	/** R-06-auto-level: `savedLevel` is the level in the player's code, present only when the numbers are of another one. */
	user: BuildTreeSummary & { savedLevel?: number };
	/** PoB2 node display names (`node.dn`) for nodes in tree diff units, keyed by node id. */
	nodeNames?: Record<string, string>;
	/** R-11-path-points: the weapon set of each set-bound passive in the tree diff units, per build, by node id. */
	nodeSets?: Record<"guide" | "user", Record<string, 1 | 2 | 3>>;
};

/** R-20: gem and item names one side's PoB2 load did not recognise, in build order. */
export type UnrecognisedSide = { gems: string[]; items: string[] };

/** R-20: present only when either side has something flagged. */
export type UnrecognisedReport = {
	guide: UnrecognisedSide;
	user: UnrecognisedSide;
};

/** R-35: a passive the build's selected Spec lists that Path of Building left unallocated on load. */
export type UnallocatedPassive = { id: number; name: string };

/** R-35: present only when either side has one. */
/** R-35b: quest rewards of an older save that the loaded build lacks, as PoB2 words them. */
export type LostQuestRewards = {
	/** the ones every character gets, summed */
	fixed: string[];
	/** the options the player had chosen */
	chosen: string[];
};

export type LostQuestRewardsReport = {
	guide?: LostQuestRewards;
	user?: LostQuestRewards;
};

export type UnallocatedPassivesReport = {
	guide: UnallocatedPassive[];
	user: UnallocatedPassive[];
};

/** R-32e rule 6: a support gem id from a `.build` guide that PoB's data lacks (`fromBuildFile`'s `skippedSupports`). */
export type SkippedSupport = {
	skill: string;
	gameId: string;
};

export type PartialGuideNotMeasuredKind =
	| "gem-level"
	| "unique-name-item"
	| "skipped-item"
	| "skipped-support"
	| "jewel"
	| "anoint"
	| "quest-reward"
	| "granted-group"
	| "item-ehp"
	| "guide-totals";

export type PartialGuideNotMeasured = {
	what: PartialGuideNotMeasuredKind;
	reason: string;
};

/** R-32b: categories not measured when the guide was rebuilt from a GGG `.build` file. */
export type PartialGuideReport = {
	notMeasured: PartialGuideNotMeasured[];
};

/** A paired skill group, as its `support` units name it. */
export type GroupPairRef = { groupKey: string | null; groupOccurrence: number };

/** R-17w: one skill of the player's that can be picked as the main one. */
export type PlayerSkill = {
	/** Socket group, 1-based, as PoB lists them once the build is loaded. */
	group: number;
	/** Place in the group's skill list, 1-based (PoB's `mainActiveSkill`). */
	skill: number;
	name: string;
	/** The main skill this report is about. */
	main?: true;
};

/** R-17w: the skill the player picked, and the one their code was saved with. */
export type MainSkillChoice = {
	group: number;
	name: string;
	/** `name` is "" when the code was saved with no main skill selected (R-17v rule 4). */
	saved: { group: number; name: string };
};

/** R-17w: the player's code is saved on `saved`; the guide's main skill is `guide`, and the player has it too. */
export type MainSkillNotice = {
	saved: string;
	guide: string;
	/** What the guide's code is saved with, when that is not `guide`. */
	guideSaved?: string;
};

export type CompareReport = {
	basis: CompareBasis;
	dpsStat: DpsStat;
	/** R-17t: the sidebar lines before `dpsStat` that were not used, in sidebar order; present only when there is one. */
	skippedDpsStats?: SkippedDpsStat[];
	/** R-17x: `dpsStat` is CombinedDPS and counts poison, bleed or ignite on either side. */
	dpsAilments?: DpsAilments;
	/** R-17t: `dpsStat` is FullDPS, and the guide counts no skill in it: the DPS of the two builds is not compared. */
	guideHasNoFullDps?: true;
	/** R-17t: `dpsStat` is FullDPS, and the guide counts other skills in it: the DPS of the two builds is not compared. */
	fullDpsSkillsDiffer?: true;
	weaponSetMapping: WeaponSetMapping;
	mainSkill: { guide: MainSkill; user: MainSkill };
	/** R-17v rule 3: the player's code holds no skill, so there is no DPS (`dpsStat` is "none"). */
	playerHasNoSkill?: true;
	/** With `playerHasNoSkill`: another skill set of the code has skills. */
	playerHasOtherSkillSet?: true;
	/** R-17v rule 4: it holds skills, but none is selected as the main one, so there is no DPS either. */
	playerHasNoMainSkill?: true;
	/** R-17w: the skills the player can pick as the main one, most DPS first. */
	playerSkills?: PlayerSkill[];
	/** R-17w: present only when the player picked the main skill. */
	mainSkillChoice?: MainSkillChoice;
	/** R-17w: present only when the saved main skill is not the guide's and the player has that one. */
	mainSkillNotice?: MainSkillNotice;
	dpsComparable: boolean;
	config: ConfigBasisEntry[];
	units: ClassifiedUnit[];
	rows: Row[];
	unmappedRows: string[];
	/**
	 * R-11-card: for a nonzero `group:` row no unit claims, the user group its guide group is paired with
	 * (the key its `support` units carry); present only when there is one.
	 */
	groupRowPairs?: Record<string, GroupPairRef>;
	/** R-12 / R-17k: nonzero rows not ranked, with their reason; present only when non-empty. */
	unrankedRows?: UnrankedRow[];
	profiles?: CompareProfiles;
	realisticConfig?: {
		guide: RealisticConfigResult;
		user: RealisticConfigResult;
		/** R-09w: names in the rows' source texts that both builds hold. */
		inBoth?: string[];
	};
	spirit?: CompareSpirit;
	/** R-10d, R-11i: absent without a preset and when no card has anything to say. */
	cardChecks?: CardCheck[];
	tree?: CompareTree;
	/** R-20: gems and items the pinned PoB2 does not recognise; present only when something is flagged. */
	unrecognised?: UnrecognisedReport;
	/** R-35: present only when PoB left a saved passive unallocated on either side. */
	unallocatedPassives?: UnallocatedPassivesReport;
	/** R-35b: present only without a preset, when PoB dropped quest rewards an older save had on either side. */
	lostQuestRewards?: LostQuestRewardsReport;
	/** R-08-recover: changes with no number because the engine failed on them; present only when there are any. */
	failedChanges?: FailedChange[];
	/** R-09k: present only when the guide's and user's main skill stages differ. */
	stageReview?: StageReview;
	/** R-09l: present only when the guide's and user's main skill stat sets differ and the DPS moves. */
	statSetReview?: StatSetReview;
	/** R-32b: present only when `basis.guideSource === "build-file"`. */
	partialGuide?: PartialGuideReport;
};
