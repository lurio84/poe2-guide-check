/** R-12 slice 2: fixed-schema, deterministic <= 32,000-char JSON summary for CompareReport. */

import {
	stripGuideMainSkillTotals,
	stripGuideProfiles,
} from "../compare/partial-guide.ts";
import { byteCompare } from "../compare/row-order.ts";
import { isSwapSlotRowKey, unrankedSwapSlotRows } from "../compare/rows.ts";
import type {
	CompareBasis,
	CompareProfiles,
	CompareReport,
	DpsStat,
	FailedChange,
	LostQuestRewardsReport,
	MainSkill,
	PartialGuideReport,
	Row,
	StatSetReview,
	UnallocatedPassivesReport,
	UnrecognisedReport,
	UsableNow,
} from "../compare/types.ts";
import { gemSideName, groupSideName } from "../diff/skills.ts";
import type { GemFact, SkillGroupFact } from "../diff/skills-types.ts";
import type { ChoiceOption } from "../diff/types.ts";
import {
	type WeaponSetMapping,
	weaponSetMappingNote,
} from "../diff/weaponsets.ts";
import { autoLevelWarning } from "../report/auto-level.ts";
import { dealsNoWarning } from "../report/deals-no.ts";
import { defaultAttackWarning } from "../report/default-attack.ts";
import {
	dpsAilmentsNote,
	dpsStatNote,
	dpsStatWarning,
} from "../report/dps-stat.ts";
import { failedChangesFields } from "../report/failed-changes.ts";
import { granterText } from "../report/granted.ts";
import { sameBuildNotice } from "../report/identical.ts";
import { lostQuestWarnings } from "../report/lost-quest-rewards.ts";
import {
	mainSkillChoiceLine,
	mainSkillNoticeText,
} from "../report/main-skill-choice.ts";
import { plainSummaryOf } from "../report/render.ts";
import { levelGapWarning, tinyDpsWarning } from "../report/scale-warnings.ts";
import { stageWarning } from "../report/stage-warning.ts";
import { statSetWarning } from "../report/stat-set.ts";
import { ITEM_STATE_LINES, rowDisplayName } from "../report/top-detail.ts";
import { unallocatedWarnings } from "../report/unallocated.ts";
import { unrecognisedWarning } from "../report/unrecognised.ts";
import { cleanText, LINE_MAX } from "../util/text.ts";
import { cleanBuildText, cleanKey, WARNING_MAX } from "./build-text.ts";
import { giveWay } from "./give-way.ts";
import {
	type ItemModDiff,
	itemModDiff,
	listedGuideSets,
} from "./list-limits.ts";

export { isSwapSlotRowKey };

export const SUMMARY_BUDGET = 32_000;

type ItemSide = {
	name: string;
	rarity?: string;
	text: string;
};

export type SummarizableConfigEntry = {
	key: string;
	label: string;
	guide: unknown;
	user: unknown;
	setBy: "guide" | "user" | "both";
	same: boolean;
};

export type SummarizableUnit = {
	kind: string;
	op?: string;
	slot?: string;
	name?: string;
	notable?: string;
	target?: number | null;
	nodeId?: number;
	/** The passives of a `tree` unit. */
	nodes?: readonly number[];
	/** R-08-path: present when the player cannot take them as they are. */
	apart?: readonly number[];
	/** R-07: the guide's own slot or socket, when the item is compared in another one. */
	guideSlot?: string;
	guideNodeId?: number;
	/** R-07: the guide's own build does not count this charm. */
	overGuideLimit?: true;
	/** R-07: a guide item with no place on the user's build; `slot` is the guide's. */
	unplaced?: string;
	/** R-08-charm-place, R-08-jewel-place: where the item was measured; another item may be compared there too. */
	place?: { replaces?: string };
	key?: string | null;
	guide?: unknown;
	user?: unknown;
	measuredBy: "compare" | "loop" | "none";
	rowKeys?: string[];
	dpsPct?: number;
	ehpPct?: number;
	/** R-31 rule 4: EHP was not measured in the weapon set holding this unit's items. */
	ehpNotMeasured?: true;
	ehpNotMeasuredSet?: 1 | 2;
	flags?: string[];
	usableNow?: UsableNow;
	setKey?: string;
	outsideMetric?: true;
	/** The main skill measured with this change is another one (R-08-swap, R-08-choice). */
	mainSkillChange?: { before: string; after: string };
	/** The keystone this change takes, when the off-hand leaves for lack of it (R-08-weapon-pair item 7). */
	offHandNeeds?: string;
	reason?: string;
	note?: string;
};

export type SummarizableReport = {
	basis?: CompareBasis;
	/** The user's level, for the levelling-stage notice (R-19) and the one about an auto-level code (R-06-auto-level). */
	tree?: CompareReport["tree"];
	profiles?: CompareProfiles;
	dpsStat: DpsStat;
	weaponSetMapping: WeaponSetMapping;
	mainSkill: { guide: MainSkill; user: MainSkill };
	dpsComparable: boolean;
	config: readonly SummarizableConfigEntry[];
	units: readonly SummarizableUnit[];
	rows: readonly Row[];
	unmappedRows: readonly string[];
	/** R-20: present only when something is flagged. */
	unrecognised?: UnrecognisedReport;
	/** R-35: present only when PoB left a saved passive unallocated on either side. */
	unallocatedPassives?: UnallocatedPassivesReport;
	/** R-35b: present only without a preset, when either side lost quest rewards on load. */
	lostQuestRewards?: LostQuestRewardsReport;
	/** R-08-recover: present only when the engine failed on a change. */
	failedChanges?: FailedChange[];
	/** R-09l: present only when the main skills' stat sets differ and the DPS moves. */
	statSetReview?: StatSetReview;
	/** R-32b: present only when `basis.guideSource === "build-file"`. */
	partialGuide?: PartialGuideReport;
} & Pick<
	CompareReport,
	| "skippedDpsStats"
	| "dpsAilments"
	| "guideHasNoFullDps"
	| "fullDpsSkillsDiffer"
	| "mainSkillChoice"
	| "playerHasNoSkill"
	| "playerHasOtherSkillSet"
	| "playerHasNoMainSkill"
	| "mainSkillNotice"
>;

export type SummaryRow = {
	key: string;
	name: string;
	category: string;
	/** Omitted when the report's `dpsStat` is "none" (DPS not measured). */
	dpsPct?: number;
	ehpPct?: number;
	illegal?: true;
	ehpNotMeasured?: true;
	flags?: string[];
	/** R-11-granted: the guide's item (and its slot) or passive (and its ascendancy) that grants this `group:` row's skill. */
	grantedBy?: string;
	/** R-11-condition: a `config:` row whose condition comes from a gem, item or passive: the card's verdict. */
	condition?: string;
	/** R-11-condition: a condition this change gives or takes away and its number leaves out. */
	notCounted?: string;
};

export type CompactItemSide = {
	name: string;
	base: string;
};

export type CompactUnit = {
	id: string;
	kind?: string;
	op?: string;
	slot?: string;
	/** R-07: the guide's own slot, or its jewel socket's node id, when it is not the user's. */
	guideSlot?: string;
	guideSocket?: number;
	/** R-07: the guide's own build does not count this charm (over its charm limit). */
	overGuideLimit?: true;
	name?: string;
	notable?: string;
	target?: number | null;
	guide?: CompactItemSide | null;
	user?: CompactItemSide | null;
	/** R-11-placed-jewel, instead of `user`: the player's jewel in whose place this one was measured. */
	replaces?: string;
	/** R-07-choice: both options of a multiple-choice passive (`passive-choice` units only). */
	choice?: { guide: string; user: string };
	/** R-08-toggle, R-08-group-toggle: both sides of a gem or skill group only one build has enabled. */
	gem?: { guide: string; user: string };
	/** Absent when nobody measured the unit (R-12-slots). */
	measuredBy?: "compare" | "loop";
	reason?: string;
	note?: string;
	rowKeys?: string[];
	dpsPct?: number;
	ehpPct?: number;
	/** R-31 rule 4: `ehpPct` is numeric but EHP was not measured in the weapon set holding the items. */
	ehpNotMeasured?: true;
	ehpNotMeasuredSet?: 1 | 2;
	flags?: string[];
	/** R-08-usable: a gem level the user cannot use yet, at the highest one they can. */
	usableNow?: {
		level: number;
		corruptLevel?: number;
		dpsPct?: number;
		ehpPct: number;
	};
	setKey?: string;
	outsideMetric?: true;
	/** The main skill measured with this change is another one (R-08-swap, R-08-choice). */
	mainSkillChange?: { before: string; after: string };
	/** The keystone this change takes, when the off-hand leaves for lack of it (R-08-weapon-pair item 7). */
	offHandNeeds?: string;
};

/** Passives without a name that nobody measured, as a count (R-12-slots). */
export type UnnamedPassives = {
	op?: string;
	passives: number;
	/** Absent when it is "other", which says nothing. */
	reason?: string;
	note?: string;
};

/** What a summary over the budget left out, by the steps of `GIVES_WAY` (R-12-budget); absent when nothing. */
export type DroppedCounts = {
	itemModSlots: number;
	/** Unallocated passives left out of the lists. */
	unallocatedPassives?: number;
	/** Rows that lost the flags the report adds. */
	rowFlags?: number;
	/** Rows that lost their `notCounted`, `condition` or `grantedBy`. */
	rowNotCounted?: number;
	rowConditions?: number;
	rowGrantedBy?: number;
	/** Entries left out of the list of that name. */
	units?: number;
	zeroRows?: number;
	config?: number;
	rows?: number;
	unrankedRows?: number;
	unmappedRows?: number;
	versionWarnings?: number;
	loopRows?: number;
	spiritWarnings?: number;
	/** 1 when the field was left out. */
	unrecognised?: number;
	partialGuide?: number;
	/** Nothing fitted but where the report is. */
	allButTheReport?: true;
};

/** A headline key of the tool's own loop: no Compare row has it, so `rows` cannot. */
export type LoopRow = {
	key: string;
	name: string;
	dpsPct?: number;
	ehpPct?: number;
	ehpNotMeasured?: true;
	verdict?: string;
	notCounted?: string;
	/** ids in `units` */
	units: string[];
};

export type Headlines = {
	top: string[];
	keepYours: string[];
	/** R-11m: no advice either way; `cardNotes` says why. Absent when none. */
	noVerdict?: string[];
	configChecks: string[];
	/** R-10d, R-11i: what a card's number rests on, by entry key; absent when no card has a note. */
	cardNotes?: Record<string, string[]>;
};

type HeadlineEntry = { key: string; cardNotes?: string[] };

/** R-12-verdict: the report's headline lists, as entry keys. */
export function headlinesOf(full: {
	topDifferences: readonly HeadlineEntry[];
	keepYours?: readonly HeadlineEntry[];
	noVerdict?: readonly HeadlineEntry[];
	configChecks?: readonly HeadlineEntry[];
}): Headlines {
	const keys = (xs?: readonly HeadlineEntry[]) => (xs ?? []).map((x) => x.key);
	const cardNotes = Object.fromEntries(
		[
			...full.topDifferences,
			...(full.keepYours ?? []),
			...(full.noVerdict ?? []),
		].flatMap((x) => (x.cardNotes?.length ? [[x.key, x.cardNotes]] : [])),
	);
	return {
		top: keys(full.topDifferences),
		keepYours: keys(full.keepYours),
		...(full.noVerdict?.length ? { noVerdict: keys(full.noVerdict) } : {}),
		configChecks: keys(full.configChecks),
		...(Object.keys(cardNotes).length > 0 ? { cardNotes } : {}),
	};
}

type RankedFacts = {
	source: "compare" | "loop";
	key: string;
	name: string;
	dpsPercent: number;
	ehpPercent: number;
	ehpNotMeasured?: true;
	verdict?: string;
	flags: readonly string[];
	flagLabels?: Readonly<Record<string, string>>;
	unitIndexes?: readonly number[];
	condition?: { verdict: string };
	uncounted?: string;
	assumed?: string;
};

const notCounted = ({ uncounted, assumed }: RankedFacts): string | undefined =>
	assumed ? `${uncounted}; ${assumed}` : uncounted;

/** What the report's page says and the comparison alone does not hold; taken from the full report. */
export type ReportFacts = {
	spiritWarnings?: readonly string[];
	ranked?: readonly RankedFacts[];
};

/** R-12-verdict: the Spirit warnings and the ranked entries behind `spiritWarnings`, `loopRows` and the row flags. */
export function reportFactsOf(full: {
	spirit?: { warnings: readonly string[] };
	rankedDifferences: readonly RankedFacts[];
}): ReportFacts {
	return {
		...(full.spirit?.warnings.length
			? { spiritWarnings: full.spirit.warnings }
			: {}),
		ranked: full.rankedDifferences,
	};
}

export type SummarizeOptions = ReportFacts & {
	headlines?: Headlines;
	budget?: number;
	mdPath?: string;
	htmlPath?: string;
	notice?: string;
	/** Where the client finds what the tool does not measure. */
	limitsNote?: string;
	versionWarnings?: readonly string[];
};

const METADATA_LINE_RE =
	/^(Unique ID|Base Type Id|Item Level|Quality|Sockets|LevelReq|Implicits|Rarity)\b/i;
const SEPARATOR_LINE_RE = /^-+$/;

function round1(value: number): number {
	const rounded = Math.round(value * 10) / 10;
	return rounded === 0 ? 0 : rounded;
}

function rowImpact(row: SummaryRow): number {
	const dps = row.dpsPct ?? 0;
	return row.ehpNotMeasured || row.ehpPct === undefined
		? dps
		: Math.max(dps, row.ehpPct);
}

function isItemSide(value: unknown): value is ItemSide {
	return (
		value !== null &&
		typeof value === "object" &&
		"name" in value &&
		"text" in value &&
		typeof (value as { name: unknown }).name === "string" &&
		typeof (value as { text: unknown }).text === "string"
	);
}

function extractItemHeader(lines: readonly string[]): {
	base: string;
	bodyStart: number;
} {
	const rarityIdx = lines.findIndex((line) => /^Rarity:/i.test(line));
	let idx = 0;
	let rarity = "";
	if (rarityIdx !== -1) {
		rarity = (lines[rarityIdx] ?? "")
			.replace(/^Rarity:\s*/i, "")
			.trim()
			.toUpperCase();
		idx = rarityIdx + 1;
	}

	const isSingleHeader = rarity === "NORMAL" || rarity === "MAGIC";
	if (
		!isSingleHeader &&
		idx < lines.length &&
		!METADATA_LINE_RE.test(lines[idx] ?? "")
	) {
		idx += 1;
	}

	const candidate = lines[idx];
	if (candidate !== undefined && !METADATA_LINE_RE.test(candidate)) {
		return { base: candidate, bodyStart: idx + 1 };
	}
	return { base: "", bodyStart: idx };
}

function parseItemText(text: string): { base: string; mods: string[] } {
	const lines = text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
	const { base, bodyStart } = extractItemHeader(lines);
	// PoB writes the item's properties before its "Implicits: N" line and only its mods after it.
	const implicits = lines.findIndex((line) => /^Implicits:/.test(line));
	const mods = lines
		.slice(Math.max(bodyStart, implicits + 1))
		.filter(
			(line) => !METADATA_LINE_RE.test(line) && !SEPARATOR_LINE_RE.test(line),
		)
		.map((line) => line.replace(/^(\{[^}]*\})+/, "").trim())
		.filter((line) => !ITEM_STATE_LINES.has(line));
	return { base, mods };
}

/** R-31 rule 4: same label as the report's `formatItemChange`. */
const GUIDE_VERSION_SUFFIX = " (guide's version)";

function compactItemSide(side: unknown): CompactItemSide | null | undefined {
	if (side === undefined) return undefined;
	if (side === null) return null;
	if (isItemSide(side)) {
		return { name: side.name, base: parseItemText(side.text).base };
	}
	return undefined;
}

function unitIdLabel(unit: SummarizableUnit): string {
	if (unit.slot !== undefined && unit.slot !== "") return unit.slot;
	if (unit.name !== undefined && unit.name !== "") return unit.name;
	if (unit.target !== undefined && unit.target !== null) {
		return String(unit.target);
	}
	if (unit.nodeId !== undefined) return String(unit.nodeId);
	if (typeof unit.key === "string" && unit.key !== "") return unit.key;
	return "";
}

type UnitCompaction = {
	omitNotEvalNote: boolean;
	omitRedundantName: boolean;
	omitOtherReason: boolean;
	omitRedundantRowKey: boolean;
	omitRedundantKind: boolean;
};

const COMPACTION_LEVELS: readonly UnitCompaction[] = [
	{
		omitNotEvalNote: false,
		omitRedundantName: false,
		omitOtherReason: false,
		omitRedundantRowKey: false,
		omitRedundantKind: false,
	},
	{
		omitNotEvalNote: true,
		omitRedundantName: false,
		omitOtherReason: false,
		omitRedundantRowKey: false,
		omitRedundantKind: false,
	},
	{
		omitNotEvalNote: true,
		omitRedundantName: true,
		omitOtherReason: false,
		omitRedundantRowKey: false,
		omitRedundantKind: false,
	},
	{
		omitNotEvalNote: true,
		omitRedundantName: true,
		omitOtherReason: true,
		omitRedundantRowKey: false,
		omitRedundantKind: false,
	},
	{
		omitNotEvalNote: true,
		omitRedundantName: true,
		omitOtherReason: true,
		omitRedundantRowKey: true,
		omitRedundantKind: false,
	},
	{
		omitNotEvalNote: true,
		omitRedundantName: true,
		omitOtherReason: true,
		omitRedundantRowKey: true,
		omitRedundantKind: true,
	},
];

function buildSetKeyMap(
	units: readonly SummarizableUnit[],
): Map<string, string> {
	const aliases = new Map<string, string>();
	const counts = new Map<string, number>();
	for (const unit of units) {
		const raw = unit.setKey;
		if (!raw || aliases.has(raw)) continue;
		const parts = raw.split(":");
		if (parts.length <= 2 && raw.length <= 32) {
			aliases.set(raw, raw);
			continue;
		}
		const base =
			parts.length >= 2 ? `${parts[0]}:${parts[1]}` : raw.slice(0, 24);
		const count = (counts.get(base) ?? 0) + 1;
		counts.set(base, count);
		aliases.set(raw, count === 1 ? base : `${base}#${count}`);
	}
	return aliases;
}

function copyMeasurementFields(
	compact: CompactUnit,
	unit: SummarizableUnit,
	setKeys: ReadonlyMap<string, string>,
	opts: UnitCompaction,
	isPartialGuide: boolean,
	dpsNotMeasured: boolean,
): void {
	if (
		unit.reason !== undefined &&
		!(
			opts.omitOtherReason &&
			unit.measuredBy === "none" &&
			unit.reason === "other"
		)
	) {
		compact.reason = unit.reason;
	}
	if (
		unit.note !== undefined &&
		!(
			opts.omitNotEvalNote &&
			unit.measuredBy === "none" &&
			unit.note === "not evaluated"
		)
	) {
		compact.note = unit.note;
	}
	if (
		unit.rowKeys !== undefined &&
		!(
			opts.omitRedundantRowKey &&
			unit.rowKeys.length === 1 &&
			unit.rowKeys[0] === compact.id
		)
	) {
		compact.rowKeys = unit.rowKeys;
	}
	const omitEhp =
		unit.ehpNotMeasured === true &&
		(isPartialGuide || unit.ehpNotMeasuredSet === undefined);
	if (unit.dpsPct !== undefined && !dpsNotMeasured)
		compact.dpsPct = round1(unit.dpsPct);
	if (unit.ehpPct !== undefined && !omitEhp) {
		compact.ehpPct = round1(unit.ehpPct);
	}
	if (unit.ehpNotMeasured !== undefined) {
		compact.ehpNotMeasured = unit.ehpNotMeasured;
		if (!isPartialGuide && unit.ehpNotMeasuredSet !== undefined) {
			compact.ehpNotMeasuredSet = unit.ehpNotMeasuredSet;
		}
	}
	if (unit.overGuideLimit) compact.overGuideLimit = true;
	if (unit.flags && unit.flags.length > 0) {
		compact.flags = [...unit.flags];
	}
	if (unit.usableNow) {
		const { level, corruptLevel, dpsPct, ehpPct } = unit.usableNow;
		compact.usableNow = {
			level,
			...(corruptLevel ? { corruptLevel } : {}),
			...(dpsNotMeasured ? {} : { dpsPct: round1(dpsPct) }),
			ehpPct: round1(ehpPct),
		};
	}
	if (unit.setKey !== undefined) {
		compact.setKey = setKeys.get(unit.setKey) ?? unit.setKey;
	}
	if (unit.outsideMetric !== undefined) {
		compact.outsideMetric = unit.outsideMetric;
	}
	if (unit.mainSkillChange !== undefined) {
		compact.mainSkillChange = unit.mainSkillChange;
	}
	if (unit.offHandNeeds) compact.offHandNeeds = unit.offHandNeeds;
}

function isRedundantName(id: string, kind: string, name: string): boolean {
	const prefix = `${kind}:${name}`;
	return id === prefix || id.startsWith(`${prefix}#`);
}

function copyItemSides(compact: CompactUnit, unit: SummarizableUnit): void {
	if (unit.kind !== "item" && unit.kind !== "jewel") return;
	if (unit.guide !== undefined) {
		compact.guide = compactItemSide(unit.guide) ?? null;
	}
	if (unit.kind === "jewel" && !unit.user && unit.place?.replaces) {
		compact.replaces = unit.place.replaces;
	} else if (unit.user !== undefined) {
		compact.user = compactItemSide(unit.user) ?? null;
	}
	if (
		compact.guide &&
		compact.user &&
		compact.guide.name === compact.user.name
	) {
		compact.guide = {
			...compact.guide,
			name: `${compact.guide.name}${GUIDE_VERSION_SUFFIX}`,
		};
	}
}

function copyChoiceSides(compact: CompactUnit, unit: SummarizableUnit): void {
	if (unit.kind !== "passive-choice") return;
	const { guide, user } = unit as { guide: ChoiceOption; user: ChoiceOption };
	compact.choice = { guide: guide.name, user: user.name };
}

function copyToggleSides(compact: CompactUnit, unit: SummarizableUnit): void {
	if (unit.op !== "toggle") return;
	if (unit.kind === "support") {
		const { guide, user } = unit as { guide: GemFact; user: GemFact };
		compact.gem = { guide: gemSideName(guide), user: gemSideName(user) };
	}
	if (unit.kind === "skill-group") {
		const { guide, user } = unit as {
			guide: SkillGroupFact;
			user: SkillGroupFact;
		};
		const name = unit.name || "unnamed";
		compact.gem = {
			guide: groupSideName(name, guide),
			user: groupSideName(name, user),
		};
	}
}

function toCompactUnit(
	id: string,
	unit: SummarizableUnit,
	setKeys: ReadonlyMap<string, string>,
	opts: UnitCompaction,
	isPartialGuide: boolean,
	dpsNotMeasured = false,
): CompactUnit {
	const compact: CompactUnit = { id };
	if (unit.measuredBy !== "none") compact.measuredBy = unit.measuredBy;
	if (!(opts.omitRedundantKind && id.startsWith(`${unit.kind}:`))) {
		compact.kind = unit.kind;
	}
	if (unit.op !== undefined) compact.op = unit.op;
	if (unit.slot !== undefined && !unit.unplaced) compact.slot = unit.slot;
	const guideSlot = unit.unplaced ? unit.slot : unit.guideSlot;
	if (guideSlot !== undefined) compact.guideSlot = guideSlot;
	if (unit.guideNodeId !== undefined) compact.guideSocket = unit.guideNodeId;
	if (
		unit.name !== undefined &&
		!(opts.omitRedundantName && isRedundantName(id, unit.kind, unit.name))
	) {
		compact.name = unit.name;
	}
	if (unit.notable !== undefined) compact.notable = unit.notable;
	if (unit.target !== undefined) compact.target = unit.target;
	copyItemSides(compact, unit);
	copyChoiceSides(compact, unit);
	copyToggleSides(compact, unit);
	copyMeasurementFields(
		compact,
		unit,
		setKeys,
		opts,
		isPartialGuide,
		dpsNotMeasured,
	);
	return compact;
}

function buildCompactUnits(
	units: readonly SummarizableUnit[],
	setKeys: ReadonlyMap<string, string>,
	opts: UnitCompaction,
	isPartialGuide: boolean,
	dpsNotMeasured = false,
): CompactUnit[] {
	const counts = new Map<string, number>();
	return units.map((unit) => {
		const baseId = `${unit.kind}:${unitIdLabel(unit)}`;
		const count = (counts.get(baseId) ?? 0) + 1;
		counts.set(baseId, count);
		const id = count === 1 ? baseId : `${baseId}#${count}`;
		return toCompactUnit(
			id,
			unit,
			setKeys,
			opts,
			isPartialGuide,
			dpsNotMeasured,
		);
	});
}

/** A tree unit that would say nothing but that a passive with no name was not measured. */
function isUnnamedPassive(unit: SummarizableUnit): boolean {
	return (
		unit.kind === "tree" &&
		unit.measuredBy === "none" &&
		unit.target === null &&
		!unit.name &&
		!unit.rowKeys?.length
	);
}

/** One count per side and note; a passive that two units share counts once. */
function unnamedPassivesOf(
	units: readonly SummarizableUnit[],
): UnnamedPassives[] {
	const groups = new Map<
		string,
		{ entry: Omit<UnnamedPassives, "passives">; ids: Set<string> }
	>();
	units.filter(isUnnamedPassive).forEach((unit, i) => {
		const { op, note } = unit;
		const reason = unit.reason === "other" ? undefined : unit.reason;
		const entry = { op, reason, note };
		const key = JSON.stringify(entry);
		const group = groups.get(key) ?? { entry, ids: new Set() };
		groups.set(key, group);
		const ids = unit.nodes?.length ? unit.nodes.map(String) : [`unit ${i}`];
		for (const id of ids) group.ids.add(id);
	});
	return [...groups.values()].map(({ entry, ids }) => ({
		op: entry.op,
		passives: ids.size,
		reason: entry.reason,
		note: entry.note,
	}));
}

function subtractMods(
	source: readonly string[],
	other: readonly string[],
): string[] {
	const counts = new Map<string, number>();
	for (const line of other) {
		counts.set(line, (counts.get(line) ?? 0) + 1);
	}
	const diff: string[] = [];
	for (const line of source) {
		const remaining = counts.get(line) ?? 0;
		if (remaining > 0) {
			counts.set(line, remaining - 1);
		} else {
			diff.push(line);
		}
	}
	return diff;
}

type SlotModCandidate = {
	slot: string;
	impact: number;
	diff: ItemModDiff;
};

function slotRowImpact(
	unit: SummarizableUnit,
	slot: string,
	rowImpactByKey: Map<string, number>,
): number {
	let best = Number.NEGATIVE_INFINITY;
	if (unit.rowKeys) {
		for (const key of unit.rowKeys) {
			const val = rowImpactByKey.get(key);
			if (val !== undefined && val > best) best = val;
		}
	}
	if (best === Number.NEGATIVE_INFINITY) {
		const fallback = rowImpactByKey.get(`slot:${slot}`);
		if (fallback !== undefined) best = fallback;
	}
	return best;
}

function buildSlotModCandidates(
	units: readonly SummarizableUnit[],
	rowImpactByKey: Map<string, number>,
): SlotModCandidate[] {
	const candidates: SlotModCandidate[] = [];
	for (const unit of units) {
		if (unit.kind !== "item" || !unit.slot || unit.unplaced || unit.place)
			continue;
		// R-32b/R-32e: a not-measured guide slot (skipped `.build` item, unique named only) has no
		// guide mods to compare; listing them would present the guide slot as empty.
		if (unit.measuredBy === "none" && unit.reason === "partial-guide") continue;
		const guideMods = isItemSide(unit.guide)
			? parseItemText(unit.guide.text).mods
			: [];
		const userMods = isItemSide(unit.user)
			? parseItemText(unit.user.text).mods
			: [];
		const guideOnly = subtractMods(guideMods, userMods);
		const userOnly = subtractMods(userMods, guideMods);
		if (guideOnly.length === 0 && userOnly.length === 0) continue;
		candidates.push({
			slot: unit.slot,
			impact: slotRowImpact(unit, unit.slot, rowImpactByKey),
			diff: itemModDiff(guideOnly, userOnly),
		});
	}
	candidates.sort((a, b) => b.impact - a.impact || byteCompare(a.slot, b.slot));
	return candidates;
}

function swapSlotRows(report: SummarizableReport): {
	isSwapRow: (r: Row) => boolean;
	unrankedRows: { key: string; reason: "swap-slot" }[];
} {
	const mainSkillInSet3 = report.basis?.mainSkillWeaponSet === 3;
	const isSwapRow = (r: Row): boolean =>
		isSwapSlotRowKey(r.key, report.weaponSetMapping, mainSkillInSet3);
	const unrankedRows = unrankedSwapSlotRows(
		report.rows,
		report.weaponSetMapping,
		mainSkillInSet3,
	);
	return { isSwapRow, unrankedRows };
}

/** R-20: the unrecognised warning (same wording as report.md) and lists; empty when nothing is flagged. */
function unrecognisedFieldsOf(report: SummarizableReport): {
	unrecognisedWarning?: string;
	unrecognised?: UnrecognisedReport;
} {
	const text = unrecognisedWarning(report.unrecognised);
	return text !== undefined && report.unrecognised
		? { unrecognisedWarning: text, unrecognised: report.unrecognised }
		: {};
}

/** R-35: the unallocated-passives warnings (same wording as report.md) and lists; empty when none. */
function unallocatedFieldsOf(
	report: SummarizableReport,
	max?: number,
): {
	unallocatedWarnings?: string[];
	unallocatedPassives?: UnallocatedPassivesReport;
} {
	const all = report.unallocatedPassives;
	const lines = unallocatedWarnings(all, max);
	return lines.length > 0 && all
		? {
				unallocatedWarnings: lines,
				unallocatedPassives: {
					guide: all.guide.slice(0, max),
					user: all.user.slice(0, max),
				},
			}
		: {};
}

/** Unallocated passives named per side when the whole lists do not fit the budget. */
const UNALLOCATED_CAP = 20;

/** Passives beyond the cap, over both sides. */
function unallocatedOverCap(report: SummarizableReport): number {
	const over = (xs?: readonly unknown[]) =>
		Math.max(0, (xs?.length ?? 0) - UNALLOCATED_CAP);
	return (
		over(report.unallocatedPassives?.guide) +
		over(report.unallocatedPassives?.user)
	);
}

type CleanFacts = Omit<RankedFacts, "flagLabels"> & {
	/** The words of each entry of `flags`, in its order. */
	flagWords: readonly string[];
};

/** The report's entries with their build text cleaned like the comparison's, so that their keys still match (R-12-text). */
function cleanFacts(ranked: readonly RankedFacts[]): CleanFacts[] {
	return ranked.map(({ flagLabels, ...entry }) =>
		cleanBuildText({
			...entry,
			flagWords: entry.flags.map((f) => flagLabels?.[f] ?? f),
		}),
	);
}

/** The flags the report prints on a Compare row and the comparison does not hold, in words. */
function reportFlags(
	entry: CleanFacts | undefined,
	own: readonly string[],
): string[] {
	return (entry?.flags ?? []).flatMap((f, i) =>
		f === "illegal" || own.includes(f) ? [] : [entry?.flagWords[i] ?? f],
	);
}

/** One row per `loop:` key of the headline lists, so that every key there has its numbers and its units. */
function loopRowsOf(
	ranked: readonly CleanFacts[],
	headlines: Omit<Headlines, "cardNotes"> | undefined,
	units: readonly CompactUnit[],
	dpsNotMeasured: boolean,
): LoopRow[] {
	const keys = new Set(Object.values(headlines ?? {}).flat());
	return ranked
		.filter((e) => e.source === "loop" && keys.has(e.key))
		.map((e) => ({
			key: e.key,
			name: e.name,
			...(dpsNotMeasured ? {} : { dpsPct: round1(e.dpsPercent) }),
			...(e.ehpNotMeasured
				? { ehpNotMeasured: true as const }
				: { ehpPct: round1(e.ehpPercent) }),
			...(e.verdict ? { verdict: e.verdict } : {}),
			...(e.uncounted ? { notCounted: notCounted(e) } : {}),
			units: (e.unitIndexes ?? []).flatMap((i) => units[i]?.id ?? []),
		}));
}

/** The rows of passives the player cannot take as they are (R-08-path), unless a path they can take goes through them. */
function untakeableRows(units: readonly SummarizableUnit[]): Set<string> {
	const added = units.filter((u) => u.kind === "tree" && u.op === "add");
	const keysOf = (list: readonly SummarizableUnit[]) =>
		list.flatMap((u) => (u.nodes ?? []).map((id) => `node:${id}`));
	const open = new Set(keysOf(added.filter((u) => !u.apart)));
	return new Set(
		keysOf(added.filter((u) => u.apart)).filter((k) => !open.has(k)),
	);
}

/**
 * Formats a CompareReport and its full-report path into fixed-schema compact JSON
 * of at most 32,000 chars, whatever the size of the report. Step 6 (itemMods) fills what steps 1-5
 * leave, by descending row impact, with the units in a shorter form if that leaves room for more
 * slots; when steps 1-5 alone are over the budget, `giveWay` shortens them.
 * Every string that comes from a build is capped and on one line, and its lists end where real
 * builds end (R-12-text).
 */
export function summarize(
	fullReport: SummarizableReport,
	path: string,
	budgetOrOptions: number | SummarizeOptions = SUMMARY_BUDGET,
): string {
	const options: SummarizeOptions =
		typeof budgetOrOptions === "number"
			? { budget: budgetOrOptions }
			: budgetOrOptions;
	const budget = options.budget ?? SUMMARY_BUDGET;
	const whole = cleanBuildText(fullReport);
	const sets = whole.basis?.guideSets;
	const report =
		whole.basis && sets
			? {
					...whole,
					basis: { ...whole.basis, guideSets: listedGuideSets(sets) },
				}
			: whole;
	const versionWarnings =
		options.versionWarnings && options.versionWarnings.length > 0
			? options.versionWarnings.map((w) => cleanText(w, WARNING_MAX))
			: undefined;

	const ranked = cleanFacts(options.ranked ?? []);
	const spiritWarnings = options.spiritWarnings?.map((w) =>
		cleanText(w, WARNING_MAX),
	);
	const headlines: Omit<Headlines, "cardNotes"> | undefined =
		options.headlines && {
			top: options.headlines.top.map(cleanKey),
			keepYours: options.headlines.keepYours.map(cleanKey),
			...(options.headlines.noVerdict
				? { noVerdict: options.headlines.noVerdict.map(cleanKey) }
				: {}),
			configChecks: options.headlines.configChecks.map(cleanKey),
		};

	// Step 2: every nonzero row, rounded to 1 decimal, sorted by descending max(dpsPct, ehpPct), ties by key.
	// Swap-slot rows are misattributed by Compare: not ranked, listed in unrankedRows.
	const isPartialGuide = report.basis?.guideSource === "build-file";
	const dpsNotMeasured = report.dpsStat === "none";
	const { isSwapRow, unrankedRows } = swapSlotRows(report);
	const rankedRows = new Map(
		ranked.filter((e) => e.source === "compare").map((e) => [e.key, e]),
	);
	const ownFlags = new Map<string, readonly string[]>();
	const untakeable = untakeableRows(report.units);
	const rows: SummaryRow[] = report.rows
		.filter(
			(r) =>
				!r.zero &&
				!r.locked &&
				!r.partialGuideExcluded &&
				!isSwapRow(r) &&
				!untakeable.has(r.key),
		)
		.map((r) => {
			const ehpNotMeasured =
				r.ehpNotMeasured || (isPartialGuide && r.key.startsWith("slot:"));
			const flags = r.flags ? [...r.flags] : [];
			if (
				isPartialGuide &&
				r.key.startsWith("slot:Weapon ") &&
				!flags.includes("partial-guide-understated")
			) {
				flags.push("partial-guide-understated");
			}
			const entry = rankedRows.get(r.key);
			if (flags.length > 0) ownFlags.set(r.key, [...flags]);
			flags.push(...reportFlags(entry, flags));
			const grantedBy = granterText(r);
			return {
				key: r.key,
				name: rowDisplayName(r),
				category: r.category,
				...(!dpsNotMeasured ? { dpsPct: round1(r.dpsPercent) } : {}),
				...(!ehpNotMeasured ? { ehpPct: round1(r.ehpPercent) } : {}),
				...(r.illegal ? { illegal: true as const } : {}),
				...(ehpNotMeasured ? { ehpNotMeasured: true as const } : {}),
				...(flags.length > 0 ? { flags } : {}),
				...(grantedBy ? { grantedBy } : {}),
				...(entry?.condition ? { condition: entry.condition.verdict } : {}),
				...(entry?.uncounted ? { notCounted: notCounted(entry) } : {}),
			};
		})
		.sort((a, b) => rowImpact(b) - rowImpact(a) || byteCompare(a.key, b.key));

	// Step 3: zeroRows keys only (in report order).
	const zeroRows: string[] = report.rows
		.filter(
			(r) =>
				r.zero &&
				!r.locked &&
				!r.partialGuideExcluded &&
				!untakeable.has(r.key),
		)
		.map((r) => r.key);

	// Step 4: config entries with same: false.
	const config = report.config.filter((c) => !c.same);

	// Step 5: compact units with unique deterministic ids and shortened setKeys.
	const setKeys = buildSetKeyMap(report.units);

	// Step 6 candidates: differing item mods per slot, ordered by descending row impact.
	const rowImpactByKey = new Map<string, number>();
	for (const r of rows) {
		rowImpactByKey.set(r.key, rowImpact(r));
	}
	for (const key of zeroRows) {
		if (!rowImpactByKey.has(key)) rowImpactByKey.set(key, 0);
	}
	const slotCandidates = buildSlotModCandidates(report.units, rowImpactByKey);

	// The words are the tool's and Path of Building's; the cap is for a card with many conditions.
	const cardNotes = Object.entries(options.headlines?.cardNotes ?? {}).map(
		([key, notes]) => [cleanKey(key), notes.map((n) => cleanText(n, LINE_MAX))],
	);
	const cardNotesField: Pick<Headlines, "cardNotes"> =
		cardNotes.length > 0 ? { cardNotes: Object.fromEntries(cardNotes) } : {};
	const unrankedField = unrankedRows.length > 0 ? { unrankedRows } : {};
	const unrecognisedFields = unrecognisedFieldsOf(report);
	let unallocatedFields = unallocatedFieldsOf(report);
	let droppedPassives = 0;
	const lostQuest = lostQuestWarnings(report.lostQuestRewards);
	const lostQuestField =
		lostQuest.length > 0 ? { lostQuestWarnings: lostQuest } : {};
	const spiritField = spiritWarnings?.length ? { spiritWarnings } : {};
	const dealsNo = dealsNoWarning(report.mainSkill, report);
	const same = sameBuildNotice(report);
	const sameField = same !== undefined ? { sameBuild: same } : {};
	const failedFields = failedChangesFields(report.failedChanges);
	const dealsNoField = dealsNo !== undefined ? { dealsNoWarning: dealsNo } : {};
	const basicAttack = defaultAttackWarning(report, "mcp");
	const otherSkill = mainSkillNoticeText(report, "mcp");
	const choice = mainSkillChoiceLine(report);
	const infiniteDps = dpsStatWarning(report);
	const statNote = dpsStatNote(report);
	const ailments = dpsAilmentsNote(report);
	const dpsStatFields = {
		...(otherSkill !== undefined ? { mainSkillNotice: otherSkill } : {}),
		...(choice !== undefined ? { mainSkillChoice: choice } : {}),
		...(basicAttack !== undefined ? { defaultAttackWarning: basicAttack } : {}),
		...(infiniteDps !== undefined ? { dpsStatWarning: infiniteDps } : {}),
		...(statNote !== undefined ? { dpsStatNote: statNote } : {}),
		...(ailments !== undefined ? { dpsIncludes: ailments } : {}),
	};
	const ratios = whole.basis
		? plainSummaryOf({ ...whole, basis: whole.basis })
		: undefined;
	const stageText = stageWarning(whole) ?? levelGapWarning(whole, ratios);
	const tiny = tinyDpsWarning(whole, ratios);
	const stageField = {
		...(stageText ? { levelStageWarning: stageText } : {}),
		...(tiny ? { tinyDpsWarning: tiny } : {}),
	};
	const autoLevel = autoLevelWarning(report);
	const autoLevelField =
		autoLevel !== undefined ? { autoLevelWarning: autoLevel } : {};
	const statSetText = statSetWarning(report.statSetReview);
	const statSetField = statSetText ? { statSetWarning: statSetText } : {};
	const mappingNote = weaponSetMappingNote(report.weaponSetMapping);
	const weaponSetNote =
		mappingNote !== undefined ? { weaponSetNote: mappingNote } : {};
	const partialGuideFields =
		report.basis?.guideSource === "build-file"
			? {
					partialGuideNote:
						"Partial guide: built from a game .build file; guide totals and unsupported categories are not measured.",
					...(report.partialGuide ? { partialGuide: report.partialGuide } : {}),
				}
			: {};

	const mainSkill = isPartialGuide
		? {
				guide: stripGuideMainSkillTotals(report.mainSkill.guide),
				user: report.mainSkill.user,
			}
		: report.mainSkill;
	const profiles =
		report.profiles !== undefined
			? isPartialGuide
				? stripGuideProfiles(report.profiles)
				: report.profiles
			: undefined;

	const unnamedPassives = unnamedPassivesOf(report.units);
	const unnamedField = unnamedPassives.length > 0 ? { unnamedPassives } : {};

	// Step 1 + steps 2-5 base payload. `units` has one entry per unit of the report.
	const fieldsWith = (
		units: CompactUnit[],
		itemMods: Record<string, ItemModDiff>,
		droppedItemModSlots: number,
	) => {
		const loopRows = loopRowsOf(ranked, headlines, units, dpsNotMeasured);
		return {
			...(report.basis !== undefined ? { basis: report.basis } : {}),
			...(profiles !== undefined ? { profiles } : {}),
			dpsStat: report.dpsStat,
			...(dpsNotMeasured
				? { dpsNote: "DPS not measured: rows and units rank by EHP only." }
				: report.dpsStat === "AverageDamage"
					? {
							dpsNote:
								"Average hit (AverageDamage, damage per use; attack speed not counted): dpsPct fields measure per-hit damage.",
						}
					: {}),
			weaponSetMapping: report.weaponSetMapping,
			...weaponSetNote,
			mainSkill,
			dpsComparable: report.dpsComparable,
			...headlines,
			...cardNotesField,
			unmappedRows: report.unmappedRows,
			path,
			...(options.mdPath !== undefined ? { mdPath: options.mdPath } : {}),
			...(options.htmlPath !== undefined ? { htmlPath: options.htmlPath } : {}),
			...(options.notice !== undefined ? { notice: options.notice } : {}),
			...(options.limitsNote !== undefined
				? { limitsNote: options.limitsNote }
				: {}),
			...(versionWarnings !== undefined ? { versionWarnings } : {}),
			...stageField,
			...autoLevelField,
			...unrecognisedFields,
			...unallocatedFields,
			...lostQuestField,
			...failedFields,
			...statSetField,
			...sameField,
			...dealsNoField,
			...dpsStatFields,
			...spiritField,
			...partialGuideFields,
			rows,
			...(loopRows.length > 0 ? { loopRows } : {}),
			...unrankedField,
			zeroRows,
			config,
			units: units.filter((_, i) => {
				const unit = report.units[i];
				return !unit || !isUnnamedPassive(unit);
			}),
			...unnamedField,
			itemMods,
			dropped: {
				itemModSlots: droppedItemModSlots,
				...(droppedPassives > 0
					? { unallocatedPassives: droppedPassives }
					: {}),
			} satisfies DroppedCounts,
		};
	};
	const renderWithUnits = (...args: Parameters<typeof fieldsWith>): string =>
		JSON.stringify(fieldsWith(...args));

	/** The summary with the item slots that fit; undefined when it is over the budget without any. */
	const filledWith = (
		units: CompactUnit[],
	): { text: string; slots: number } | undefined => {
		let text = renderWithUnits(units, {}, slotCandidates.length);
		if (text.length > budget) return undefined;
		const kept: Record<string, ItemModDiff> = {};
		let slots = 0;
		for (const { slot, diff } of slotCandidates) {
			kept[slot] = diff;
			const next = renderWithUnits(
				units,
				kept,
				slotCandidates.length - (slots + 1),
			);
			if (next.length > budget) break;
			text = next;
			slots++;
		}
		return { text, slots };
	};

	// The longest form of the units that leaves the most item slots in.
	let units: CompactUnit[] = [];
	let best: ReturnType<typeof filledWith>;
	for (const level of COMPACTION_LEVELS) {
		units = buildCompactUnits(
			report.units,
			setKeys,
			level,
			isPartialGuide,
			dpsNotMeasured,
		);
		const filled = filledWith(units);
		if (filled && filled.slots > (best?.slots ?? -1)) best = filled;
		if (best?.slots === slotCandidates.length) break;
	}
	const overCap = unallocatedOverCap(report);
	if (best === undefined && overCap > 0) {
		unallocatedFields = unallocatedFieldsOf(report, UNALLOCATED_CAP);
		droppedPassives = overCap;
		best = filledWith(units);
	}
	if (best !== undefined) return best.text;

	return giveWay(fieldsWith(units, {}, slotCandidates.length), budget, {
		headlines: new Set(Object.values(headlines ?? {}).flat()),
		ownFlags,
		impact: new Map(
			report.rows.map((r) => [
				r.key,
				Math.max(
					Math.abs(r.dpsPercent),
					r.ehpNotMeasured ? 0 : Math.abs(r.ehpPercent),
				),
			]),
		),
	});
}
