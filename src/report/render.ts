/** R-11a + R-14: pure JSON + Markdown report renderer. */
import {
	isMainSkillChangeFlag,
	mainSkillChangeFlag,
	offHandLeavesFlag,
} from "../compare/main-skill-change.ts";
import {
	stripGuideMainSkillTotals,
	stripGuideProfiles,
} from "../compare/partial-guide.ts";
import { compareRowsByAbsImpact } from "../compare/row-order.ts";
import { guideSkillFlag, isSwapSlotRowKey } from "../compare/rows.ts";
import type {
	BuildSpirit,
	BuildTreeSummary,
	ClassifiedUnit,
	CompareProfiles,
	CompareReport,
	ConfigBasisEntry,
	DpsStat,
	GuideSetsBasis,
	MainSkill,
	Row,
	SpiritGroup,
	StageReview,
	StatSetReview,
	Usable,
} from "../compare/types.ts";
import type { RuleRow } from "../config/evaluate.ts";
import type { ConfigValue } from "../diff/config-types.ts";
import { withWeaponSet } from "../diff/node-labels.ts";
import { OVER_GUIDE_LIMIT_NOTE } from "../diff/placement.ts";
import {
	gemSideName,
	groupSideName,
	isGroupOn,
	type SupportUnit,
} from "../diff/skills.ts";
import {
	type WeaponSetMapping,
	weaponSetMappingNote,
} from "../diff/weaponsets.ts";
import {
	GUIDE_SET_KINDS,
	GUIDE_SET_META,
	linkedStages,
	plainTitle,
	stageNameOf,
} from "../guide-sets.ts";
import {
	HELP_LINE,
	loadToolInfo,
	type ToolInfo,
	toolFooter,
	type VersionCheck,
} from "../version.ts";
import { autoLevelWarning } from "./auto-level.ts";
import { cardNotes } from "./card-checks.ts";
import {
	type ConditionNote,
	conditionNote,
	isZeroDisplayedDelta,
	uncountedConditions,
	uncountedText,
} from "./conditions.ts";
import { dealsNoWarning } from "./deals-no.ts";
import { defaultAttackWarning, noDpsInCode } from "./default-attack.ts";
import {
	ailmentsAtLimit,
	ailmentsInDps,
	dpsAilmentsNote,
	dpsStatNote,
	dpsStatWarning,
} from "./dps-stat.ts";
import { failedChangesWarning } from "./failed-changes.ts";
import { granterText } from "./granted.ts";
import { sameBuildNotice } from "./identical.ts";
import { lostQuestWarnings, overSpirit } from "./lost-quest-rewards.ts";
import {
	type MainSkillPick,
	mainSkillChoiceLine,
	mainSkillNoticeText,
} from "./main-skill-choice.ts";
import {
	configLabel,
	configValueText,
	type ReaderNames,
	readerNames,
} from "./names.ts";
import {
	mergeContainedPaths,
	notConnectedText,
	pathCostRemark,
	pathPartRows,
	pathTitle,
	sameSocketRemarks,
	sharedPointRemarks,
} from "./path-cards.ts";
import { newPathPoints, pathPointsNote, pointsCell } from "./path-points.ts";
import {
	itemPlace,
	jewelPlace,
	placedCharmName,
	placeNote,
	replacedJewel,
	sameJewelNotes,
} from "./place-label.ts";
import { presetName } from "./preset-name.ts";
import { markOneOf, rowVerdictText, tableGroups } from "./row-verdict.ts";
import { levelGapWarning, tinyDpsWarning } from "./scale-warnings.ts";
import { stageWarning } from "./stage-warning.ts";
import { statSetWarning } from "./stat-set.ts";
import {
	buildEntryDetail,
	combinedMeasurement,
	isJewelSet,
	parseConfigRowName,
	rowDisplayName,
	rowUnits,
	type TopDetail,
} from "./top-detail.ts";
import {
	allocModeLabel,
	displayRowKey,
	type NodeNames,
	socketNodeNames,
	treeUnitLabel,
	weaponSetNodeLabel,
} from "./tree-label.ts";
import { unallocatedWarnings } from "./unallocated.ts";
import {
	noVerdictText,
	type Unread,
	uncountedNote,
	unreadLines,
} from "./uncounted.ts";
import { unrecognisedWarning } from "./unrecognised.ts";
import {
	attachUsable,
	betterButUnusable,
	cardFlags,
	cardOrder,
	needsNote,
	notYetLines,
	usableRemarks,
} from "./usable-cards.ts";
import {
	findWholeChanges,
	markWholeChanges,
	tellPieces,
} from "./whole-change.ts";

export const GGG_NOTICE =
	"This product isn't affiliated with or endorsed by Grinding Gear Games in any way.";

export const REPORT_LIMITS: string[] = [
	"Life, mana and energy shield leech are not measured.",
	"Regeneration (life, mana and energy shield regen) is not measured.",
	"Movement speed is not measured.",
	"Damage is measured for the main skill only, as Path of Building's sidebar shows it; other skills, including triggered and item-granted ones, are not counted, so a change that only affects them reads +0.0 %.",
	"Skills, Spirit effects or situational mechanics that the pinned Path of Building 2 engine does not model, or evaluates as 0, are not reflected in the numbers.",
];

const TOP_COUNT = 3;

/** R-11-verdict: what the user should do about one ranked difference. */
export type Verdict =
	| "quest-unset"
	| "check-config"
	| "unclear"
	/** R-10d: set after `verdictOf`, on a card that would be "adopt" or "try" */
	| "depends"
	| "adopt"
	/** R-17s: a gain from a support the guide uses on another skill; listed with the `adopt` entries. */
	| "try"
	| "keep-yours"
	/** R-11m: would be "keep-yours", but Path of Building leaves out a line of the guide's that could turn it. */
	| "not-counted";

const UNCLEAR_FLAGS: readonly string[] = [
	"illegal",
	"ambiguous",
	"ambiguous-replacement",
];

type VerdictInput = Pick<
	RankedDifference,
	| "key"
	| "dpsPercent"
	| "ehpPercent"
	| "flags"
	| "ehpNotMeasured"
	| "ehpNotMeasuredSet"
	| "mergedInto"
	| "guideSkill"
	| "unread"
> & { quest?: "guide-sets" | "guide-unset" } & Usable;

/** R-11-verdict: config rows are settings; illegal/ambiguous or tied rows, and a gain that changes the main skill, are unclear; else the dominant metric decides. */
export function verdictOf(entry: VerdictInput): Verdict {
	if (entry.quest === "guide-unset") return "quest-unset";
	if (entry.key.startsWith("config:") && entry.quest !== "guide-sets")
		return "check-config";
	if (entry.flags.some((f) => UNCLEAR_FLAGS.includes(f))) return "unclear";
	const metric = dominantMetric(entry);
	if (metric === undefined) return "unclear";
	const dominant = metric === "dps" ? entry.dpsPercent : entry.ehpPercent;
	if (dominant <= 0)
		return entry.unread?.deciding.length ? "not-counted" : "keep-yours";
	// R-08-granted item 4: a gain measured on another skill is no advice to give up the main one.
	if (entry.flags.some(isMainSkillChangeFlag)) return "unclear";
	return entry.guideSkill === undefined ? "adopt" : "try";
}

/** The bigger of an entry's two changes, the one its verdict follows; undefined on a tie. */
function dominantMetric(
	entry: Pick<
		VerdictInput,
		"dpsPercent" | "ehpPercent" | "ehpNotMeasured" | "ehpNotMeasuredSet"
	>,
): "dps" | "ehp" | undefined {
	const d = dpsNotMeasured ? 0 : Math.abs(entry.dpsPercent);
	const h =
		entry.ehpNotMeasured && entry.ehpNotMeasuredSet === undefined
			? 0
			: Math.abs(entry.ehpPercent);
	return d === h ? undefined : d > h ? "dps" : "ehp";
}

/**
 * R-11-verdict: first 3 adopt or try (R-11-usable: the ones the user can make now first), first 3 keep-yours, every
 * check-config, in the given order, never backfilled. R-11m: `noVerdict` is the not-counted entries that would have
 * been one of the keep-yours cards.
 */
export function selectHeadlines<T extends VerdictInput>(
	ranked: readonly T[],
): {
	top: T[];
	keepYours: T[];
	noVerdict: T[];
	configChecks: T[];
	notYet: T[];
} {
	const adopt: T[] = [];
	const keepYours: T[] = [];
	const noVerdict: T[] = [];
	const configChecks: T[] = [];
	for (const entry of ranked) {
		const v = verdictOf(entry);
		// R-11-top-merge: a duplicate of a support gem already carded in another group takes no card.
		if (entry.mergedInto !== undefined && v !== "check-config") continue;
		if (v === "adopt" || v === "try") adopt.push(entry);
		else if (v === "keep-yours" && keepYours.length < TOP_COUNT)
			keepYours.push(entry);
		else if (v === "not-counted" && keepYours.length < TOP_COUNT)
			noVerdict.push(entry);
		else if (v === "check-config") configChecks.push(entry);
	}
	const top = cardOrder(adopt).slice(0, TOP_COUNT);
	const notYet = betterButUnusable(adopt, top);
	return {
		top,
		keepYours,
		noVerdict: noVerdict.slice(0, TOP_COUNT),
		configChecks,
		notYet,
	};
}

export type RankedDifference = {
	source: "compare" | "loop";
	key: string;
	name: string;
	category: string;
	dpsPercent: number;
	ehpPercent: number;
	flags: string[];
	/** R-11-names: how a flag that carries an internal id reads (raw flag -> words); the others go through `readableFlag`. */
	flagLabels?: Record<string, string>;
	/** R-11-condition: a `config:` row whose condition comes from a gem, item or passive, not from a setting. */
	condition?: ConditionNote;
	/** R-11-condition: ranked conditions this change gives or takes away and its own number leaves out. */
	uncounted?: string;
	/** R-11-condition: with `uncounted`, what the number assumes, when no ranked row shows the condition. */
	assumed?: string;
	/** R-11-names: indexes in `compare.units` of a loop entry's own units. */
	unitIndexes?: number[];
	tag?: string;
	/** R-11-top: set on the entries of `topDifferences` (same objects inside `rankedDifferences`). */
	detail?: TopDetail;
	/** R-11-verdict: set on every entry of `rankedDifferences`. */
	verdict?: Verdict;
	/** R-10d: with verdict "depends", what it depends on. */
	depends?: string;
	/** R-11m: the lines of one side that Path of Building does not count. */
	unread?: Unread;
	/** R-11m: with verdict "not-counted", the sentence in place of the verdict. */
	noVerdict?: string;
	/** R-10d, R-11i, R-11l, R-11m: everything the card says its number rests on, `depends` or `noVerdict` included; for the panel and the MCP. */
	cardNotes?: string[];
	/** R-17s: the skill the guide uses this support on, when it is not the user's main skill. */
	guideSkill?: string;
	/** R-11-quest: set on `config:quest...` rows; whether the guide chose that reward. */
	quest?: "guide-sets" | "guide-unset";
	/** R-11-top-merge: key of the entry whose card also covers this one (the same support gem in another group; R-11-path: the same passives); this entry takes no card. */
	mergedInto?: string;
	/** R-11-whole-change: on a piece of a bigger change, the line of its card and panel that says which one to make. */
	instead?: string;
	/** R-11-row-verdict: how many guide jewels were tried in place of the same jewel, when two or more of them are gains. */
	oneOf?: number;
	/** R-11-table-merge: key of the same-group support row dropped from the ranked table in favour of this row (when DPS and EHP differ by at most 0.1 pp). */
	mergedFrom?: string;
	/** R-31: EHP was not measured in the weapon set holding this loop entry's items; `ehpPercent` stays numeric. */
	ehpNotMeasured?: true;
	/** R-31: the user's weapon set (1 or 2) holding the items. */
	ehpNotMeasuredSet?: 1 | 2;
	/** Numbers in the ranked table (from 1, among the changes) of the rows measuring the same support gem(s) in the same guide group: a support's single-swap Compare row and the loop row for the group's support set. Annotation only; ranks and values are unchanged. */
	relatedRanks?: number[];
} & Usable;

/** R-31: user ÷ guide ratios from the realistic profile; null when not comparable. */
export type PlainSummary = {
	dpsRatio: number | null;
	ehpRatio: number | null;
	profile: "realistic";
	preset: string;
	/** Main skill the DPS ratio was measured on (both sides use it); set with a non-null `dpsRatio`. */
	skill?: string;
	/** Set instead of `skill` when the user's and the guide's main skill gems differ. */
	guideSkill?: string;
	userSkill?: string;
	/** Spirit reserved exceeds the total in PoB (which still applies every reserved buff); present when the report has Spirit data. */
	spiritOver?: { guide: boolean; user: boolean };
	/**
	 * Why the DPS ratio is withheld: the main skills use different stat sets (R-31 rule 8), or DPS is the user's Full
	 * DPS and the guide counts no skill in it, or other skills (R-17t).
	 */
	dpsWithheld?: "stat-set" | "full-dps" | "full-dps-skills";
};

/** R-31 rule 8: the part of `statSetReview` the "In short" sentence names. */
type StatSetWordsIn = {
	gem: string;
	guide: { label: string };
	user: { label: string };
};

const ratio4 = (user: unknown, guide: unknown): number | null => {
	if (typeof user !== "number" || typeof guide !== "number") return null;
	if (!Number.isFinite(user) || !Number.isFinite(guide) || guide === 0) {
		return null;
	}
	return Math.round((user / guide) * 10000) / 10000;
};

/** R-31 rule 1: the plain one-line comparison; undefined when the report has no profiles. */
export function plainSummaryOf(
	compare: Pick<
		CompareReport,
		| "profiles"
		| "dpsComparable"
		| "basis"
		| "guideHasNoFullDps"
		| "fullDpsSkillsDiffer"
	> & {
		dpsStat?: DpsStat;
		mainSkill?: { guide?: { gem?: string }; user?: { gem?: string } };
		statSetReview?: {
			gem: string;
			topWarning: boolean;
			guide: { label: string };
			user: { label: string };
		};
		spirit?: {
			guide?: { unreserved?: number };
			user?: { unreserved?: number };
		};
	},
): PlainSummary | undefined {
	if (compare.basis.guideSource === "build-file") return undefined;
	const pair = compare.profiles?.realistic;
	if (!pair) return undefined;
	const review = compare.statSetReview;
	const withheld = review?.topWarning
		? "stat-set"
		: compare.guideHasNoFullDps
			? "full-dps"
			: compare.fullDpsSkillsDiffer
				? "full-dps-skills"
				: undefined;
	const dpsRatio =
		withheld || compare.dpsStat === "none"
			? null
			: compare.dpsComparable
				? ratio4(pair.user?.CombinedDPS, pair.guide?.CombinedDPS)
				: null;
	const g = compare.mainSkill?.guide?.gem;
	const u = compare.mainSkill?.user?.gem;
	const skill: Partial<PlainSummary> =
		dpsRatio === null || !g || !u
			? {}
			: g === u
				? { skill: g }
				: { guideSkill: g, userSkill: u };
	const out: PlainSummary = {
		dpsRatio,
		...(withheld ? { dpsWithheld: withheld } : {}),
		ehpRatio: ratio4(pair.user?.TotalEHP, pair.guide?.TotalEHP),
		profile: "realistic",
		preset: compare.basis.preset,
		...skill,
		...(compare.spirit
			? {
					spiritOver: {
						guide: (compare.spirit.guide?.unreserved ?? 0) < 0,
						user: (compare.spirit.user?.unreserved ?? 0) < 0,
					},
				}
			: {}),
	};
	return out;
}

/** R-31 rule 1: a ratio followed by what it is of. Below 1: integer percent ("under 1 %" below 0.5 %) then "of"; 1 or more: one decimal with ×. */
export function ratioPhrase(ratio: number, what: string): string {
	if (ratio >= 1) return `${ratio.toFixed(1)}× ${what}`;
	const pct = Math.round(ratio * 100);
	return `${pct < 1 ? "under 1 %" : `${pct} %`} of ${what}`;
}

/** R-11 Spirit size: the Spirit facts the "In short" sentence states the reserved and available Spirit from. */
type SpiritWordsIn = {
	guide?: Pick<BuildSpirit, "total" | "reserved" | "groups">;
	user?: Pick<BuildSpirit, "total" | "reserved" | "groups">;
};

/**
 * R-11 Spirit size: "201 Spirit but has only 160 available (Cast on Critical 91, Blink 60, Herald of Ash 30 %)":
 * total reserved (the figure the Spirit section prints), then the available Spirit, then every
 * reserving skill, summed by name: flat Spirit as a number, a percentage reservation (percent of maximum
 * Spirit, lua/facts.lua) as "N %", both as "40 + 30 %". Order: flat amount, largest first, then percentage,
 * largest first, then name (the report holds no flat figure for a percentage reservation).
 */
function spiritOverage(
	b: Pick<BuildSpirit, "total" | "reserved" | "groups">,
	has: string,
): string {
	const bySkill = new Map<string, { flat: number; pct: number }>();
	for (const g of b.groups) {
		if (g.notCounted) continue;
		const pct = g.reservedPercent ?? 0;
		if (!(g.reserved > 0 || pct > 0)) continue;
		const cur = bySkill.get(g.name) ?? { flat: 0, pct: 0 };
		bySkill.set(g.name, {
			flat: cur.flat + Math.max(g.reserved, 0),
			pct: cur.pct + Math.max(pct, 0),
		});
	}
	const skills = [...bySkill]
		.sort(
			(a, c) =>
				c[1].flat - a[1].flat || c[1].pct - a[1].pct || byteCompare(a[0], c[0]),
		)
		.map(([name, r]) => {
			const pct = `${Number(r.pct.toFixed(1))} %`;
			const amount =
				r.pct > 0
					? r.flat > 0
						? `${formatStat(r.flat)} + ${pct}`
						: pct
					: formatStat(r.flat);
			return `${name} ${amount}`;
		});
	const list = skills.length > 0 ? ` (${skills.join(", ")})` : "";
	return `${formatStat(b.reserved)} Spirit but ${has} only ${formatStat(b.total)} available${list}`;
}

/** R-31 rule 1: the "In short" line (Markdown and HTML). With `spirit`, the Spirit clause states each over side's reserved and available Spirit (R-11 Spirit size). */
export function renderPlainSummary(
	s: PlainSummary,
	review?: StatSetWordsIn,
	spirit?: SpiritWordsIn,
): string {
	const user = s.spiritOver?.user === true;
	const guide = s.spiritOver?.guide === true;
	const stats = dpsNotMeasured
		? "EHP"
		: dpsIsAverage
			? "average hit and EHP"
			: "DPS and EHP";
	const g = guide && spirit?.guide ? spirit.guide : undefined;
	const u = user && spirit?.user ? spirit.user : undefined;
	const guideSize = g
		? `The guide reserves ${spiritOverage(g, "has")}`
		: undefined;
	const userSize = u ? `you reserve ${spiritOverage(u, "have")}` : undefined;
	const over =
		user && guide
			? guideSize && userSize
				? `${guideSize} and ${userSize}, so the ${stats} shown for both may be higher than in game.`
				: `Spirit is over budget in both your build and the guide's, so the ${stats} shown for both may be higher than in game.`
			: user
				? userSize
					? `${userSize.charAt(0).toUpperCase()}${userSize.slice(1)}, so only your ${stats} may be higher than in game (the guide's are not affected).`
					: `Your Spirit is over budget, so only your ${stats} may be higher than in game (the guide's are not affected).`
				: guide
					? guideSize
						? `${guideSize}, so only the guide's ${stats} may be higher than in game (yours are not affected).`
						: `The guide's Spirit is over budget, so only the guide's ${stats} may be higher than in game (yours are not affected).`
					: "";
	const line = renderPlainSummaryCore(s, review);
	return over !== "" ? `${line} ${over}` : line;
}

function renderPlainSummaryCore(
	s: PlainSummary,
	review?: StatSetWordsIn,
): string {
	const tail = `${s.profile} profile, preset ${presetName(s.preset)}.`;
	const dps = s.dpsRatio;
	const ehp = s.ehpRatio;
	if (dpsNotMeasured) {
		return ehp === null
			? `In short: DPS not measured and EHP is not comparable, ${tail}`
			: `In short: DPS not measured; your build has ${ratioPhrase(ehp, "the guide's EHP (effective HP)")}, ${tail}`;
	}
	if (s.dpsWithheld === "stat-set") {
		const what = review
			? `${review.gem} (guide "${review.guide.label}", yours "${review.user.label}")`
			: "the main skill";
		const why = `In short: ${dpsIsAverage ? "average hit" : "DPS"} is not compared because the guide and your build use different stat sets of ${what}; `;
		return ehp === null
			? `${why}EHP is not comparable, ${tail}`
			: `${why}your build has ${ratioPhrase(ehp, "the guide's EHP (effective HP)")}, ${tail}`;
	}
	if (s.dpsWithheld === "full-dps" || s.dpsWithheld === "full-dps-skills") {
		const counts =
			s.dpsWithheld === "full-dps"
				? "the guide counts no skill in Full DPS"
				: "the guide's Full DPS counts different skills from yours";
		const why = `In short: DPS is not compared because ${counts}; `;
		return ehp === null
			? `${why}EHP is not comparable, ${tail}`
			: `${why}your build has ${ratioPhrase(ehp, "the guide's EHP (effective HP)")}, ${tail}`;
	}
	if (dps === null && ehp === null) {
		return `In short: ${dpsIsAverage ? "average hit" : "DPS"} and EHP are not comparable, ${tail}`;
	}
	if (dps === null) {
		return `In short: ${dpsIsAverage ? "average hit" : "DPS"} is not comparable; your build has ${ratioPhrase(ehp as number, "the guide's EHP (effective HP)")}, ${tail}`;
	}
	const avgNote = " (damage per use; attack speed not counted)";
	const differ = s.guideSkill !== undefined && s.userSkill !== undefined;
	if (differ) {
		const d = dpsIsAverage
			? `your ${s.userSkill} average hit is ${ratioPhrase(dps, `the guide's ${s.guideSkill} average hit${avgNote}`)}`
			: `your ${s.userSkill} DPS is ${ratioPhrase(dps, `the guide's ${s.guideSkill} DPS`)}`;
		if (ehp === null) {
			return `In short: ${d}; EHP is not comparable, ${tail}`;
		}
		return `In short: ${d}, and your EHP (effective HP) is ${ratioPhrase(ehp, "the guide's")}, ${tail}`;
	}
	const dpsName = dpsIsAverage
		? s.skill
			? `the guide's ${s.skill} average hit${avgNote}`
			: `the guide's average hit${avgNote}`
		: s.skill
			? `the guide's ${s.skill} DPS`
			: "the guide's DPS";
	if (ehp === null) {
		return `In short: your build has ${ratioPhrase(dps, dpsName)}; EHP is not comparable, ${tail}`;
	}
	return `In short: your build has ${ratioPhrase(dps, dpsName)} and ${ratioPhrase(ehp, "its EHP (effective HP)")}, ${tail}`;
}

/** R-31 rule 4 / R-32b: the EHP cell/tag text of a unit or entry whose EHP was not measured. */
const ehpNotMeasuredText = (set: number | undefined): string =>
	set !== undefined
		? `EHP not measured (weapon set ${set})`
		: "EHP not measured";

export type SpiritReportRow = {
	skill: string;
	guideReserved: number | null;
	userReserved: number | null;
	guideGroups: SpiritGroup[];
	userGroups: SpiritGroup[];
	side: "both" | "guide" | "user";
	note: string;
	zeroCompareAdd?: true;
};

export type SpiritReport = {
	guide?: BuildSpirit;
	user: BuildSpirit;
	rows: SpiritReportRow[];
	warnings: string[];
};

export type TreeSummaryRow = {
	label: string;
	guide: number;
	user: number;
	difference: number;
};

export type TreePathRow = {
	path: string;
	build: "guide" | "user";
	points: number;
	/** R-11-path-points: the points no path above of the same build already takes. */
	newPoints?: number;
	nodeIds: number[];
	dpsPercent: number | null;
	ehpPercent: number | null;
	measured: boolean;
	measuredBy: "compare" | "loop" | "none";
	/** R-08-path: why a path that does not connect to the player's tree is not measured. */
	note?: string;
};

export type TreeReport = {
	guide: BuildTreeSummary;
	user: BuildTreeSummary;
	summary: TreeSummaryRow[];
	countingNote: string;
	paths: TreePathRow[];
	/** R-11-path-points: what the paths of each build take together, when it is not the sum of their points. */
	pathPoints?: string;
	pathsNote: string;
};

export type FullReport = {
	notice: string;
	/** Tool version and PoB2 pin the report was made with. */
	tool?: ToolInfo;
	limits: string[];
	version: VersionCheck;
	compare: CompareReport;
	spirit?: SpiritReport;
	tree?: TreeReport;
	/** R-31 rule 1; omitted when the compare has no profiles. */
	plainSummary?: PlainSummary;
	/** R-11-guide-config: condition options the guide's saved config switches on and the user's does not; absent when none. */
	guideConfigConditions?: string[];
	topDifferences: RankedDifference[];
	/** R-11-verdict: first 3 entries where the user's version is better. */
	keepYours?: RankedDifference[];
	/** R-11m: entries with no verdict; absent when none. */
	noVerdict?: RankedDifference[];
	/** R-11-verdict: every `config:` entry. */
	configChecks?: RankedDifference[];
	rankedDifferences: RankedDifference[];
	llmNotes?: string;
	/** R-19: how to compare another stage where the report is shown (the browser app's picker). */
	stageAdvice?: string;
	/** R-17w: how this report's reader picks another main skill; left out, in Path of Building. */
	mainSkillPick?: MainSkillPick;
};

export function buildFullReport(
	compare: CompareReport,
	version: VersionCheck,
	llmNotes?: string,
	mainSkillPick?: MainSkillPick,
): FullReport {
	setDpsStatMode(compare.dpsStat);
	const spirit = buildSpiritReport(compare);
	const tree = buildTreeReport(compare);
	const rankedDifferences = buildRankedDifferences(compare, spirit);
	const heads = selectHeadlines(rankedDifferences);
	const plainSummary = plainSummaryOf(compare);
	const guideConditions = guideConfigConditions(compare);
	return {
		notice: GGG_NOTICE,
		tool: loadToolInfo(),
		limits: [...REPORT_LIMITS],
		version,
		compare,
		...(spirit !== undefined ? { spirit } : {}),
		...(tree !== undefined ? { tree } : {}),
		...(plainSummary !== undefined ? { plainSummary } : {}),
		...(guideConditions.length > 0
			? { guideConfigConditions: guideConditions }
			: {}),
		topDifferences: heads.top,
		keepYours: heads.keepYours,
		...(heads.noVerdict.length > 0 ? { noVerdict: heads.noVerdict } : {}),
		configChecks: heads.configChecks,
		rankedDifferences,
		...(llmNotes !== undefined ? { llmNotes } : {}),
		...(mainSkillPick !== undefined ? { mainSkillPick } : {}),
	};
}

/** report.json body: the compare, the tool info and the R-31 plain summary. One builder for every output path. */
export function reportJson(compare: CompareReport, full: FullReport) {
	const isPartialGuide = compare.basis.guideSource === "build-file";
	const body = isPartialGuide
		? {
				...compare,
				mainSkill: {
					guide: stripGuideMainSkillTotals(compare.mainSkill.guide),
					user: compare.mainSkill.user,
				},
				...(compare.profiles !== undefined
					? { profiles: stripGuideProfiles(compare.profiles) }
					: {}),
				...(compare.spirit !== undefined
					? {
							spirit: {
								user: compare.spirit.user,
							} as unknown as CompareReport["spirit"],
						}
					: {}),
			}
		: compare;
	const warnings = [
		sameBuildNotice(compare),
		mainSkillNoticeText(compare, full.mainSkillPick),
		defaultAttackWarning(compare, full.mainSkillPick),
		tinyDpsWarning(compare, full.plainSummary),
		stageWarning(compare, full.stageAdvice)
			? undefined
			: levelGapWarning(compare, full.plainSummary),
		autoLevelWarning(compare),
		dealsNoWarning(compare.mainSkill, compare),
		dpsStatWarning(compare),
	].filter((w) => w !== undefined);
	return {
		...body,
		tool: full.tool,
		...(full.plainSummary ? { plainSummary: full.plainSummary } : {}),
		...(full.guideConfigConditions?.length
			? { guideConfigConditions: full.guideConfigConditions }
			: {}),
		...(warnings.length > 0 ? { warnings } : {}),
	};
}

export function formatPct(value: number): string {
	return `${value >= 0 ? "+" : ""}${value.toFixed(1)} %`;
}

/**
 * True while a report whose `dpsStat` is "none" is being built or rendered: PoB's sidebar had no DPS line,
 * so every row's DPS change is a 0 placeholder and no output may print a DPS number. Set by
 * `buildFullReport` and `renderMarkdown` from the report's own `dpsStat`; the JSON keeps the numeric fields.
 */
let dpsNotMeasured = false;
/** R-17n: true while a report whose `dpsStat` is "AverageDamage" is being built or rendered. */
let dpsIsAverage = false;

/** Sets the DPS stat display mode from a report's `dpsStat` (sync renderers only: no await between set and use). */
export function setDpsStatMode(dpsStat: DpsStat | undefined): void {
	dpsNotMeasured = dpsStat === "none";
	dpsIsAverage = dpsStat === "AverageDamage";
}

/** A DPS percent cell: "not measured" when the report has no DPS stat. */
const dpsCellText = (value: number): string =>
	dpsNotMeasured ? "not measured" : formatPct(value);

/** "DPS +x %", "Avg hit +x %", or "DPS not measured". */
export const dpsPhrase = (value: number): string =>
	dpsNotMeasured
		? "DPS not measured"
		: `${dpsIsAverage ? "Avg hit" : "DPS"} ${formatPct(value)}`;

const impactText = (dps: number, ehp: number): string =>
	`${dpsPhrase(dps)}, EHP ${formatPct(ehp)}`;

/** The same without a figure that reads 0.0; both when neither has anything to say. */
function changedText(dps: number, ehp: number): string {
	const moves = (value: number) => Number(value.toFixed(1)) !== 0;
	if (!moves(ehp)) return moves(dps) ? dpsPhrase(dps) : impactText(dps, ehp);
	return moves(dps) || dpsNotMeasured
		? impactText(dps, ehp)
		: `EHP ${formatPct(ehp)}`;
}

function formatStat(value: number): string {
	if (!Number.isFinite(value)) return String(value);
	return Math.round(value)
		.toString()
		.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function escapeCell(text: string): string {
	return text
		.replace(/\r?\n[\t ]*/g, " ")
		.replace(/\t/g, " ")
		.replace(/\|/g, "\\|");
}

function mainSkillDpsValue(skill: MainSkill, stat: DpsStat): string {
	if (stat === "none") return "n/a";
	return formatStat(skill[stat] ?? 0);
}

const UNMODELED_MINION_NOTE =
	": Path of Building does not model this minion's damage";

/** `<stat>: <value>[; minion ...]`, or "DPS not measured" when the report or side has no DPS line. */
function mainSkillStatPart(skill: MainSkill, stat: DpsStat): string {
	if (stat === "none" || skill.dpsNotMeasured) {
		return skill.unmodeledMinion
			? `DPS not measured${UNMODELED_MINION_NOTE}`
			: "DPS not measured";
	}
	return `${stat}: ${mainSkillDpsValue(skill, stat)}${mainSkillMinionPart(skill, stat)}`;
}

/**
 * The main skill's figure in the Summary. Rows measured under the Realistic profile: that figure first (the one
 * every percentage of the report is taken from), then the one the build shows with its own saved settings.
 */
function mainSkillFigures(
	compare: CompareReport,
	side: "guide" | "user",
): string {
	const skill = compare.mainSkill[side];
	const stat = compare.dpsStat;
	const saved = mainSkillStatPart(skill, stat);
	if ((compare.basis as { rowsConfig?: string }).rowsConfig !== "realistic")
		return `${saved})`;
	if (stat === "none" || skill.dpsNotMeasured) return `${saved})`;
	const realistic = compare.profiles?.realistic[side];
	if (!realistic) return `${saved}) (its own saved settings, not Realistic)`;
	const first = `${stat}: ${formatStat(realistic.CombinedDPS)}`;
	return saved === first
		? `${first} under Realistic and with its own saved settings)`
		: `${first} under Realistic; ${saved.slice(stat.length + 2)} with its own saved settings)`;
}

function mainSkillMinionPart(skill: MainSkill, stat: DpsStat): string {
	if (stat === "FullDPS") return "";
	const m = skill.minion;
	if (!m) return "";
	const val =
		stat === "none"
			? "n/a"
			: formatStat(
					stat === "TotalDPS"
						? m.TotalDPS
						: stat === "AverageDamage"
							? (m.AverageDamage ?? 0)
							: m.CombinedDPS,
				);
	const label = m.name ? `minion ${m.name}` : "minion";
	return `; ${label}: ${val}`;
}

/** R-17p: the profiles hold the report's `dpsStat` (CombinedDPS when absent or "none"). */
const profileStatNote = (dpsStat: DpsStat | undefined): string =>
	`DPS is Path of Building's ${dpsStat === undefined || dpsStat === "none" || dpsStat === "AverageDamage" ? "CombinedDPS" : dpsStat} and EHP is its TotalEHP.`;
const PROFILE_STAT_NOTE_AVG =
	"Average hit is Path of Building's AverageDamage (damage per use; attack speed not counted) and EHP is its TotalEHP.";
/** Why the report has no DPS, unless the player's code is the reason (R-17v rules 3 and 4). */
const NO_DPS_LINE = "Path of Building shows no DPS line for this skill";

/** A profiles-table DPS cell. */
const profileDps = (value: number): string =>
	dpsNotMeasured ? "not measured" : formatStat(value);

/** R-11-walk3 rule 4: what the three profile rows mean, in plain words. */
export const PROFILE_NAMES_NOTE =
	"Guide's own settings = both builds measured with the PoB config the guide saved. Realistic = both builds measured with the preset's scenario plus the conditions the tool found in each build (see the config rules). Path of Building defaults = both builds measured with PoB's own default settings under the same preset.";

/** R-31 rule 9: the note under the profiles table when the main skills use different stat sets. */
export function statSetProfilesNote(
	review: StatSetReview | undefined,
): string | undefined {
	if (!review?.topWarning) return undefined;
	const col = review.dpsStat === "AverageDamage" ? "Average hit" : "DPS";
	return `${col} columns: different stat sets of ${review.gem} (guide "${review.guide.label}", yours "${review.user.label}"), not comparable.`;
}

const GUIDE_CONDITIONS_SHOWN = 5;

/**
 * R-11-guide-config: labels of the `condition...` options the guide's saved config switches on and the user's
 * saved config does not, in key order. Read from `compare.config`; empty without profiles or for a partial guide.
 */
export function guideConfigConditions(
	compare: Pick<CompareReport, "config" | "profiles" | "basis">,
): string[] {
	if (!compare.profiles || compare.basis.guideSource === "build-file")
		return [];
	return compare.config
		.filter(
			(c) =>
				c.key.startsWith("condition") && c.guide === true && c.user !== true,
		)
		.map((c) => c.label);
}

/** R-11-rows-profile: which profile row the ranked rows are measured under; undefined when the rows use each build's loaded config. */
export function rowsProfileNote(
	rowsConfig: string | undefined,
): string | undefined {
	if (rowsConfig !== "realistic") return undefined;
	return "The ranked rows below are measured under the Realistic profile.";
}

export function renderProfiles(
	profiles: CompareProfiles,
	review?: StatSetReview,
	dpsStat?: DpsStat,
	guideConditions: readonly string[] = [],
	rowsConfig?: string,
	missingInCode?: string,
): string[] {
	const entries: readonly [string, CompareProfiles[keyof CompareProfiles]][] = [
		["Guide's own settings", profiles.guideConfig],
		["Realistic", profiles.realistic],
		["Path of Building defaults", profiles.pobDefault],
	];
	const userOnly = entries.every(([, pair]) => pair.guide === undefined);
	const col = dpsIsAverage ? "Avg hit" : "DPS";
	const lines = userOnly
		? [
				"### Profiles",
				"",
				`| Profile | User ${col} | User EHP |`,
				"| --- | ---: | ---: |",
			]
		: [
				"### Profiles",
				"",
				`| Profile | Guide ${col} | Guide EHP | User ${col} | User EHP |`,
				"| --- | ---: | ---: | ---: | ---: |",
			];
	for (const [label, pair] of entries) {
		if (userOnly) {
			lines.push(
				`| ${label} | ${profileDps(pair.user.CombinedDPS)} | ${formatStat(pair.user.TotalEHP)} |`,
			);
		} else {
			lines.push(
				`| ${label} | ${pair.guide ? profileDps(pair.guide.CombinedDPS) : "—"} | ${pair.guide ? formatStat(pair.guide.TotalEHP) : "—"} | ${profileDps(pair.user.CombinedDPS)} | ${formatStat(pair.user.TotalEHP)} |`,
			);
		}
	}
	const rowsNote = rowsProfileNote(rowsConfig);
	if (rowsNote) lines.push("", rowsNote);
	lines.push(
		"",
		dpsNotMeasured
			? `DPS not measured (${missingInCode ?? NO_DPS_LINE}). EHP is ${missingInCode ? "Path of Building's" : "its"} TotalEHP.`
			: dpsIsAverage
				? PROFILE_STAT_NOTE_AVG
				: profileStatNote(dpsStat),
		"",
		PROFILE_NAMES_NOTE,
	);
	if (guideConditions.length > 0 && !userOnly) {
		const shown = guideConditions.slice(0, GUIDE_CONDITIONS_SHOWN).join(", ");
		const more = guideConditions.length - GUIDE_CONDITIONS_SHOWN;
		const end = more > 0 || !shown.endsWith("?") ? "." : "";
		lines.push(
			"",
			`Conditions on in the guide's saved config but not in yours: ${shown}${more > 0 ? ` (+${more} more)` : ""}${end} Rows measured under Guide's own settings can differ from Realistic because of them.`,
		);
	}
	const setNote = statSetProfilesNote(review);
	if (setNote) lines.push("", setNote);
	return lines;
}

function verdictLine(entry: RankedDifference): string {
	if (entry.depends) return `   - Verdict: ${entry.depends}`;
	if (entry.noVerdict) return `   - ${entry.noVerdict}`;
	const v = entry.verdict ?? verdictOf(entry);
	const ehpOmitted = entry.ehpNotMeasured === true;
	const dpsDominant =
		ehpOmitted || Math.abs(entry.dpsPercent) > Math.abs(entry.ehpPercent);
	const other = dpsDominant ? entry.ehpPercent : entry.dpsPercent;
	const dpsWord = dpsIsAverage ? "Avg hit" : "DPS";
	const metric = dpsDominant ? "EHP" : dpsWord;
	const shown = ehpOmitted && dpsDominant ? 0 : Number(other.toFixed(1));
	if (v === "check-config")
		return `   - Verdict: ${entry.condition?.verdict ?? "a PoB config setting, not a build difference: check your PoB config"}`;
	const tradeOff = ` (trade-off: you lose ${Math.abs(other).toFixed(1)} % ${metric})`;
	// R-08-usable: the row in the table says "Not usable yet".
	const once = entry.needs?.length ? " once you can use it" : "";
	if (v === "try")
		return `   - Verdict: worth trying on your main skill${once}${shown < 0 ? tradeOff : ""}`;
	if (v === "adopt")
		return shown < 0
			? `   - Verdict: adopt the guide's version${once}${tradeOff}`
			: shown === 0
				? `   - Verdict: adopt the guide's version${once} (${formatPct(dpsDominant ? entry.dpsPercent : entry.ehpPercent)} ${dpsDominant ? dpsWord : "EHP"})`
				: `   - Verdict: adopt the guide's version${once}`;
	if (v === "keep-yours")
		return shown > 0
			? `   - Verdict: yours is better, keep it (the guide's would gain ${metric} ${formatPct(other)})`
			: "   - Verdict: yours is better, keep it";
	return "   - Verdict: unclear";
}

/**
 * R-11-card: the lines about a loop measurement that also covers a Compare row but changes more than it: its
 * figures and, when its verdict is the opposite of the row's, that the row's advice is only for the row's change.
 */
export function combinedRemarks(
	entry: RankedDifference,
	compare: CompareReport,
): string[] {
	if (entry.condition) return entry.condition.remarks;
	const own = measurementRemarks(entry, compare);
	return entry.uncounted
		? [
				...own,
				`Not counted: ${[entry.uncounted, entry.assumed ?? 'see "Conditions and PoB settings"'].filter(Boolean).join("; ")}`,
			]
		: own;
}

function measurementRemarks(
	entry: RankedDifference,
	compare: CompareReport,
): string[] {
	if (entry.source !== "compare") return [];
	const item = granterText(entry);
	// Compare names a group by its gems; the granted skill is always the first (skills-types.ts, `source`).
	const granted = item
		? [
				`Granted by: the guide's ${item}; ${entry.name.split(" + ")[0]?.trim()} is not a gem to socket`,
			]
		: [];
	const c = combinedMeasurement(entry.key, compare);
	// A jewel set speaks only on a row that R-11-whole-change points to it: one that is no gain changes nothing.
	if (!c || (isJewelSet(c.setKey) && entry.mergedInto === undefined))
		return granted;
	const ehp = c.ehpNotMeasured
		? ehpNotMeasuredText(c.ehpNotMeasuredSet)
		: `EHP ${formatPct(c.ehpPercent)}`;
	const out = [...granted, `${c.label}: ${dpsPhrase(c.dpsPercent)}, ${ehp}`];
	if (entry.instead) return [...out, entry.instead];
	const own = entry.verdict ?? verdictOf(entry);
	const verdict = isZeroDisplayedDelta(c.dpsPercent, c.ehpPercent)
		? "unclear"
		: verdictOf({ ...c, key: entry.key, flags: [] });
	if (
		((own === "adopt" || own === "try") && verdict === "keep-yours") ||
		(own === "keep-yours" && verdict === "adopt")
	) {
		const advice =
			verdict === "adopt" ? "adopt the guide's version" : "keep yours";
		out.push(
			`Careful: this advice is only for ${c.alone}; ${c.together}, ${advice}`,
		);
	}
	return out;
}

/** Every line a card, or the panel it opens, adds under its verdict. */
export const entryRemarks = (
	entry: RankedDifference,
	compare: CompareReport,
): string[] => [
	...usableRemarks(entry, impactText),
	...combinedRemarks(entry, compare),
];

function renderTopEntry(n: number, entry: RankedDifference): string[] {
	const d = entry.detail;
	const ehpText = entry.ehpNotMeasured
		? ehpNotMeasuredText(entry.ehpNotMeasuredSet)
		: `EHP ${formatPct(entry.ehpPercent)}`;
	if (!d) {
		return [
			`${n}. ${entry.name}`,
			`   - On your build: ${dpsPhrase(entry.dpsPercent)}, ${ehpText}`,
			verdictLine(entry),
			...(entry.flags.length > 0
				? [
						`   - Flags: ${entry.flags.map((f) => shownFlag(entry, f)).join(", ")}`,
					]
				: []),
		];
	}
	const side = (names: readonly string[]) =>
		names.length > 0 ? names.join(", ") : "(none)";
	const flags = d.remarks ? cardFlags(entry) : entry.flags;
	return [
		`${n}. ${d.label}`,
		`   - Guide: ${side(d.guide)}`,
		`   - You: ${side(d.user)}`,
		`   - On your build: ${dpsPhrase(entry.dpsPercent)}, ${ehpText}`,
		verdictLine(entry),
		...(d.remarks ?? []).map((r) => `   - ${r}`),
		...(d.note ? [`   - Note: ${d.note}`] : []),
		...(d.mods ?? []).map((m) => `   - Mod: ${m}`),
		...(d.mods && d.modsTotal
			? [`   - Mods shown: ${d.mods.length} of ${d.modsTotal} that differ`]
			: []),
		...(flags.length > 0
			? [`   - Flags: ${flags.map((f) => shownFlag(entry, f)).join(", ")}`]
			: []),
	];
}

/** R-11-zero: the line of a report with nothing to rank; differences without an effect or a number are still listed. */
function nothingRankedLine(compare: CompareReport): string {
	const n = compare.units.length;
	if (n === 0) return "No nonzero differences.";
	const stat = noDpsInCode(compare)
		? "EHP"
		: `main skill's ${dpsNotMeasured ? "EHP" : `${dpsIsAverage ? "average hit" : "DPS"} or EHP`}`;
	return `Nothing that differs has a measured effect on your ${stat}. The Checklist below lists the ${n === 1 ? "one difference" : `${n} differences`} and says what was not measured.`;
}

/** R-11-first-screen: without a DPS for a side, the lines that say so stay above the cards. */
const dpsMissing = ({ dpsStat, mainSkill }: CompareReport): boolean =>
	dpsStat === "none" ||
	mainSkill.guide.dpsNotMeasured === true ||
	mainSkill.user.dpsNotMeasured === true;

/** The DPS stat and both main skills with their figures. */
function mainSkillBullets(compare: CompareReport): string[] {
	const setMark = compare.statSetReview?.topWarning
		? " (different stat set)"
		: "";
	const isPartialGuide = compare.basis.guideSource === "build-file";
	const guideMainLine = isPartialGuide
		? `- **Guide main skill:** ${compare.mainSkill.guide.gem || "(none)"} (group ${compare.mainSkill.guide.group}; ${dpsIsAverage ? "average hit" : "DPS"} not measured — partial guide)${setMark}`
		: `- **Guide main skill:** ${compare.mainSkill.guide.gem || "(none)"} (group ${compare.mainSkill.guide.group}, ${mainSkillFigures(compare, "guide")}${setMark}`;
	const missing = noDpsInCode(compare);
	const userGem = missing ? "" : compare.mainSkill.user.gem;
	const statLine =
		compare.dpsStat === "none"
			? `- **DPS:** not measured (${missing ?? NO_DPS_LINE})${compare.dpsComparable || missing ? "" : " (not comparable)"}`
			: compare.dpsStat === "AverageDamage"
				? `- **Damage stat:** \`${compare.dpsStat}\` (average hit; attack speed not counted)${compare.dpsComparable ? "" : " (not comparable)"}`
				: `- **DPS stat:** \`${compare.dpsStat}\`${compare.dpsComparable ? "" : " (not comparable)"}`;
	return [
		statLine,
		guideMainLine,
		`- **User main skill:** ${userGem || "(none)"} (group ${compare.mainSkill.user.group}, ${mainSkillFigures(compare, "user")}${setMark}`,
	];
}

/** R-11-first-screen: `facts` (config, weapon sets, the guide's sets), then the main skills' figures and the profiles. */
function renderMeasured(
	compare: CompareReport,
	facts: readonly string[],
): string[] {
	const lines = ["## How this was measured", "", ...facts];
	if (!dpsMissing(compare)) lines.push("", ...mainSkillBullets(compare));
	if (compare.profiles) {
		lines.push(
			"",
			...renderProfiles(
				compare.profiles,
				compare.statSetReview,
				compare.dpsStat,
				guideConfigConditions(compare),
				(compare.basis as { rowsConfig?: string }).rowsConfig,
				noDpsInCode(compare),
			),
		);
	}
	return lines;
}

function renderSummary(
	compare: CompareReport,
	heads: {
		top: readonly RankedDifference[];
		keepYours: readonly RankedDifference[];
		noVerdict: readonly RankedDifference[];
		configChecks: readonly RankedDifference[];
		notYet: readonly RankedDifference[];
	},
	rankedCount: number,
	questUnset = 0,
	unclearCount = 0,
): string[] {
	const topDifferences = heads.top;
	const lines = ["## Summary"];
	if (dpsMissing(compare)) lines.push("", ...mainSkillBullets(compare));
	lines.push("", "### Top differences", "");
	if (topDifferences.length === 0) {
		lines.push(
			rankedCount === 0
				? nothingRankedLine(compare)
				: "No difference where the guide's version improves your build.",
		);
	} else {
		lines.push(
			"Numbers: the guide's version applied to your build, under the preset above. Each one is that change alone, so they don't add up: make one change, then compare again.",
			"",
		);
		for (let i = 0; i < topDifferences.length; i++) {
			lines.push(
				...renderTopEntry(i + 1, topDifferences[i] as RankedDifference),
			);
		}
	}

	for (const line of notYetLines(heads.notYet, changedText))
		lines.push("", line);
	lines.push(...renderExtraLists(heads));
	if (unclearCount > 0) {
		// Without a DPS nothing ties with it.
		const mixed = dpsNotMeasured
			? ""
			: ` or mixed (tied ${dpsIsAverage ? "average hit" : "DPS"} and EHP)`;
		lines.push(
			"",
			`Not shown above: ${unclearCount} ranked ${unclearCount === 1 ? "row is" : "rows are"} flagged (illegal or ambiguous)${mixed}, so ${unclearCount === 1 ? "it is" : "they are"} listed only in Ranked differences.`,
		);
	}
	if (questUnset > 0) {
		lines.push(
			"",
			`Quest rewards: the guide doesn't specify them, so your ${questUnset} ${questUnset === 1 ? "choice is" : "choices are"} not compared.`,
		);
	}
	return lines;
}

/** R-11-verdict, R-11m: the sections of the Summary after the top list; each omitted when empty. */
function renderExtraLists(heads: {
	keepYours: readonly RankedDifference[];
	noVerdict: readonly RankedDifference[];
	configChecks: readonly RankedDifference[];
}): string[] {
	const lines: string[] = [];
	const extra: [string, readonly RankedDifference[]][] = [
		["### Yours is better (keep it)", heads.keepYours],
		["### No verdict (something is not counted)", heads.noVerdict],
		[SETTINGS_HEADING, heads.configChecks],
	];
	for (const [heading, list] of extra) {
		if (list.length === 0) continue;
		lines.push("", heading, "");
		for (let i = 0; i < list.length; i++) {
			lines.push(...renderTopEntry(i + 1, list[i] as RankedDifference));
		}
	}
	return lines;
}

function renderConfigDiffTable(
	diffEntries: readonly ConfigBasisEntry[],
	hasConfigChecks: boolean,
): string[] {
	const intro =
		"This section compares the PoB config saved in each build's file." +
		(hasConfigChecks
			? ' "Conditions and PoB settings" above is different: it lists conditions the Realistic profile turns on or flags for review (see the rules below), not settings saved in the files.'
			: "");
	if (diffEntries.length === 0) {
		return [intro, "", "No differences between the two saved configs."];
	}
	const lines = [
		intro,
		"",
		"| Option | Key | Guide | User |",
		"| --- | --- | --- | --- |",
	];
	for (const entry of diffEntries) {
		lines.push(
			`| ${escapeCell(configLabel(entry))} | \`${escapeCell(entry.key)}\` | ${escapeCell(configValueText(entry.guide))} | ${escapeCell(configValueText(entry.user))} |`,
		);
	}
	return lines;
}

/** R-11-walk3 rule 4: the two config-rule statuses in plain words. */
export const RULE_STATUS_NOTE =
	"Status: enabled = the tool switched this condition on for the Realistic profile because it found its source in the build; review = it may apply but the tool left it off, so check it yourself.";

function renderRuleRows(
	guideRows: readonly RuleRow[],
	userRows: readonly RuleRow[],
): string[] {
	const lines = ["### Realistic config rules", ""];
	if (guideRows.length === 0 && userRows.length === 0) {
		lines.push("No realistic config rule rows.");
		return lines;
	}
	lines.push(
		RULE_STATUS_NOTE,
		"",
		"| Build | Key | Status | Source |",
		"| --- | --- | --- | --- |",
	);
	for (const row of guideRows) {
		lines.push(
			`| guide | \`${row.key}\` | ${row.status} | ${escapeCell(row.source)} |`,
		);
	}
	for (const row of userRows) {
		lines.push(
			`| user | \`${row.key}\` | ${row.status} | ${escapeCell(row.source)} |`,
		);
	}
	return lines;
}

function renderConfigSection(
	compare: CompareReport,
	hasConfigChecks = false,
): string[] {
	const diffEntries = compare.config.filter((c) => !c.same);
	const lines = [
		"## Config",
		"",
		...renderConfigDiffTable(diffEntries, hasConfigChecks),
	];
	if (compare.realisticConfig) {
		lines.push(
			"",
			...renderRuleRows(
				compare.realisticConfig.guide.rows,
				compare.realisticConfig.user.rows,
			),
		);
	}
	if (compare.stageReview) {
		lines.push("", ...renderStageReview(compare.stageReview));
	}
	if (compare.statSetReview) {
		lines.push("", ...renderStatSetReview(compare.statSetReview));
	}
	return lines;
}

function savedStage(saved: number | null): string {
	return saved === null ? "not saved (PoB uses 1)" : String(saved);
}

/** R-09k: one review row; the user's DPS change with their main gem at the guide's stage. */
function renderStageReview(review: StageReview): string[] {
	const change =
		review.dpsStat === "none"
			? "—"
			: `${review.dpsStat === "AverageDamage" ? "Average hit" : review.dpsStat} ${formatPct(review.dpsPercent)} at stage ${review.measuredStage}`;
	return [
		"### Saved skill stages",
		"",
		"| Key | Status | Gem | Guide saved stage | Your saved stage | Your build at the guide's stage |",
		"| --- | --- | --- | --- | --- | --- |",
		`| \`${review.key}\` | review | ${escapeCell(review.gem)} | ${savedStage(review.guide.saved)} | ${savedStage(review.user.saved)} | ${change} |`,
	];
}

function statSetCell(side: StatSetReview["guide"]): string {
	const label = escapeCell(side.label);
	return side.saved === null ? `${label}, not saved (PoB uses 1)` : label;
}

/** R-09l: one review row; the user's DPS change with their main gem on the guide's stat set. */
function renderStatSetReview(review: StatSetReview): string[] {
	// From 0 DPS the percent is 0 by convention; show the move instead (a row at a real 0.0 % is dropped).
	const fromZero = review.dpsPercent === 0 && review.dps !== 0;
	const amount = fromZero
		? `0 → ${formatStat(review.dps)}`
		: formatPct(review.dpsPercent);
	const change =
		review.dpsStat === "none"
			? "—"
			: `${review.dpsStat === "AverageDamage" ? "Average hit" : review.dpsStat} ${amount} with ${escapeCell(review.guide.label)}`;
	return [
		"### Saved stat sets",
		"",
		"| Key | Status | Gem | Guide stat set | Your stat set | Your build with the guide's stat set |",
		"| --- | --- | --- | --- | --- | --- |",
		`| \`${review.key}\` | review | ${escapeCell(review.gem)} | ${statSetCell(review.guide)} | ${statSetCell(review.user)} | ${change} |`,
	];
}

function byteCompare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

function groupBySkill(
	groups: readonly SpiritGroup[],
): Map<string, SpiritGroup[]> {
	const map = new Map<string, SpiritGroup[]>();
	for (const g of groups) {
		const list = map.get(g.name);
		if (list) list.push(g);
		else map.set(g.name, [g]);
	}
	return map;
}

function collectCompareAddKeys(
	compare: CompareReport,
	skill: string,
	guideGroups: readonly SpiritGroup[],
): Set<string> {
	const groupKeys = new Set(guideGroups.map((g) => `group:${g.group}`));
	for (const unit of compare.units) {
		if (
			unit.kind === "skill-group" &&
			unit.op === "add" &&
			unit.name === skill &&
			unit.measuredBy === "compare"
		) {
			for (const rk of unit.rowKeys) groupKeys.add(rk);
		}
	}
	return groupKeys;
}

/** Whether no row of the skill says it changes something. A locked row says nothing: its number is not used. */
function readsZero(
	compare: CompareReport,
	skill: string,
	guideGroups: readonly SpiritGroup[],
): boolean {
	const groupKeys = collectCompareAddKeys(compare, skill, guideGroups);
	return !compare.rows.some(
		(r) =>
			(r.locked || (!r.zero && (r.dpsPercent !== 0 || r.ehpPercent !== 0))) &&
			(groupKeys.has(r.key) ||
				(r.key.startsWith("group:") && r.name === skill)),
	);
}

const countedSpirit = (groups: readonly SpiritGroup[]): number =>
	groups.reduce((sum, g) => sum + (g.notCounted ? 0 : g.reserved), 0);

function buildSpiritRow(
	compare: CompareReport,
	skill: string,
	guideGroups: SpiritGroup[],
	userGroups: SpiritGroup[],
): SpiritReportRow {
	const guideReserved =
		guideGroups.length > 0 ? countedSpirit(guideGroups) : null;
	const userReserved = userGroups.length > 0 ? countedSpirit(userGroups) : null;
	const hasGuide = guideGroups.length > 0;
	const hasUser = userGroups.length > 0;
	const side: "both" | "guide" | "user" =
		hasGuide && hasUser ? "both" : hasGuide ? "guide" : "user";
	const otherSideOff = compare.units.some((u) => {
		if (u.kind !== "skill-group" || u.op !== "toggle" || u.name !== skill)
			return false;
		const other = side === "guide" ? u.user : u.guide;
		return other !== null && !isGroupOn(other);
	});
	if (side !== "both" && otherSideOff) {
		return {
			skill,
			guideReserved,
			userReserved,
			guideGroups,
			userGroups,
			side,
			note:
				side === "guide" ? "yours is disabled" : "the guide has it disabled",
		};
	}
	if (side === "guide") {
		const isZero = readsZero(compare, skill, guideGroups);
		return {
			skill,
			guideReserved,
			userReserved,
			guideGroups,
			userGroups,
			side,
			note: isZero
				? "guide only; PoB measures 0 % for it: check the guide"
				: "guide only",
			...(isZero ? { zeroCompareAdd: true as const } : {}),
		};
	}
	return {
		skill,
		guideReserved,
		userReserved,
		guideGroups,
		userGroups,
		side,
		note: side === "user" ? "user only" : "",
	};
}

export function buildSpiritReport(
	compare: CompareReport,
): SpiritReport | undefined {
	if (!compare.spirit) return undefined;
	const guide =
		compare.basis.guideSource === "build-file"
			? undefined
			: compare.spirit.guide;
	const { user } = compare.spirit;
	const guideBySkill = guide
		? groupBySkill(guide.groups)
		: new Map<string, SpiritGroup[]>();
	const userBySkill = groupBySkill(user.groups);
	const skills = [
		...new Set([...guideBySkill.keys(), ...userBySkill.keys()]),
	].sort(byteCompare);

	const rows = skills.map((skill) => {
		const row = buildSpiritRow(
			compare,
			skill,
			guideBySkill.get(skill) ?? [],
			userBySkill.get(skill) ?? [],
		);
		return guide ? row : { ...row, note: "" };
	});

	// DPS is only named when it is measured; with `dpsStat` "none" the banner talks about EHP alone.
	const spiritStats = dpsNotMeasured
		? "EHP"
		: `${dpsIsAverage ? "average hit" : "DPS"} and EHP`;
	const warnings: string[] = [];
	const over = overSpirit(compare);
	if (guide && over.guide) {
		const excess = guide.reserved - guide.total;
		warnings.push(
			`Guide reserves ${formatStat(guide.reserved)} Spirit but has ${formatStat(guide.total)} (${formatStat(excess)} over). Path of Building still counts every skill that reserves Spirit as active, so the guide's ${spiritStats} may be higher than in game.`,
		);
	}
	if (over.user) {
		const excess = user.reserved - user.total;
		warnings.push(
			`User reserves ${formatStat(user.reserved)} Spirit but has ${formatStat(user.total)} (${formatStat(excess)} over). Path of Building still counts every skill that reserves Spirit as active, so your ${spiritStats} may be higher than in game: check which ones you really use.`,
		);
	}

	return { ...(guide ? { guide } : {}), user, rows, warnings };
}

function formatSpiritCell(
	total: number | null,
	all: readonly SpiritGroup[],
): string {
	if (total === null || all.length === 0) return "—";
	const groups = all.filter((g) => !g.notCounted);
	if (groups.length < all.length) {
		const left = all.filter((g) => g.notCounted).map((g) => g.reserved);
		return `${formatStat(total)} (${left.map(formatStat).join(" + ")} not counted: an item or passive already grants it)`;
	}
	if (groups.length === 1) {
		const g = groups[0] as SpiritGroup;
		return g.reservedPercent && g.reservedPercent > 0
			? `${formatStat(total)} (${g.reservedPercent}%)`
			: formatStat(total);
	}
	const breakdown = groups
		.map((g) =>
			g.reservedPercent && g.reservedPercent > 0
				? `${formatStat(g.reserved)} (${g.reservedPercent}%)`
				: formatStat(g.reserved),
		)
		.join(" + ");
	return `${formatStat(total)} (${breakdown})`;
}

/**
 * R-11h: Spirit from quest rewards the profile gives a build that does not have them, and how much the player would
 * lack without them. The amount is that of all of them; the names are only those whose own text gives Spirit.
 */
function addedQuestRows({ guide, user }: SpiritReport): string[] {
	const sides = guide ? [guide, user] : [user];
	if (!sides.some((s) => s.withoutAddedQuests)) return [];
	const cells = sides.map((s) => {
		const own = s.withoutAddedQuests;
		if (!own) return "—";
		if ("notMeasured" in own) return "not measured";
		const from = `${formatStat(s.total - own.total)} (${own.names.map(escapeCell).join(", ")} among them)`;
		return s === user && own.unreserved < 0
			? `${from}. Without those quest rewards you would be ${formatStat(-own.unreserved)} Spirit short`
			: from;
	});
	const note = guide
		? " the tool counts every quest reward on both builds |"
		: "";
	return [
		`| **From quest rewards not in the build** | ${cells.join(" | ")} |${note}`,
	];
}

function renderSpiritSection(spirit: SpiritReport): string[] {
	const userOnly = spirit.guide === undefined;
	const lines = userOnly
		? ["## Spirit", "", "| Skill | User Spirit |", "| --- | ---: |"]
		: [
				"## Spirit",
				"",
				"| Skill | Guide Spirit | User Spirit | Note |",
				"| --- | ---: | ---: | --- |",
			];
	for (const row of spirit.rows) {
		if (userOnly) {
			lines.push(
				`| ${escapeCell(row.skill)} | ${formatSpiritCell(row.userReserved, row.userGroups)} |`,
			);
		} else {
			lines.push(
				`| ${escapeCell(row.skill)} | ${formatSpiritCell(row.guideReserved, row.guideGroups)} | ${formatSpiritCell(row.userReserved, row.userGroups)} | ${escapeCell(row.note)} |`,
			);
		}
	}
	if (userOnly) {
		lines.push(
			`| **Available** | ${formatStat(spirit.user.total)} |`,
			`| **Reserved** | ${formatStat(spirit.user.reserved)} |`,
			`| **Unreserved** | ${formatStat(spirit.user.unreserved)} |`,
		);
	} else {
		const guide = spirit.guide as BuildSpirit;
		lines.push(
			`| **Available** | ${formatStat(guide.total)} | ${formatStat(spirit.user.total)} | |`,
			`| **Reserved** | ${formatStat(guide.reserved)} | ${formatStat(spirit.user.reserved)} | |`,
			`| **Unreserved** | ${formatStat(guide.unreserved)} | ${formatStat(spirit.user.unreserved)} | |`,
		);
	}
	lines.push(...addedQuestRows(spirit));
	if (spirit.warnings.length > 0) {
		lines.push("");
		for (const warning of spirit.warnings) {
			lines.push(warning);
		}
	}
	return lines;
}

const TREE_COUNTING_NOTE =
	"Main-tree passive points exclude ClassStart/AscendClassStart and subtract min(weapon set 1, weapon set 2), matching PoB2.";

const TREE_COUNTING_NOTE_3 =
	"Main-tree passive points exclude ClassStart/AscendClassStart and subtract (weapon set 1 + weapon set 2 + weapon set 3) - max(weapon set 1, weapon set 2, weapon set 3), matching PoB2.";

const TREE_PATHS_NOTE =
	"Guide paths: each one is measured whole, with every passive on the way to it. Your own paths are not measured.";

function compareNodeArrays(a: readonly number[], b: readonly number[]): number {
	const len = Math.min(a.length, b.length);
	for (let i = 0; i < len; i++) {
		const diff = (a[i] as number) - (b[i] as number);
		if (diff !== 0) return diff;
	}
	return a.length - b.length;
}

function treePathImpact(row: TreePathRow): number {
	if (!row.measured) return -1;
	return Math.max(Math.abs(row.dpsPercent ?? 0), Math.abs(row.ehpPercent ?? 0));
}

function compareTreePathRows(a: TreePathRow, b: TreePathRow): number {
	if (a.build !== b.build) return a.build === "guide" ? -1 : 1;
	if (a.build === "guide") {
		const impactDiff = treePathImpact(b) - treePathImpact(a);
		if (impactDiff !== 0) return impactDiff;
	}
	const pointsDiff = b.points - a.points;
	if (pointsDiff !== 0) return pointsDiff;
	const nameDiff = byteCompare(a.path, b.path);
	if (nameDiff !== 0) return nameDiff;
	return compareNodeArrays(a.nodeIds, b.nodeIds);
}

function formatSignedInt(value: number): string {
	return value > 0 ? `+${value}` : String(value);
}

function formatTreePathName(
	unit: Extract<ClassifiedUnit, { kind: "tree" }>,
	nodeNames: Readonly<Record<string, string>> | undefined,
	rowByKey: ReadonlyMap<string, Row>,
): string {
	const targetName =
		(unit.target !== null ? nodeNames?.[String(unit.target)]?.trim() : "") ||
		unit.name.trim();
	if (targetName.length > 0) return targetName;
	const seen = new Set<string>();
	const names: string[] = [];
	for (const id of unit.nodes) {
		const raw =
			nodeNames?.[String(id)]?.trim() ||
			rowByKey.get(`node:${id}`)?.name.trim() ||
			"";
		const label = raw.length > 0 ? raw : `node ${id}`;
		if (!seen.has(label)) {
			seen.add(label);
			names.push(label);
		}
	}
	return names.join(", ");
}

function buildTreePathRow(
	unit: Extract<ClassifiedUnit, { kind: "tree" }>,
	nodeNames: Readonly<Record<string, string>> | undefined,
	rowByKey: ReadonlyMap<string, Row>,
	mapping: WeaponSetMapping,
): TreePathRow {
	const path = withWeaponSet(
		formatTreePathName(unit, nodeNames, rowByKey),
		unit.weaponSet,
		mapping,
	);
	const build: "guide" | "user" = unit.op === "add" ? "guide" : "user";
	const points = unit.nodes.length;
	const nodeIds = [...unit.nodes];
	const note = notConnectedText(unit);
	if (unit.measuredBy === "compare") {
		// A path of one passive is its own row.
		const row = rowByKey.get(unit.rowKeys[0] ?? "");
		return {
			path,
			build,
			points,
			nodeIds,
			dpsPercent: row?.dpsPercent ?? 0,
			ehpPercent: row?.ehpPercent ?? 0,
			measured: true,
			measuredBy: "compare",
		};
	}
	if (unit.measuredBy === "loop") {
		return {
			path,
			build,
			points,
			nodeIds,
			dpsPercent: unit.dpsPct,
			ehpPercent: unit.ehpPct,
			measured: true,
			measuredBy: "loop",
		};
	}
	return {
		path,
		build,
		points,
		nodeIds,
		dpsPercent: null,
		ehpPercent: null,
		measured: false,
		measuredBy: "none",
		...(note ? { note } : {}),
	};
}

export function buildTreeReport(
	compare: CompareReport,
): TreeReport | undefined {
	if (!compare.tree) return undefined;
	const { guide, user } = compare.tree;
	const summary: TreeSummaryRow[] = [
		{
			label: "Level",
			guide: guide.level,
			user: user.level,
			difference: user.level - guide.level,
		},
		{
			label: "Passive points (main tree)",
			guide: guide.passivePoints,
			user: user.passivePoints,
			difference: user.passivePoints - guide.passivePoints,
		},
		{
			label: "Ascendancy points",
			guide: guide.ascendancyPoints,
			user: user.ascendancyPoints,
			difference: user.ascendancyPoints - guide.ascendancyPoints,
		},
		{
			label: "Weapon set 1 points",
			guide: guide.weaponSet1Points,
			user: user.weaponSet1Points,
			difference: user.weaponSet1Points - guide.weaponSet1Points,
		},
		{
			label: "Weapon set 2 points",
			guide: guide.weaponSet2Points,
			user: user.weaponSet2Points,
			difference: user.weaponSet2Points - guide.weaponSet2Points,
		},
	];
	const hasSet3 =
		guide.weaponSet3Points !== undefined || user.weaponSet3Points !== undefined;
	if (hasSet3) {
		const g3 = guide.weaponSet3Points ?? 0;
		const u3 = user.weaponSet3Points ?? 0;
		summary.push({
			label: "Weapon set 3 points",
			guide: g3,
			user: u3,
			difference: u3 - g3,
		});
	}

	const rowByKey = new Map(compare.rows.map((r) => [r.key, r]));
	const nodeNames = socketNodeNames(compare);
	const paths = compare.units
		.filter(
			(u): u is Extract<ClassifiedUnit, { kind: "tree" }> => u.kind === "tree",
		)
		.map((unit) =>
			buildTreePathRow(unit, nodeNames, rowByKey, compare.weaponSetMapping),
		)
		.sort(compareTreePathRows);
	const fresh = newPathPoints(paths);
	paths.forEach((p, i) => {
		p.newPoints = fresh[i];
	});
	const pathPoints = pathPointsNote(paths, compare.tree.nodeSets);

	return {
		guide,
		user,
		summary,
		countingNote: hasSet3 ? TREE_COUNTING_NOTE_3 : TREE_COUNTING_NOTE,
		paths,
		...(pathPoints ? { pathPoints } : {}),
		pathsNote: TREE_PATHS_NOTE,
	};
}

function renderTreeSection(tree: TreeReport): string[] {
	const lines = [
		"## Tree",
		"",
		"| Stat | Guide | User | Difference |",
		"| --- | ---: | ---: | ---: |",
	];
	for (const row of tree.summary) {
		lines.push(
			`| ${escapeCell(row.label)} | ${formatStat(row.guide)} | ${formatStat(row.user)} | ${formatSignedInt(row.difference)} |`,
		);
	}
	lines.push("", tree.countingNote, "", "### Paths only in one build", "");
	if (tree.paths.length === 0) {
		lines.push("No paths unique to one build.");
		return lines;
	}
	lines.push(
		`| Path | Build | Points | ${dpsIsAverage ? "Avg hit %" : "DPS %"} | EHP % | Measured |`,
		"| --- | --- | ---: | ---: | ---: | --- |",
	);
	for (const row of tree.paths) {
		const dpsCell = row.dpsPercent === null ? "—" : dpsCellText(row.dpsPercent);
		const ehpCell = row.ehpPercent === null ? "—" : formatPct(row.ehpPercent);
		const measuredCell = row.measured ? "yes" : (row.note ?? "no");
		lines.push(
			`| ${escapeCell(row.path)} | ${row.build} | ${pointsCell(row.points, row.newPoints)} | ${dpsCell} | ${ehpCell} | ${measuredCell} |`,
		);
	}
	if (tree.pathPoints) lines.push("", tree.pathPoints);
	lines.push("", tree.pathsNote);
	return lines;
}

function rowFlagList(row: Row): string[] {
	const flags: string[] = [];
	if (row.illegal) flags.push("illegal");
	if (row.ambiguous || (row.ambiguousKeys && row.ambiguousKeys.length > 0)) {
		flags.push("ambiguous");
	}
	if (row.flags) {
		for (const f of row.flags) {
			if (!flags.includes(f)) flags.push(f);
		}
	}
	return flags;
}

type LoopUnit = Extract<ClassifiedUnit, { measuredBy: "loop" }>;
type SwapLoopUnit = LoopUnit & { op: "add" | "remove"; note: string };

const SWAP_NOTE_RE = /^swap .+ for .+$/;
const MINUS = "\u2212";

/** R-11-zero: a row that would print +0.0 % twice and says nothing else; the "Not shown" list has it. */
const isUnflaggedZero = (e: RankedDifference): boolean =>
	isZeroDisplayedDelta(e.dpsPercent, e.ehpPercent) &&
	e.flags.length === 0 &&
	!e.ehpNotMeasured;

function nonEmptySetKey(u: LoopUnit): string | null {
	return typeof u.setKey === "string" && u.setKey.trim().length > 0
		? u.setKey
		: null;
}

function isSwapCandidate(u: LoopUnit): u is SwapLoopUnit {
	return (
		"op" in u &&
		(u.op === "add" || u.op === "remove") &&
		typeof u.note === "string" &&
		SWAP_NOTE_RE.test(u.note)
	);
}

function swapMatchKey(u: SwapLoopUnit): string {
	return JSON.stringify([
		u.kind,
		u.kind === "support" ? (u.groupKey ?? null) : null,
		nonEmptySetKey(u),
		u.note,
		u.dpsPct,
		u.ehpPct,
	]);
}

/** The group of a support or gem-level unit: its name, or its raw id without `names` (row keys keep the id). */
function groupPart(
	u: Extract<ClassifiedUnit, { kind: "support" | "gem-level" }>,
	names: ReaderNames | undefined,
): string {
	if (!names) return u.groupKey ?? "group";
	return names.group(u) || "a skill group";
}

function describeSwap(u: SwapLoopUnit, names?: ReaderNames): string {
	const base = `${u.kind} ${u.note}`;
	if (u.kind === "support" && u.groupKey) {
		return `${base} in ${groupPart(u, names)}`;
	}
	return base;
}

function uniqueNonEmpty(values: readonly string[]): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const val of values) {
		if (val && !seen.has(val)) {
			seen.add(val);
			out.push(val);
		}
	}
	return out;
}

function unitLocationPart(u: LoopUnit, names?: ReaderNames): string {
	if (u.kind === "support" || u.kind === "gem-level") {
		return groupPart(u, names);
	}
	if (u.kind === "item" || u.kind === "anoint") {
		return weaponSetPhrase(u) ?? slotLabel(u);
	}
	return "";
}

function setLocation(units: readonly LoopUnit[], names?: ReaderNames): string {
	if (units[0]?.kind === "jewel") {
		const ids = uniqueNonEmpty(
			units.map((u) => (u.kind === "jewel" ? jewelPlace(u) : "")),
		);
		if (ids.length === 0) return "";
		return `${ids.length === 1 ? "socket" : "sockets"} ${ids.join(", ")}`;
	}
	return uniqueNonEmpty(units.map((u) => unitLocationPart(u, names))).join(
		", ",
	);
}

function formatOpLabel(op: "add" | "remove" | "toggle", label: string): string {
	if (op === "remove") return `${MINUS}${label}`;
	if (op === "add") return `+${label}`;
	return label;
}

/** R-31 rule 4: `X -> X` reads as no change, so a same-name swap says it is the guide's version. */
function sameNameSwap(
	user: { name: string } | null,
	guide: { name: string } | null,
	label: string,
): string {
	return user && guide && user.name === guide.name
		? `${label} (guide's version)`
		: label;
}

function formatItemChange(
	user: { name: string } | null,
	guide: { name: string } | null,
	fallback: string,
): string {
	if (user && !guide) return `${MINUS}${user.name}`;
	if (!user && guide) return `+${guide.name}`;
	if (user && guide)
		return sameNameSwap(user, guide, `${user.name} -> ${guide.name}`);
	return fallback;
}

/** R-08-toggle: the gem, with "(disabled)" on the side that has it disabled; both sides for a toggle. */
function supportLabel(u: SupportUnit): string {
	const sides = [u.user, u.guide].flatMap((g) => (g ? [gemSideName(g)] : []));
	return sides.length > 0 ? sides.join(" -> ") : u.name;
}

/** R-08-group-toggle: as `supportLabel`, for a whole group. */
function skillGroupLabel(
	u: Extract<ClassifiedUnit, { kind: "skill-group" }>,
): string {
	const name = u.name || u.key || "unnamed";
	const sides = [u.user, u.guide].flatMap((g) =>
		g ? [groupSideName(name, g)] : [],
	);
	return sides.length > 0 ? sides.join(" -> ") : name;
}

function describeSetMember(
	u: LoopUnit,
	nodeNames?: NodeNames,
	names?: ReaderNames,
): string {
	switch (u.kind) {
		case "support":
			return formatOpLabel(u.op, supportLabel(u));
		case "skill-group":
			return formatOpLabel(u.op, u.name || u.key || "unnamed");
		case "tree":
			return formatOpLabel(u.op, treeUnitLabel(u, names?.nodes ?? nodeNames));
		case "ascendancy":
			return formatOpLabel(u.op, u.name);
		case "item":
			return formatItemChange(u.user, u.guide, slotLabel(u));
		case "jewel":
			return formatItemChange(u.user, u.guide, `socket ${jewelPlace(u)}`);
		case "anoint":
			return `+${u.notable}`;
		case "gem-level":
			return `${u.name} (${u.causes.join(", ")})`;
		case "attribute":
			return `${u.name} ${u.user ?? "none"} -> ${u.guide ?? "none"}`;
		case "passive-choice":
			return `${u.name} ${u.user.name} -> ${u.guide.name}`;
		case "config":
			return names?.config(u.key) ?? `\`${u.key}\``;
		case "custom-mods":
			return "custom-mods";
		case "weapon-set-node":
			return `${weaponSetNodeLabel(u, nodeNames)} (yours ${allocModeLabel(u.user)}, guide ${allocModeLabel(u.guide)})`;
		case "weapon-set-group":
			return u.name || u.key || "unnamed";
	}
}

function describeSet(
	units: readonly LoopUnit[],
	nodeNames?: NodeNames,
	names?: ReaderNames,
): string {
	const first = units[0] as LoopUnit;
	const location = setLocation(units, names);
	const members = units
		.map((u) => describeSetMember(u, nodeNames, names))
		.join(", ");
	const prefix = location
		? `${first.kind} set in ${location}`
		: `${first.kind} set`;
	return `${prefix}: ${members}`;
}

type CollectedLoopSetItem = {
	kind: "set";
	setKey: string;
	units: LoopUnit[];
};

type CollectedLoopItem =
	| CollectedLoopSetItem
	| { kind: "swap"; unit: SwapLoopUnit }
	| { kind: "single"; unit: LoopUnit };

function pairOrPushSwap(
	u: SwapLoopUnit,
	collected: CollectedLoopItem[],
	pendingSwaps: Map<string, { op: "add" | "remove"; idx: number }[]>,
): void {
	const mKey = swapMatchKey(u);
	const bucket = pendingSwaps.get(mKey);
	const opposite = u.op === "add" ? "remove" : "add";
	const partnerPos = bucket?.findIndex((p) => p.op === opposite) ?? -1;
	if (bucket && partnerPos >= 0) {
		const partner = bucket.splice(partnerPos, 1)[0];
		if (partner !== undefined) {
			collected[partner.idx] = { kind: "swap", unit: u };
		}
		return;
	}
	const idx = collected.length;
	collected.push({ kind: "single", unit: u });
	if (bucket) {
		bucket.push({ op: u.op, idx });
	} else {
		pendingSwaps.set(mKey, [{ op: u.op, idx }]);
	}
}

function isRankedLoopUnit(u: ClassifiedUnit): u is LoopUnit {
	if (u.measuredBy !== "loop" || u.outsideMetric) return false;
	const effectiveEhp =
		u.ehpNotMeasured && u.ehpNotMeasuredSet === undefined ? 0 : u.ehpPct;
	// R-08-swap: a main skill change is shown even when both deltas round to 0.0 %.
	return (
		u.mainSkillChange !== undefined ||
		!isZeroDisplayedDelta(u.dpsPct, effectiveEhp)
	);
}

function collectRankableLoopItems(
	units: readonly ClassifiedUnit[],
): CollectedLoopItem[] {
	const collected: CollectedLoopItem[] = [];
	const setsByKey = new Map<string, CollectedLoopSetItem>();
	const pendingSwaps = new Map<
		string,
		{ op: "add" | "remove"; idx: number }[]
	>();
	for (const u of units) {
		if (!isRankedLoopUnit(u)) continue;
		const setKey = nonEmptySetKey(u);
		if (setKey !== null) {
			const existing = setsByKey.get(setKey);
			if (existing) {
				existing.units.push(u);
			} else {
				const item: CollectedLoopSetItem = {
					kind: "set",
					setKey,
					units: [u],
				};
				setsByKey.set(setKey, item);
				collected.push(item);
			}
			continue;
		}
		if (isSwapCandidate(u)) {
			pairOrPushSwap(u, collected, pendingSwaps);
		} else {
			collected.push({ kind: "single", unit: u });
		}
	}
	return collected;
}

function recordSkillGroupEntry(
	unit: ClassifiedUnit,
	entry: RankedDifference,
	skillEntryByName: Map<string, RankedDifference>,
	removeSkillEntriesByName: Map<string, RankedDifference[]>,
): void {
	if (
		unit.kind !== "skill-group" ||
		(unit.op !== "add" && unit.op !== "remove") ||
		!unit.name
	) {
		return;
	}
	if (!skillEntryByName.has(unit.name)) {
		skillEntryByName.set(unit.name, entry);
	}
	if (unit.op === "remove") {
		const list = removeSkillEntriesByName.get(unit.name);
		if (list) list.push(entry);
		else removeSkillEntriesByName.set(unit.name, [entry]);
	}
}

/** Unit flags a ranked loop entry repeats as they are. */
const SHOWN_UNIT_FLAGS = ["partial-guide-skipped-support", "illegal"];

function buildLoopEntry(
	item: CollectedLoopItem,
	keyCounts: Map<string, number>,
	nodeNames: NodeNames | undefined,
	isPartialGuide: boolean,
	names: ReaderNames,
): { entry: RankedDifference; units: readonly LoopUnit[] } {
	const units = item.kind === "set" ? item.units : [item.unit];
	const first = units[0] as LoopUnit;
	const nameOf = (n?: ReaderNames): string =>
		item.kind === "set"
			? describeSet(item.units, nodeNames, n)
			: item.kind === "swap"
				? describeSwap(item.unit, n)
				: describeUnit(item.unit, nodeNames, undefined, n);
	// The key keeps the raw ids (ties sort by it, saved checklists use it); only the name is for reading.
	const baseKey = `loop:${nameOf()}`;
	// A gem-level row reads like its card.
	const shownName =
		item.kind === "single" && item.unit.kind === "gem-level"
			? `Gem level: ${item.unit.name}`
			: (item.kind === "single" && placedCharmName(item.unit)) || nameOf(names);
	const count = (keyCounts.get(baseKey) ?? 0) + 1;
	keyCounts.set(baseKey, count);
	const key = count === 1 ? baseKey : `${baseKey}#${count}`;
	const flags: string[] = [];
	if (item.kind === "set") {
		flags.push(item.setKey);
		const disagrees = item.units.some(
			(m) => m.dpsPct !== first.dpsPct || m.ehpPct !== first.ehpPct,
		);
		if (disagrees) flags.push("set members disagree");
	}
	if (
		isPartialGuide &&
		units.some((m) => m.kind === "item" && m.slot.startsWith("Weapon "))
	) {
		flags.push("partial-guide-understated");
	}
	flags.push(
		...SHOWN_UNIT_FLAGS.filter((f) => units.some((m) => m.flags?.includes(f))),
	);
	// R-08-group-toggle: the Spirit warning.
	if (first.kind === "skill-group" && first.op === "toggle")
		flags.push(...(first.flags ?? []));
	if (units.some((m) => m.kind === "item" && m.overGuideLimit)) {
		flags.push(OVER_GUIDE_LIMIT_NOTE);
	}
	const change = units.find((m) => m.mainSkillChange)?.mainSkillChange;
	if (change) flags.push(mainSkillChangeFlag(change));
	// R-08-kept-passives: "N passives depend on this jewel".
	const kept = units.find((m) => m.kind === "jewel" && m.note)?.note;
	if (kept) flags.push(kept);
	const needs = units.find((m) => m.offHandNeeds)?.offHandNeeds;
	if (needs) flags.push(offHandLeavesFlag(needs));
	const guideSkill = units.find((m) => m.guideSkill)?.guideSkill;
	if (guideSkill) flags.push(guideSkillFlag(guideSkill));
	const notMeasured = units.find((m) => m.ehpNotMeasured);
	const partialItemEhp = isPartialGuide && units.some((m) => m.kind === "item");
	const ehpNotMeasured = partialItemEhp || notMeasured !== undefined;
	const ehpNotMeasuredSet = partialItemEhp
		? undefined
		: notMeasured?.ehpNotMeasuredSet;
	const tagUnit = partialItemEhp
		? ({
				...first,
				ehpNotMeasured: true as const,
				ehpNotMeasuredSet: undefined,
			} as LoopUnit)
		: (notMeasured ?? first);
	const entry: RankedDifference = {
		source: "loop",
		key,
		name: shownName,
		category: first.kind,
		dpsPercent: first.dpsPct,
		ehpPercent: first.ehpPct,
		flags,
		tag: loopFigures(kept ? { ...tagUnit, note: undefined } : tagUnit),
		...(guideSkill ? { guideSkill } : {}),
		...(ehpNotMeasured
			? {
					ehpNotMeasured: true as const,
					...(ehpNotMeasuredSet !== undefined ? { ehpNotMeasuredSet } : {}),
				}
			: {}),
	};
	return { entry, units };
}

function buildLoopRankedDifferences(
	units: readonly ClassifiedUnit[],
	nodeNames: NodeNames | undefined,
	isPartialGuide: boolean,
	names: ReaderNames,
): {
	entries: RankedDifference[];
	entryUnits: Map<RankedDifference, readonly LoopUnit[]>;
	skillEntryByName: Map<string, RankedDifference>;
	removeSkillEntriesByName: Map<string, RankedDifference[]>;
} {
	const collected = collectRankableLoopItems(units);
	const keyCounts = new Map<string, number>();
	const skillEntryByName = new Map<string, RankedDifference>();
	const removeSkillEntriesByName = new Map<string, RankedDifference[]>();
	const entryUnits = new Map<RankedDifference, readonly LoopUnit[]>();
	const entries = collected.map((item) => {
		const { entry, units: itemUnits } = buildLoopEntry(
			item,
			keyCounts,
			nodeNames,
			isPartialGuide,
			names,
		);
		entryUnits.set(entry, itemUnits);
		entry.unitIndexes = units.flatMap((u, i) =>
			itemUnits.includes(u as LoopUnit) ? [i] : [],
		);
		for (const u of itemUnits) {
			recordSkillGroupEntry(
				u,
				entry,
				skillEntryByName,
				removeSkillEntriesByName,
			);
		}
		return entry;
	});
	return { entries, entryUnits, skillEntryByName, removeSkillEntriesByName };
}

/** A folded config row's figures: "DPS +3.0 %", "EHP -2.0 %" or both. */
function foldedConfigDelta(row: Row): string {
	const parts: string[] = [];
	if (!dpsNotMeasured && Number(row.dpsPercent.toFixed(1)) !== 0) {
		parts.push(dpsPhrase(row.dpsPercent));
	}
	if (Number(row.ehpPercent.toFixed(1)) !== 0) {
		parts.push(`EHP ${formatPct(row.ehpPercent)}`);
	}
	return parts.length > 0
		? parts.join(", ")
		: `${dpsPhrase(row.dpsPercent)}, EHP ${formatPct(row.ehpPercent)}`;
}

/** Adds a flag whose raw text holds an internal id, with the words the reader sees instead. */
function pushFlag(entry: RankedDifference, raw: string, label: string): void {
	entry.flags.push(raw);
	entry.flagLabels = { ...entry.flagLabels, [raw]: label };
}

function registerCompareSkillEntries(
	units: readonly ClassifiedUnit[],
	compareEntryByKey: ReadonlyMap<string, RankedDifference>,
	skillEntryByName: Map<string, RankedDifference>,
	removeSkillEntriesByName: Map<string, RankedDifference[]>,
): void {
	for (const unit of units) {
		if (
			unit.kind !== "skill-group" ||
			(unit.op !== "add" && unit.op !== "remove") ||
			!unit.name ||
			unit.measuredBy !== "compare"
		) {
			continue;
		}
		const entry = unit.rowKeys
			.map((rk) => compareEntryByKey.get(rk))
			.find((e): e is RankedDifference => e !== undefined);
		if (!entry) continue;
		if (!skillEntryByName.has(unit.name)) {
			skillEntryByName.set(unit.name, entry);
		}
		if (unit.op === "remove") {
			const list = removeSkillEntriesByName.get(unit.name);
			if (list) list.push(entry);
			else removeSkillEntriesByName.set(unit.name, [entry]);
		}
	}
}

function flagUserOnlySpiritRemovals(
	spirit: SpiritReport | undefined,
	removeSkillEntriesByName: ReadonlyMap<string, RankedDifference[]>,
): void {
	if (!spirit?.guide) return;
	const guideOnly = spirit.rows
		.filter((r) => r.side === "guide" && r.guideReserved !== null)
		.map((r) => `${r.skill} (${formatStat(r.guideReserved as number)})`);
	if (guideOnly.length === 0) return;
	const flag = `guide spends Spirit on: ${guideOnly.join(", ")}`;
	for (const row of spirit.rows) {
		if (row.side !== "user") continue;
		for (const entry of removeSkillEntriesByName.get(row.skill) ?? []) {
			entry.flags.push(flag);
		}
	}
}

function foldSkillConfigRows(
	units: readonly ClassifiedUnit[],
	rowByKey: ReadonlyMap<string, Row>,
	skillEntryByName: ReadonlyMap<string, RankedDifference>,
): Set<string> {
	const foldedRowKeys = new Set<string>();
	for (const unit of units) {
		if (
			unit.kind !== "config" ||
			unit.measuredBy !== "compare" ||
			!unit.ifSkill?.length
		) {
			continue;
		}
		const target = unit.ifSkill
			.map((skill) => skillEntryByName.get(skill))
			.find((entry): entry is RankedDifference => entry !== undefined);
		if (!target) continue;
		for (const rk of unit.rowKeys) {
			const row = rowByKey.get(rk);
			if (!row) continue;
			foldedRowKeys.add(rk);
			const delta = foldedConfigDelta(row);
			pushFlag(
				target,
				`folded ${row.key} (${delta})`,
				`its PoB config option "${parseConfigRowName(row.name)?.label ?? row.name.trim()}" (${delta})`,
			);
		}
	}
	return foldedRowKeys;
}

function addUnique(
	map: Map<string, string[]>,
	key: string,
	value: string,
): void {
	const list = map.get(key);
	if (!list) map.set(key, [value]);
	else if (!list.includes(value)) list.push(value);
}

function flagAmbiguousReplacementRows(
	units: readonly ClassifiedUnit[],
	compareEntryByKey: ReadonlyMap<string, RankedDifference>,
): void {
	for (const unit of units) {
		if (
			unit.kind === "item" &&
			unit.measuredBy === "none" &&
			unit.reason === "ambiguous-replacement"
		) {
			const entry = compareEntryByKey.get(`slot:${unit.slot}`);
			if (entry && !entry.flags.includes("ambiguous-replacement")) {
				entry.flags.push("ambiguous-replacement");
			}
		}
	}
}

function isReconciledLoopRowKey(rk: string): boolean {
	return rk.startsWith("group:") || rk.startsWith("slot:");
}

function isLoopClaimingUnit(
	unit: ClassifiedUnit,
): unit is LoopUnit & { rowKeys: string[] } {
	return unit.measuredBy === "loop" && (unit.rowKeys?.length ?? 0) > 0;
}

function excludeClaimedGroupRows(
	claimedKeys: readonly string[],
	excludedCompareKeys: Set<string>,
): void {
	for (const rk of claimedKeys) {
		if (rk.startsWith("group:")) excludedCompareKeys.add(rk);
	}
}

/**
 * R-17j: a loop unit claiming a Compare `group:` row carries that row's difference, so the row is
 * not ranked a second time. Compare `slot:` rows are different: the ranked-rows invariant
 * (`tests/engine/report-render.test.ts`) keeps every nonzero Compare row ranked, so a claimed
 * `slot:` row is never excluded here; its claiming loop entry folds instead (see
 * `foldSlotClaimingLoopEntries`).
 */
function collectLoopClaimedRows(
	units: readonly ClassifiedUnit[],
	excludedCompareKeys: Set<string>,
	nodeNames: NodeNames | undefined,
	names: ReaderNames,
): Map<string, Map<string, string>> {
	const unrankedByRow = new Map<string, Map<string, string>>();
	for (const unit of units) {
		if (!isLoopClaimingUnit(unit)) continue;
		const claimedKeys = unit.rowKeys.filter(isReconciledLoopRowKey);
		if (claimedKeys.length === 0) continue;
		if (isRankedLoopUnit(unit)) {
			excludeClaimedGroupRows(claimedKeys, excludedCompareKeys);
			continue;
		}
		const setKey = nonEmptySetKey(unit);
		const raw = setKey ?? describeUnit(unit, nodeNames);
		const label = setKey
			? readableFlag(setKey)
			: describeUnit(unit, nodeNames, undefined, names);
		for (const rk of claimedKeys) {
			const byRaw = unrankedByRow.get(rk) ?? new Map<string, string>();
			byRaw.set(raw, label);
			unrankedByRow.set(rk, byRaw);
		}
	}
	return unrankedByRow;
}

function claimedSlotRowKeys(units: readonly LoopUnit[]): string[] {
	const claimed = new Set<string>();
	for (const unit of units) {
		for (const rk of unit.rowKeys ?? []) {
			if (rk.startsWith("slot:")) claimed.add(rk);
		}
	}
	return [...claimed];
}

/**
 * Item claims (R-08-anoint, Kalandra slotsets): a ranked loop entry whose member units claim a
 * nonzero Compare `slot:` row folds out of the ranked lists, and each claimed row keeps its own
 * numbers and gains a `loop:` flag with the folded entry's name and deltas, so one difference is
 * ranked once and no loop number is lost. `ranked`: the whole changes that stay an entry (R-11-whole-change).
 */
function foldSlotClaimingLoopEntries(
	loopEntries: readonly RankedDifference[],
	entryUnits: ReadonlyMap<RankedDifference, readonly LoopUnit[]>,
	compareEntryByKey: ReadonlyMap<string, RankedDifference>,
	ranked: ReadonlySet<RankedDifference>,
): {
	folded: Set<RankedDifference>;
	flagsBySlotKey: Map<string, string[]>;
} {
	const folded = new Set<RankedDifference>();
	const flagsBySlotKey = new Map<string, string[]>();
	for (const entry of loopEntries) {
		if (ranked.has(entry)) continue;
		const keptClaimed = claimedSlotRowKeys(entryUnits.get(entry) ?? []).filter(
			(k) => compareEntryByKey.has(k),
		);
		if (keptClaimed.length === 0) continue;
		folded.add(entry);
		const notes = (entryUnits.get(entry) ?? []).map((u) => u.note);
		const extras = entry.flags.length > 0 ? `, ${entry.flags.join(", ")}` : "";
		const ehpPart = entry.ehpNotMeasured
			? ehpNotMeasuredText(entry.ehpNotMeasuredSet)
			: `EHP ${formatPct(entry.ehpPercent)}`;
		const flag = `loop: ${entry.name} (${dpsPhrase(entry.dpsPercent)}, ${ehpPart}${extras})`;
		for (const rk of keptClaimed) {
			const row = compareEntryByKey.get(rk);
			// R-08-anoint: the row already holds this very number and says why.
			if (
				notes.some((n) => n !== undefined && row?.flags.includes(n)) &&
				row?.dpsPercent === entry.dpsPercent &&
				row.ehpPercent === entry.ehpPercent
			)
				continue;
			addUnique(flagsBySlotKey, rk, flag);
		}
	}
	return { folded, flagsBySlotKey };
}

function reconcileLoopClaimedRows(
	units: readonly ClassifiedUnit[],
	compareEntryByKey: ReadonlyMap<string, RankedDifference>,
	excludedCompareKeys: Set<string>,
	nodeNames: NodeNames | undefined,
	names: ReaderNames,
): void {
	const unrankedByRow = collectLoopClaimedRows(
		units,
		excludedCompareKeys,
		nodeNames,
		names,
	);
	for (const [rk, labels] of unrankedByRow) {
		if (excludedCompareKeys.has(rk)) continue;
		const entry = compareEntryByKey.get(rk);
		if (!entry) continue;
		for (const [raw, label] of labels) {
			pushFlag(entry, `loop unranked: ${raw}`, `loop unranked: ${label}`);
		}
	}
}

/** R-11-whole-change: the ring pair as an entry of its own reads as what the player does. */
const BOTH_RINGS_SET = /^item set in Ring \d, Ring \d: /;
const BOTH_RINGS = "Both rings: ";

export function buildRankedDifferences(
	compare: CompareReport,
	spirit?: SpiritReport,
): RankedDifference[] {
	setDpsStatMode(compare.dpsStat);
	const isPartialGuide = compare.basis.guideSource === "build-file";
	const names = readerNames(compare);
	const resolvedSpirit = spirit ?? buildSpiritReport(compare);
	const nonzeroRows = compare.rows.filter(
		(r) =>
			!r.zero &&
			!r.locked &&
			!r.partialGuideExcluded &&
			!(
				isPartialGuide &&
				(r.key.startsWith("jewel:") || r.key.startsWith("config:quest"))
			),
	);
	const rowByKey = new Map(nonzeroRows.map((r) => [r.key, r]));
	const compareEntries: RankedDifference[] = nonzeroRows.map((row) => {
		const flags = rowFlagList(row);
		if (
			isPartialGuide &&
			row.key.startsWith("slot:Weapon ") &&
			!flags.includes("partial-guide-understated")
		) {
			flags.push("partial-guide-understated");
		}
		const ehpNotMeasured =
			row.ehpNotMeasured || (isPartialGuide && row.key.startsWith("slot:"));
		return {
			source: "compare",
			key: row.key,
			name: rowDisplayName(row),
			category: row.category,
			dpsPercent: row.dpsPercent,
			ehpPercent: row.ehpPercent,
			flags,
			...(row.grantedBy ? { grantedBy: row.grantedBy } : {}),
			...(ehpNotMeasured ? { ehpNotMeasured: true as const } : {}),
			...(row.ehpNotMeasuredSet !== undefined && !isPartialGuide
				? { ehpNotMeasuredSet: row.ehpNotMeasuredSet }
				: {}),
			...(row.guideSkill !== undefined ? { guideSkill: row.guideSkill } : {}),
		};
	});
	const compareEntryByKey = new Map(compareEntries.map((e) => [e.key, e]));
	const {
		entries: loopEntries,
		entryUnits,
		skillEntryByName,
		removeSkillEntriesByName,
	} = buildLoopRankedDifferences(
		compare.units,
		compare.tree?.nodeNames,
		isPartialGuide,
		names,
	);
	for (const [entry, [unit]] of entryUnits)
		if (unit?.kind === "tree") entry.name = pathTitle(unit, compare);
	registerCompareSkillEntries(
		compare.units,
		compareEntryByKey,
		skillEntryByName,
		removeSkillEntriesByName,
	);
	const foldedRowKeys = foldSkillConfigRows(
		compare.units,
		rowByKey,
		skillEntryByName,
	);
	flagUserOnlySpiritRemovals(resolvedSpirit, removeSkillEntriesByName);
	flagAmbiguousReplacementRows(compare.units, compareEntryByKey);
	const mainSkillInSet3 = compare.basis.mainSkillWeaponSet === 3;
	const excludedCompareKeys = new Set<string>([
		...foldedRowKeys,
		...pathPartRows(compare.units),
	]);
	for (const row of nonzeroRows) {
		if (isSwapSlotRowKey(row.key, compare.weaponSetMapping, mainSkillInSet3)) {
			excludedCompareKeys.add(row.key);
		}
	}
	reconcileLoopClaimedRows(
		compare.units,
		compareEntryByKey,
		excludedCompareKeys,
		compare.tree?.nodeNames,
		names,
	);
	const wholeChanges = findWholeChanges(
		loopEntries,
		(whole) =>
			[
				...new Set(
					(entryUnits.get(whole) ?? []).flatMap((u) => u.rowKeys ?? []),
				),
			].flatMap((k) => {
				const row = compareEntryByKey.get(k);
				return row && !excludedCompareKeys.has(k) ? [row] : [];
			}),
		compare,
		verdictOf,
	);
	for (const { whole } of wholeChanges)
		whole.name = whole.name.replace(BOTH_RINGS_SET, BOTH_RINGS);
	const inWholeChange = new Set(wholeChanges.flatMap((c) => c.parts));
	const { folded: foldedLoopEntries, flagsBySlotKey } =
		foldSlotClaimingLoopEntries(
			loopEntries,
			entryUnits,
			compareEntryByKey,
			new Set(wholeChanges.map((c) => c.whole)),
		);
	for (const [rk, flags] of flagsBySlotKey) {
		const entry = compareEntryByKey.get(rk);
		if (!entry) continue;
		for (const flag of flags) {
			if (!entry.flags.includes(flag)) entry.flags.push(flag);
		}
	}
	const keptCompare = compareEntries.filter(
		(e) =>
			!excludedCompareKeys.has(e.key) &&
			(inWholeChange.has(e) || !isUnflaggedZero(e)),
	);
	const keptLoop =
		foldedLoopEntries.size > 0
			? loopEntries.filter((e) => !foldedLoopEntries.has(e))
			: loopEntries;
	const ranked = [...keptCompare, ...keptLoop].sort(compareRowsByAbsImpact);
	const guideSetsByVar = new Map(
		compare.config.map((c) => [c.key, c.setBy !== "user"]),
	);
	const ailments = ailmentsInDps(compare, "user");
	ranked.forEach((entry) => {
		if (entry.key.startsWith("config:quest")) {
			entry.quest = guideSetsByVar.get(entry.key.slice("config:".length))
				? "guide-sets"
				: "guide-unset";
		}
		entry.verdict = verdictOf(entry);
		const metric = dominantMetric(entry) ?? "dps";
		const unread = unreadLines(
			entryUnits.get(entry) ?? rowUnits(entry.key, compare),
			entry.verdict,
			metric,
			metric === "dps" ? entry.dpsPercent : entry.ehpPercent,
			ailments,
		);
		if (unread) {
			entry.unread = unread;
			entry.verdict = verdictOf(entry);
		}
		const row = entry.source === "compare" ? rowByKey.get(entry.key) : null;
		attachUsable(entry, row ? [row] : (entryUnits.get(entry) ?? []));
	});
	const unitsOf = (e: RankedDifference) =>
		entryUnits.get(e) ??
		(/^(node:|jewel:|slot:Charm )/.test(e.key) ? rowUnits(e.key, compare) : []);
	markOneOf(ranked, unitsOf, compare);
	// After `markOneOf`: "Only one fits" next to an adopted jewel set denies it as a loss does.
	const jewelSetChanges = findWholeChanges(
		loopEntries,
		(whole) =>
			(entryUnits.get(whole) ?? []).flatMap((u) => {
				const row =
					u.kind === "jewel"
						? compareEntryByKey.get(`jewel:${u.nodeId}`)
						: undefined;
				return row && keptCompare.includes(row) ? [row] : [];
			}),
		compare,
		(e) => e.verdict,
	);
	const markedChanges = markWholeChanges([...wholeChanges, ...jewelSetChanges]);
	annotateConditions(ranked, entryUnits, compare);
	const mergedSupports = markSameSupportDuplicates(ranked, entryUnits);
	mergeContainedPaths(
		ranked,
		(all) => {
			const { top, keepYours, noVerdict } = selectHeadlines(all);
			return [...top, ...keepYours, ...noVerdict];
		},
		unitsOf,
	);
	const heads = selectHeadlines(ranked);
	const headlined = [
		...heads.top,
		...heads.keepYours,
		...heads.noVerdict,
		...heads.configChecks,
	];
	const cards = ranked.filter((e) => headlined.includes(e));
	const shared = sharedPointRemarks(cards, unitsOf, compare);
	const sameSocket = sameSocketRemarks(cards, unitsOf);
	headlined.forEach((entry) => {
		entry.detail = buildEntryDetail(
			entry,
			compare,
			entryUnits.get(entry),
			rowByKey.get(entry.key),
		);
		if (entry.name.startsWith(BOTH_RINGS))
			entry.detail.label = `Both rings (${entry.detail.label})`;
		const remarks = entryRemarks(entry, compare);
		if (remarks.length > 0) entry.detail.remarks = remarks;
		addCardNotes(entry, compare, [
			pathCostRemark(unitsOf(entry)),
			shared.get(entry),
			sameSocket.get(entry),
		]);
	});
	noteMergedSupportGroups(
		mergedSupports,
		(e) => supportIdea(e, entryUnits.get(e))?.group,
		headlined,
		(e) => buildEntryDetail(e, compare, entryUnits.get(e), rowByKey.get(e.key)),
	);
	disambiguateCardLabels(headlined);
	tellPieces(
		markedChanges,
		compare,
		(e) =>
			`${dpsPhrase(e.dpsPercent)}, ${e.ehpNotMeasured ? ehpNotMeasuredText(e.ehpNotMeasuredSet) : `EHP ${formatPct(e.ehpPercent)}`}`,
	);
	const finalRanked = collapseSameGroupSupports(
		ranked,
		mergedSupports,
		(e) => supportIdea(e, entryUnits.get(e))?.group,
	);
	linkSupportSetRows(tableGroups(finalRanked).changes, entryUnits);
	return finalRanked;
}

/** R-10d, R-11i, R-11l, R-11m: what the card's number rests on; a gain that is not one in every state the build asks for is not "adopt". */
function addCardNotes(
	entry: RankedDifference,
	compare: CompareReport,
	pathRemarks: readonly (string | undefined)[],
): void {
	const checked = cardNotes(entry, compare);
	const { depends } = checked;
	const remarks = [
		...pathRemarks.filter((r) => r !== undefined),
		...checked.remarks,
		...uncountedNote(entry.unread),
	];
	const noVerdict = noVerdictText(entry, dominantMetric(entry) ?? "dps");
	if (noVerdict) entry.noVerdict = noVerdict;
	if (depends) {
		entry.verdict = "depends";
		entry.depends = depends;
	}
	if (entry.detail && remarks.length > 0)
		entry.detail.remarks = [...(entry.detail.remarks ?? []), ...remarks];
	const instead = depends ?? noVerdict;
	const notes = [...(instead ? [instead] : []), ...remarks];
	if (notes.length > 0) entry.cardNotes = notes;
}

/**
 * A support gem swapped alone (Compare `support:N:Gem` row) and the same gem inside its group's support-set
 * loop row are both ranked, with different, correct values. Records each row's rank in the other's
 * `relatedRanks` (same guide group, via the loop members' claimed `support:` row keys). No value or order changes.
 */
function linkSupportSetRows(
	ranked: readonly RankedDifference[],
	entryUnits: ReadonlyMap<RankedDifference, readonly LoopUnit[]>,
): void {
	const rankByKey = new Map<string, number>();
	ranked.forEach((e, i) => {
		if (e.source === "compare" && SUPPORT_ROW_KEY.test(e.key))
			rankByKey.set(e.key, i + 1);
	});
	const add = (e: RankedDifference, rank: number): void => {
		const list = e.relatedRanks ?? [];
		if (!list.includes(rank)) list.push(rank);
		e.relatedRanks = list.sort((a, b) => a - b);
	};
	ranked.forEach((loop, i) => {
		if (loop.source !== "loop") return;
		const units = entryUnits.get(loop) ?? [];
		if (units.length < 2 || units.some((u) => u.kind !== "support")) return;
		for (const u of units) {
			for (const rk of u.rowKeys ?? []) {
				const rank = rankByKey.get(rk);
				if (rank === undefined) continue;
				add(loop, rank);
				add(ranked[rank - 1] as RankedDifference, i + 1);
			}
		}
	});
}

/** Short note for a row with `relatedRanks`; the Markdown flags cell (and so the HTML) shows it. */
function relatedNotes(
	entry: RankedDifference,
	ranked: readonly RankedDifference[],
): string[] {
	if (!entry.relatedRanks || entry.relatedRanks.length === 0) return [];
	if (entry.source === "compare") {
		return [
			`also in the support-set row ${entry.relatedRanks.map((r) => `#${r}`).join(" / ")}`,
		];
	}
	return [
		`single-swap rows: ${entry.relatedRanks
			.map((r) => `#${r} (${ranked[r - 1]?.name ?? ""})`)
			.join(" / ")}`,
	];
}

const TABLE_MERGE_MAX_PP = 0.1;

/**
 * R-11-table-merge: reuse the card-merge grouping (`markSameSupportDuplicates` + `supportIdea`) to drop
 * the lower-ranked row when a loop entry and a Compare `support:` row represent the same support gem,
 * verdict and guide group and their DPS and EHP differ by at most 0.1 pp. Records `mergedFrom` on the kept row.
 */
function collapseSameGroupSupports(
	ranked: RankedDifference[],
	merged: ReadonlyMap<
		RankedDifference,
		readonly { entry: RankedDifference; group: string }[]
	>,
	groupOf: (e: RankedDifference) => string | undefined,
): RankedDifference[] {
	const dropped = new Set<RankedDifference>();
	for (const [primary, list] of merged) {
		const primaryGroup = groupOf(primary);
		if (primaryGroup === undefined) continue;
		for (const { entry, group } of list) {
			if (group !== primaryGroup || entry.source === primary.source) continue;
			if (
				Math.abs(entry.dpsPercent - primary.dpsPercent) >
					TABLE_MERGE_MAX_PP + 1e-9 ||
				Math.abs(entry.ehpPercent - primary.ehpPercent) >
					TABLE_MERGE_MAX_PP + 1e-9
			) {
				continue;
			}
			primary.mergedFrom = entry.key;
			dropped.add(entry);
		}
	}
	return dropped.size > 0 ? ranked.filter((e) => !dropped.has(e)) : ranked;
}

const SUPPORT_ROW_KEY = /^support:(\d+):(.+)$/;

/** What a support entry is: the gem and the guide group it is added to (Compare row or loop unit alike). */
function supportIdea(
	e: RankedDifference,
	members: readonly LoopUnit[] | undefined,
): { gem: string; group: string } | undefined {
	if (e.source === "compare") {
		const m = SUPPORT_ROW_KEY.exec(e.key);
		return m ? { gem: m[2] as string, group: `g${m[1]}` } : undefined;
	}
	const u = members?.length === 1 ? members[0] : undefined;
	if (!u || u.kind !== "support" || u.op === "toggle" || u.note)
		return undefined;
	const rowGroup = (u.rowKeys ?? [])
		.map((k) => SUPPORT_ROW_KEY.exec(k)?.[1])
		.find((g) => g !== undefined);
	return {
		gem: u.name,
		group:
			rowGroup !== undefined
				? `g${rowGroup}`
				: `${u.groupKey ?? ""}#${u.groupOccurrence ?? 0}`,
	};
}

/**
 * R-11-top-merge: the same support gem with the same adopt / keep-yours verdict, as a Compare `support:` row
 * or a loop unit alike, is one idea; the first (best) entry keeps the card, the others point at it via
 * `mergedInto` (its key, or its name for a loop entry). Every entry stays in `rankedDifferences`; only the
 * headline lists skip the duplicates. Returns each card's merged entries with their group.
 */
function annotateConditions(
	ranked: readonly RankedDifference[],
	entryUnits: ReadonlyMap<RankedDifference, readonly ClassifiedUnit[]>,
	compare: CompareReport,
): void {
	const keys: string[] = [];
	const unitsOf = (e: RankedDifference) =>
		e.source === "loop" ? (entryUnits.get(e) ?? []) : rowUnits(e.key, compare);
	const inARow = {
		units: new Set(ranked.flatMap(unitsOf)),
		keys: new Set(ranked.map((e) => e.key)),
	};
	for (const entry of ranked) {
		const note =
			entry.verdict === "check-config"
				? conditionNote(entry, compare, inARow)
				: undefined;
		if (!note) continue;
		entry.condition = note;
		keys.push(entry.key);
	}
	for (const entry of ranked) {
		if (entry.verdict === "check-config") continue;
		const uncounted = uncountedConditions(unitsOf(entry), keys, compare);
		if (uncounted) Object.assign(entry, uncounted);
	}
}

function markSameSupportDuplicates(
	ranked: readonly RankedDifference[],
	entryUnits: ReadonlyMap<RankedDifference, readonly LoopUnit[]>,
): Map<RankedDifference, { entry: RankedDifference; group: string }[]> {
	const first = new Map<string, { entry: RankedDifference; group: string }>();
	const merged = new Map<
		RankedDifference,
		{ entry: RankedDifference; group: string }[]
	>();
	for (const e of ranked) {
		// Without a card of its own it cannot stand for the same gem in another group.
		if (e.mergedInto !== undefined) continue;
		if (
			e.verdict !== "adopt" &&
			e.verdict !== "try" &&
			e.verdict !== "keep-yours" &&
			e.verdict !== "not-counted"
		)
			continue;
		const idea = supportIdea(e, entryUnits.get(e));
		if (!idea) continue;
		const id = `${e.verdict}|${idea.gem}`;
		const primary = first.get(id);
		if (!primary) {
			first.set(id, { entry: e, group: idea.group });
			continue;
		}
		e.mergedInto =
			primary.entry.source === "compare"
				? primary.entry.key
				: primary.entry.name;
		const list = merged.get(primary.entry) ?? [];
		list.push({ entry: e, group: idea.group });
		merged.set(primary.entry, list);
	}
	return merged;
}

/** R-11-top-merge: the surviving card says which other groups it also covers ("also in group X"); the same group seen twice adds no note. */
function noteMergedSupportGroups(
	merged: ReadonlyMap<
		RankedDifference,
		readonly { entry: RankedDifference; group: string }[]
	>,
	groupOf: (e: RankedDifference) => string | undefined,
	headlined: readonly RankedDifference[],
	detailOf: (e: RankedDifference) => TopDetail,
): void {
	for (const card of headlined) {
		const others = (merged.get(card) ?? []).filter(
			(o) => o.group !== groupOf(card),
		);
		if (others.length === 0 || !card.detail) continue;
		const own = card.detail.label.replace(/^Support gems in /, "");
		const names = others.map((o) => {
			const group = detailOf(o.entry).label.replace(/^Support gems in /, "");
			return group === own
				? `${group} (guide group ${o.group.replace(/^g/, "")})`
				: group;
		});
		card.detail = {
			...card.detail,
			note: `also in group ${names.join(", ")}`,
		};
	}
}

/** R-11-top: headline cards that still share a title get a suffix (node id, else "n of m"); no number or order changes. */
function disambiguateCardLabels(entries: readonly RankedDifference[]): void {
	const groups = new Map<string, RankedDifference[]>();
	for (const e of entries) {
		if (!e.detail) continue;
		const g = groups.get(e.detail.label) ?? [];
		if (!g.includes(e)) g.push(e);
		groups.set(e.detail.label, g);
	}
	for (const g of groups.values()) {
		if (g.length < 2) continue;
		g.forEach((e, i) => {
			const node = /^node:(\d+)$/.exec(e.key)?.[1];
			if (e.detail) {
				e.detail = {
					...e.detail,
					label: `${e.detail.label} (${node ? `node ${node}` : `${i + 1} of ${g.length}`})`,
				};
			}
		});
	}
}

/**
 * R-12 / R-17k: nonzero Compare rows misattributed under a swapped weapon-set mapping
 * (`isSwapSlotRowKey`) are not ranked but never dropped: listed with reason `swap-slot`.
 */
function renderUnrankedRows(compare: CompareReport): string[] {
	const isPartialGuide = compare.basis.guideSource === "build-file";
	const mainSkillInSet3 = compare.basis.mainSkillWeaponSet === 3;
	const rows = compare.rows.filter(
		(r) =>
			!r.zero &&
			!r.partialGuideExcluded &&
			isSwapSlotRowKey(r.key, compare.weaponSetMapping, mainSkillInSet3),
	);
	if (rows.length === 0) return [];
	const lines = [
		"## Unranked rows",
		"",
		"Compare pairs Weapon 1 with Weapon 1, so under a swapped weapon-set mapping these rows put the guide's weapon in the other set's slot; they are not ranked.",
		"",
		`| Key | Name | ${dpsIsAverage ? "Avg hit %" : "DPS %"} | EHP % | Reason |`,
		"| --- | --- | ---: | ---: | --- |",
	];
	for (const r of rows) {
		const ehpCell =
			r.ehpNotMeasured || (isPartialGuide && r.key.startsWith("slot:"))
				? ehpNotMeasuredText(isPartialGuide ? undefined : r.ehpNotMeasuredSet)
				: formatPct(r.ehpPercent);
		lines.push(
			`| \`${r.key}\` | ${escapeCell(r.name)} | ${dpsCellText(r.dpsPercent)} | ${ehpCell} | swap-slot |`,
		);
	}
	return lines;
}

export const SETTINGS_HEADING = "### Conditions and PoB settings";
const SETTINGS_LINE =
	"Not changes to make. The numbers show how much each condition matters.";

const RANKED_SORT_LINE =
	"Ranked by the size of the change, DPS or EHP, whichever is bigger — not by gain; see each verdict";
const RANKED_SORT_LINE_AVG =
	"Ranked by the size of the change, average hit or EHP, whichever is bigger — not by gain; see each verdict";
const RANKED_SORT_LINE_NO_DPS =
	"Ranked by the size of the EHP change (DPS not measured) — not by gain; see each verdict";
/** R-11-row-verdict: only the top cards are measured again under other conditions (R-10d). */
const RANKED_VERDICT_LINE =
	"Verdicts: a gain that is not under Top differences may also depend on the fight; that was not checked.";

/** R-11-walk3 rule 4: the readable label of a raw gem-set swap key; the key stays in the JSON (and the HTML tooltip). */
export const GEM_SWAP_FLAG_LABEL = "supports swapped together";

export const SLOT_SWAP_FLAG_LABEL = "slots swapped together";
export const SUPPORT_REPLACED_FLAG_LABEL = "support replaced";

/** Readable label of a raw swap key (`gem-set-swap:`, `gem-swap:`, `slotset:`); any other flag is returned as is. */
export function readableFlag(flag: string): string {
	if (flag.startsWith("gem-set-swap:")) return GEM_SWAP_FLAG_LABEL;
	if (flag.startsWith("gem-swap:")) return SUPPORT_REPLACED_FLAG_LABEL;
	const slots = (keys: string) => keys.split("+").join(" + ");
	if (flag.startsWith("slotset:"))
		return `${SLOT_SWAP_FLAG_LABEL}: ${slots(flag.slice("slotset:".length))}`;
	// a loop tag can carry the key inside its text: "..., slotset:Ring 1+Ring 2)"
	return flag.replace(
		/slotset:([^,)]+)/g,
		(_m, keys: string) => `${SLOT_SWAP_FLAG_LABEL}: ${slots(keys)}`,
	);
}

/** A ranked entry's flag as the reader sees it. */
export const shownFlag = (
	entry: Pick<RankedDifference, "flagLabels">,
	flag: string,
): string => entry.flagLabels?.[flag] ?? readableFlag(flag);

/** Readable label -> raw key, for the HTML tooltips (the entry keeps the raw flags). */
export function rawFlagKeys(
	entry: Pick<RankedDifference, "flags" | "flagLabels">,
): Record<string, string> {
	const out: Record<string, string> = {};
	for (const f of entry.flags) {
		const label = shownFlag(entry, f);
		if (label !== f) out[label] = f;
	}
	return out;
}

const LOOP_UNRANKED_LEGEND =
	"`loop unranked` = this tool also measured the named change by re-running Path of Building; it is not ranked because it showed +0.0 % or only moves something outside DPS and EHP";

/** R-31 rule 5: names only the flag kinds present on the ranked rows. */
export function flagsLegend(
	ranked: readonly RankedDifference[],
): string | undefined {
	const shown = ranked.flatMap((e) =>
		e.source === "loop" ? [e.tag ?? "loop", ...e.flags] : e.flags,
	);
	const parts: string[] = [];
	if (shown.some((f) => /^loop(?! unranked:)/.test(f))) {
		parts.push(
			"`loop` = measured by this tool re-running Path of Building with the change applied, not read from PoB's Compare tab",
		);
	}
	if (shown.some((f) => f.startsWith("loop unranked:"))) {
		parts.push(LOOP_UNRANKED_LEGEND);
	}
	if (shown.some((f) => f.includes("gem-set-swap:"))) {
		parts.push(
			`\`${GEM_SWAP_FLAG_LABEL}\` = several supports of one skill replaced as one change`,
		);
	}
	if (shown.some((f) => /(^|: )gem-swap:/.test(f))) {
		parts.push(
			`\`${SUPPORT_REPLACED_FLAG_LABEL}\` = one support of a skill replaced by another`,
		);
	}
	if (shown.some((f) => /(^|: )slotset:/.test(f))) {
		parts.push(
			`\`${SLOT_SWAP_FLAG_LABEL}\` = several slots swapped together as one change`,
		);
	}
	if (shown.includes("illegal")) {
		parts.push(
			"`illegal` = adds a support to a skill group that already has 5 supports in your build, so it can't be done as-is",
		);
	}
	if (shown.includes("partial-guide-understated")) {
		parts.push(
			`\`partial-guide-understated\` = guide weapon was rebuilt from a .build file without runes, quality or implicits, so its ${dpsIsAverage ? "average hit" : "DPS"} gain may be understated`,
		);
	}
	if (shown.includes("partial-guide-skipped-support")) {
		parts.push(
			"`partial-guide-skipped-support` = guide group was rebuilt without a support gem Path of Building does not know yet, so its gain may be understated",
		);
	}
	return parts.length === 0 ? undefined : `Flags: ${parts.join("; ")}.`;
}

/** The flags of a ranked row as displayed, one string per flag (the Markdown cell joins them with ", "). `changes`: the numbered rows. */
export function rowDisplayFlags(
	entry: RankedDifference,
	changes: readonly RankedDifference[],
): string[] {
	const mergedNote =
		entry.mergedFrom !== undefined
			? entry.source === "loop"
				? "(also the Compare row)"
				: "(also the loop row)"
			: undefined;
	return [
		...(entry.source === "loop" ? [entry.tag ?? "loop"] : []),
		...entry.flags.map((f) => shownFlag(entry, f)),
		...(entry.grantedBy
			? [`granted by the guide's ${granterText(entry)}`]
			: []),
		...(entry.uncounted
			? [
					`without ${uncountedText({ uncounted: entry.uncounted, ...(entry.assumed ? { assumed: entry.assumed } : {}) })}`,
				]
			: []),
		...(mergedNote ? [mergedNote] : []),
		...relatedNotes(entry, changes),
	];
}

function rankedTable(
	entries: readonly RankedDifference[],
	changes: readonly RankedDifference[],
): string[] {
	return [
		`| Key | Name | Category | ${dpsIsAverage ? "Avg hit %" : "DPS %"} | EHP % | Flags | Verdict |`,
		"| --- | --- | --- | ---: | ---: | --- | --- |",
		...entries.map((entry) => {
			const flags = rowDisplayFlags(entry, changes).join(", ");
			const key = entry.source === "compare" ? `\`${entry.key}\`` : "loop";
			return `| ${key} | ${escapeCell(entry.name)} | ${escapeCell(entry.category)} | ${dpsCellText(entry.dpsPercent)} | ${entry.ehpNotMeasured ? ehpNotMeasuredText(entry.ehpNotMeasuredSet) : formatPct(entry.ehpPercent)} | ${escapeCell(flags)} | ${rowVerdictText(entry)} |`;
		}),
	];
}

function renderRankedDifferences(
	rankedDifferences: readonly RankedDifference[],
	compare: CompareReport,
): string[] {
	const lines = [
		"## Ranked differences",
		"",
		"Positive values indicate a gain if you adopt the guide's element.",
		"",
	];
	const zero = zeroRowLines(compare, rankedDifferences);
	if (rankedDifferences.length === 0) {
		lines.push(nothingRankedLine(compare));
		if (zero.length > 0) lines.push("", ...zero);
		return lines;
	}
	lines.push(
		dpsNotMeasured
			? RANKED_SORT_LINE_NO_DPS
			: dpsIsAverage
				? RANKED_SORT_LINE_AVG
				: RANKED_SORT_LINE,
		"",
		RANKED_VERDICT_LINE,
		"",
	);
	const legend = flagsLegend(rankedDifferences);
	if (legend !== undefined) lines.push(legend, "");
	const { changes, settings } = tableGroups(rankedDifferences);
	if (changes.length > 0) lines.push(...rankedTable(changes, changes));
	if (changes.length > 0 && settings.length > 0) lines.push("");
	if (settings.length > 0)
		lines.push(
			SETTINGS_HEADING,
			"",
			SETTINGS_LINE,
			"",
			...rankedTable(settings, changes),
		);
	if (zero.length > 0) lines.push("", ...zero);
	return lines;
}

/** Bullets of the "Not shown" list, by Compare category or by the kind of a loop unit. */
const ZERO_GROUPS: readonly [label: string, of: readonly string[]][] = [
	["Passives", ["Tree"]],
	["Items and jewels", ["Item", "item", "jewel", "anoint"]],
	["Skill groups", ["Skill gem", "skill-group"]],
	["Supports and gem levels", ["Support gem", "support", "gem-level"]],
	["PoB config", ["Config"]],
];

type ZeroDifference = { category: string; name: string };

/** A skill group by its first gem and a config option by its question: the rest of the row name does not matter at 0 %. */
function zeroRowName(r: Row): string {
	const name = r.name.trim();
	if (r.category === "Skill gem") return name.split(" + ")[0] ?? name;
	return parseConfigRowName(name)?.label ?? name;
}

/**
 * R-11-zero: every difference measured at 0 % that the ranking leaves out. A Compare row that a loop unit
 * claims is that unit's own change, so the unit stands for it.
 */
function zeroDifferences(
	compare: CompareReport,
	ranked: readonly RankedDifference[],
	names: ReaderNames,
): ZeroDifference[] {
	const conditions = ranked.filter((e) => e.condition).map((e) => e.key);
	const without = (units: readonly ClassifiedUnit[]) => {
		const uncounted = uncountedConditions(units, conditions, compare);
		return uncounted ? ` (without ${uncountedText(uncounted)})` : "";
	};
	const isPartialGuide = compare.basis.guideSource === "build-file";
	const mainSkillInSet3 = compare.basis.mainSkillWeaponSet === 3;
	const shown = new Set(ranked.map((e) => e.key));
	const loopUnits = compare.units.filter((u) => u.measuredBy === "loop");
	const claimed = new Set([
		...loopUnits.flatMap((u) => (u.kind === "tree" ? [] : (u.rowKeys ?? []))),
		...pathPartRows(compare.units),
	]);
	const ehpNote = (missing: boolean | undefined) =>
		missing ? " (EHP not measured)" : "";
	const rows = compare.rows
		.filter(
			(r) =>
				(r.zero || isZeroDisplayedDelta(r.dpsPercent, r.ehpPercent)) &&
				!shown.has(r.key) &&
				!claimed.has(r.key) &&
				!r.locked &&
				!r.partialGuideExcluded &&
				!(
					isPartialGuide &&
					(r.key.startsWith("jewel:") || r.key.startsWith("config:quest"))
				) &&
				!isSwapSlotRowKey(r.key, compare.weaponSetMapping, mainSkillInSet3),
		)
		.map((r) => ({
			category: r.category,
			name:
				zeroRowName(r) +
				ehpNote(r.ehpNotMeasured) +
				without(rowUnits(r.key, compare)),
		}));
	// Each guide jewel has a row of its own, measured where the player could put it (R-08-jewel-place).
	const hasJewelRow = (u: ClassifiedUnit) =>
		u.kind === "jewel" &&
		u.guide !== null &&
		compare.rows.some(
			(r) =>
				r.key.startsWith("jewel:") && r.name.startsWith(`${u.guide?.name},`),
		);
	const unitName = (u: LoopUnit): string => {
		if (u.kind === "support")
			return `${supportLabel(u)} in ${groupPart(u, names)}`;
		if (u.kind === "gem-level") return `level of ${u.name}`;
		if (u.kind === "skill-group")
			return `${u.name || u.key || "unnamed"}${u.op === "remove" ? " (only yours)" : ""}`;
		return (
			placedCharmName(u) ??
			describeUnit(u, compare.tree?.nodeNames, compare.weaponSetMapping, names)
		);
	};
	const units = loopUnits
		.filter(
			(u) =>
				isZeroDisplayedDelta(u.dpsPct, u.ehpPct) &&
				!(u.rowKeys ?? []).some((k) => shown.has(k)) &&
				!hasJewelRow(u),
		)
		.map((u) => ({
			category: u.kind,
			name: unitName(u) + ehpNote(u.ehpNotMeasured) + without([u]),
		}));
	return [...rows, ...units];
}

/** R-11-zero: the list above as one sentence and one bullet per category; empty when every measured difference is ranked. */
export function zeroRowLines(
	compare: CompareReport,
	ranked: readonly RankedDifference[],
): string[] {
	const zero = zeroDifferences(compare, ranked, readerNames(compare));
	if (zero.length === 0) return [];
	const stats = dpsNotMeasured
		? "+0.0 % EHP"
		: `+0.0 % ${dpsIsAverage ? "average hit" : "DPS"} and EHP`;
	// Without a main skill in the code (R-17v rules 3 and 4) there is none to speak of.
	const whose = noDpsInCode(compare) ? "" : " for your main skill";
	const n = zero.length;
	const lines = [
		`Not shown: ${n} ${n === 1 ? "difference" : "differences"} measured at ${stats}${whose}.`,
		"",
	];
	const known = ZERO_GROUPS.flatMap(([, of]) => of);
	const groups: [string, ZeroDifference[]][] = [
		...ZERO_GROUPS.map(([label, of]): [string, ZeroDifference[]] => [
			label,
			zero.filter((d) => of.includes(d.category)),
		]),
		["Other", zero.filter((d) => !known.includes(d.category))],
	];
	for (const [label, group] of groups) {
		if (group.length === 0) continue;
		const counts = new Map<string, number>();
		for (const d of group) counts.set(d.name, (counts.get(d.name) ?? 0) + 1);
		const names = [...counts].map(([name, k]) =>
			k > 1 ? `${name} (${k} times)` : name,
		);
		lines.push(`- ${label} (${group.length}): ${names.join("; ")}`);
	}
	return lines;
}

type WeaponSlotSet = 1 | 2 | 3;

function weaponSlotSet(slot: string): WeaponSlotSet {
	if (/\sset 3$/i.test(slot)) return 3;
	if (/\sswap$/i.test(slot)) return 2;
	return 1;
}

function weaponSetName(set: WeaponSlotSet, withWeapon: boolean): string {
	if (set === 1) return withWeapon ? "main weapon set" : "main set";
	if (set === 2) return withWeapon ? "swap weapon set" : "swap set";
	return withWeapon ? "third weapon set" : "third set";
}

/** Plain words for a row compared across weapon sets, or null when the slots are not a weapon-set pair. */
function weaponSetPhrase(u: {
	slot: string;
	userSlot?: string;
}): string | null {
	if (!u.userSlot) return null;
	const guideSet = weaponSlotSet(u.slot);
	const userSet = weaponSlotSet(u.userSlot);
	if (guideSet === userSet) return null;
	return `guide's ${weaponSetName(guideSet, true)} vs your ${weaponSetName(userSet, false)}`;
}

function slotLabel(u: {
	slot: string;
	userSlot?: string;
	guideSlot?: string;
	unplaced?: string;
}): string {
	const phrase = weaponSetPhrase(u);
	if (phrase) return `${u.slot} (${phrase})`;
	if (weaponSlotSet(u.slot) === 3) {
		const base = u.userSlot ? `${u.slot} / user ${u.userSlot}` : u.slot;
		return `${base} (third weapon set)`;
	}
	return u.userSlot ? `${u.slot} / user ${u.userSlot}` : itemPlace(u);
}

function describeUnit(
	u: ClassifiedUnit,
	nodeNames?: NodeNames,
	mapping?: WeaponSetMapping,
	names?: ReaderNames,
): string {
	switch (u.kind) {
		case "tree": {
			const label = treeUnitLabel(u, names?.nodes ?? nodeNames, mapping);
			return `tree (${u.op}): ${label} (${u.nodes.length} node${u.nodes.length === 1 ? "" : "s"})`;
		}
		case "ascendancy":
			return `ascendancy (${u.op}): ${u.name} (${u.nodeId})`;
		case "attribute":
			return `attribute: ${u.name} (${u.nodeId}) ${u.user ?? "none"} -> ${u.guide ?? "none"}`;
		case "passive-choice":
			return `passive-choice: ${u.name} (${u.nodeId}) ${u.user.name} -> ${u.guide.name}`;
		case "item": {
			// R-32e: a skipped `.build` item leaves the guide side null without the guide being empty.
			const guideName =
				u.guide?.name ??
				(u.guideNotRebuilt ? "(guide item not rebuilt)" : "empty");
			return `item (${slotLabel(u)}): ${sameNameSwap(u.user, u.guide, `${u.user?.name ?? "empty"} -> ${guideName}`)}`;
		}
		case "anoint":
			return `anoint (${slotLabel(u)}): ${u.notable} on ${u.user?.name ?? "empty"}`;
		case "jewel": {
			const yours = replacedJewel(u);
			return `jewel (socket ${jewelPlace(u)}): ${sameNameSwap(yours ? { name: yours } : null, u.guide, `${yours ?? "empty"} -> ${u.guide?.name ?? "empty"}`)}`;
		}
		case "skill-group":
			return `skill-group (${u.op}): ${skillGroupLabel(u)}`;
		case "support":
			return `support (${u.op}): ${supportLabel(u)} in ${groupPart(u, names)}`;
		case "gem-level":
			return `gem-level: ${u.name} (${u.causes.join(", ")})`;
		case "config":
			return `config: ${names?.config(u.key) ?? `\`${u.key}\``} (${configValueText(u.user)} -> ${configValueText(u.guide)})`;
		case "custom-mods":
			return "custom-mods";
		case "weapon-set-node":
			return `weapon-set allocation: ${weaponSetNodeLabel(u, nodeNames)} — yours ${allocModeLabel(u.user)}, guide ${allocModeLabel(u.guide)}`;
		case "weapon-set-group":
			return `weapon-set-group: ${u.name || u.key || "unnamed"}`;
	}
}

type LoopMeasured = Extract<ClassifiedUnit, { measuredBy: "loop" }>;

/**
 * R-11-swap-lines: the figure of a change of several pieces is on its first Checklist line only; on every line it read
 * as gains that add up. That line says how many pieces the figure is for, or it reads as its own piece's. The others say
 * whose swap they are part of when another line comes in between.
 */
function sameSwapTexts(units: readonly ClassifiedUnit[]): {
	others: Map<ClassifiedUnit, string>;
	/** Before the figure of the first line. */
	whole: Map<ClassifiedUnit, string>;
} {
	const out = new Map<ClassifiedUnit, string>();
	const first = new Map<
		string,
		{ unit: ClassifiedUnit; last: number; pieces: number }
	>();
	units.forEach((u, i) => {
		const key = u.measuredBy === "loop" ? nonEmptySetKey(u) : null;
		if (key === null) return;
		const seen = first.get(key);
		if (!seen) {
			first.set(key, { unit: u, last: i, pieces: 1 });
			return;
		}
		seen.pieces += 1;
		const apart = seen.last !== i - 1;
		if (!apart) seen.last = i;
		out.set(
			u,
			`part of the same swap${apart ? ` as ${swapPiece(seen.unit)}` : ""}`,
		);
	});
	const whole = new Map(
		[...first.values()]
			.filter((s) => s.pieces > 1)
			.map((s) => [s.unit, `whole swap of ${s.pieces} pieces: `]),
	);
	return { others: out, whole };
}

function swapPiece(u: ClassifiedUnit): string {
	if (u.kind === "support") return supportLabel(u);
	if (u.kind === "jewel") return `jewel (socket ${jewelPlace(u)})`;
	return u.kind === "item" ? slotLabel(u) : describeUnit(u);
}

function loopFigures(u: LoopMeasured): string {
	const extras: string[] = [];
	if (u.outsideMetric) extras.push("outside metric");
	if (u.note) extras.push(u.note);
	if (u.mainSkillChange) extras.push(mainSkillChangeFlag(u.mainSkillChange));
	if (u.offHandNeeds) extras.push(offHandLeavesFlag(u.offHandNeeds));
	const suffix = extras.length > 0 ? `, ${extras.join(", ")}` : "";
	const ehp = u.ehpNotMeasured
		? ehpNotMeasuredText(u.ehpNotMeasuredSet)
		: `EHP ${formatPct(u.ehpPct)}`;
	return `loop (${dpsPhrase(u.dpsPct)}, ${ehp}${suffix})`;
}

/** R-11-zero: ": DPS +0.0 %, EHP +0.0 %" from the unit's Compare row. */
function compareFigures(
	u: Extract<ClassifiedUnit, { measuredBy: "compare" }>,
	compare: CompareReport,
	rowByKey: ReadonlyMap<string, Row>,
): string {
	const rows = u.rowKeys.map((k) => rowByKey.get(k));
	const [first] = rows;
	if (first === undefined || rows.some((r) => !r || r.partialGuideExcluded))
		return "";
	const isPartialGuide = compare.basis.guideSource === "build-file";
	const ehp =
		first.ehpNotMeasured || (isPartialGuide && first.key.startsWith("slot:"))
			? ehpNotMeasuredText(isPartialGuide ? undefined : first.ehpNotMeasuredSet)
			: `EHP ${formatPct(first.ehpPercent)}`;
	return `: ${dpsPhrase(first.dpsPercent)}, ${ehp}`;
}

function formatMeasurement(
	u: ClassifiedUnit,
	compare: CompareReport,
	rowByKey: ReadonlyMap<string, Row>,
): string {
	if (u.measuredBy === "compare") {
		const nodeNames = compare.tree?.nodeNames;
		return `compare (${u.rowKeys.map((k) => displayRowKey(k, nodeNames)).join(", ")})${compareFigures(u, compare, rowByKey)}`;
	}
	if (u.measuredBy === "loop") return loopFigures(u);
	const apart = notConnectedText(u);
	if (apart) return apart;
	const detail =
		u.reason === "other" && u.note ? `${u.reason}: ${u.note}` : u.reason;
	return `not measured (${detail})`;
}

function renderChecklist(compare: CompareReport): string[] {
	const { units, weaponSetMapping: mapping } = compare;
	const nodeNames = compare.tree?.nodeNames;
	const names = readerNames(compare);
	const rowByKey = new Map(compare.rows.map((r) => [r.key, r]));
	const sameSwap = sameSwapTexts(units);
	const sameJewel = sameJewelNotes(units, compare.rows);
	const lines = ["## Checklist", ""];
	const intro =
		"Every difference between the two builds, also the ones where yours is better: it is not a list of changes to make. The numbers say what each one does to your build.";
	const claimed = new Set(
		units.flatMap((u) => (u.measuredBy === "none" ? [] : (u.rowKeys ?? []))),
	);
	// R-17s: no unit has these rows. They come after the units, whose lines the HTML links by position.
	const extra = compare.rows.filter(
		(r) =>
			r.guideSkill &&
			!claimed.has(r.key) &&
			!r.zero &&
			!r.illegal &&
			!r.partialGuideExcluded,
	);
	if (units.length === 0 && extra.length === 0) {
		lines.push("No differences.");
		return lines;
	}
	lines.push(intro, "");
	for (const unit of units) {
		const line =
			`${describeUnit(unit, nodeNames, mapping, names)} — ${sameSwap.others.get(unit) ?? `${sameSwap.whole.get(unit) ?? ""}${formatMeasurement(unit, compare, rowByKey)}`}${unit.measuredBy !== "none" && unit.guideSkill ? `, ${guideSkillFlag(unit.guideSkill)}` : ""}${placeNote(unit)}${sameJewel.get(unit) ?? ""}${needsNote(unit)}`.replace(
				/\r?\n/g,
				" ",
			);
		lines.push(`- ${line}`);
	}
	for (const r of extra)
		lines.push(
			`- support (add): ${r.name} on your main skill (the guide uses it on ${r.guideSkill}) — compare (${r.key})`,
		);
	return lines;
}

function headlinesOf(full: FullReport, ranked: readonly RankedDifference[]) {
	const fallback = selectHeadlines(ranked);
	return {
		top: full.topDifferences ?? fallback.top,
		keepYours: full.keepYours ?? fallback.keepYours,
		noVerdict: full.noVerdict ?? (full.keepYours ? [] : fallback.noVerdict),
		configChecks: full.configChecks ?? fallback.configChecks,
		notYet: fallback.notYet,
	};
}

/** R-19: how many of the guide's stages are on an Early Access tree, said beside the compared one's name. */
function stagesLeftOut(gs: GuideSetsBasis, name: string | undefined): string {
	const stages = linkedStages(gs.available);
	const early = stages.filter((s) =>
		gs.refusedTrees?.includes(s.sets.tree ?? gs.used.tree),
	).length;
	if (early === 0) return "";
	const which =
		name === undefined
			? `${early} of its stages`
			: early === stages.length - 1
				? `the other${early === 1 ? "" : ` ${early}`}`
				: `${early} of the others`;
	return ` (${which} ${early === 1 ? "is" : "are"} on an Early Access passive tree, which can't be compared)`;
}

/** R-19: the compared guide stage by the author's name, or the set of each kind when they are a mix. */
export function guideStageLine(compare: CompareReport): string | undefined {
	const gs = compare.basis.guideSets;
	const kinds = GUIDE_SET_KINDS.filter(
		(kind) => (gs?.available[kind].length ?? 0) > 1,
	);
	if (!gs || kinds.length === 0) return undefined;
	const mix = () =>
		kinds
			.map((kind) => {
				const set = gs.available[kind].find((s) => s.id === gs.used[kind]);
				const title = plainTitle(set?.title ?? "");
				return `${GUIDE_SET_META[kind].label} ${title === "" ? gs.used[kind] : `"${title}"`}`;
			})
			.join(", ");
	const name = stageNameOf(gs.available, gs.used);
	return `Guide stage compared: ${name ?? `a mix of ${mix()}`}${stagesLeftOut(gs, name)}`;
}

/** R-19: one header line per kind listing the guide's sets, the compared one marked. */
export function guideSetLines(compare: CompareReport): string[] {
	const gs = compare.basis.guideSets;
	if (!gs) return [];
	return GUIDE_SET_KINDS.map((kind) => {
		const list = gs.available[kind];
		const sets =
			list.length === 0
				? "(none)"
				: list
						.map(
							(s) =>
								`${s.id} "${plainTitle(s.title)}"${s.id === gs.used[kind] ? " (compared)" : ""}`,
						)
						.join(", ");
		return `Guide ${GUIDE_SET_META[kind].label}s: ${sets}`.replace(
			/\r?\n/g,
			" ",
		);
	});
}

/** R-17l: the switched-main-skill line, then the warnings (version, then main skills differ). */
function mainSkillHeaderLines(
	compare: CompareReport,
	versionWarnings: readonly string[],
	advice: Pick<FullReport, "stageAdvice" | "mainSkillPick">,
): string[] {
	const { guide, user } = compare.mainSkill;
	const lines: string[] = [];
	const choice = mainSkillChoiceLine(compare);
	if (choice !== undefined) lines.push(choice);
	if (guide.switchedFrom) {
		lines.push(
			`Guide main skill: ${guide.gem} (the skill your build uses; the guide's PoB is saved with ${guide.switchedFrom.gem}).`,
		);
	}
	const statNote = dpsStatNote(compare);
	if (statNote !== undefined) lines.push(statNote);
	const ailments = dpsAilmentsNote(compare);
	if (ailments !== undefined && ailmentsAtLimit(compare)) lines.push(ailments);
	const stage = stageWarning(compare, advice.stageAdvice);
	const ratios = plainSummaryOf(compare);
	const levels = stage ?? levelGapWarning(compare, ratios);
	const tiny = tinyDpsWarning(compare, ratios);
	const basicAttack = defaultAttackWarning(compare, advice.mainSkillPick);
	const autoLevel = autoLevelWarning(compare);
	const same = sameBuildNotice(compare);
	const otherSkill = mainSkillNoticeText(compare, advice.mainSkillPick);
	const warnings = [
		...(same !== undefined ? [same] : []),
		...(otherSkill !== undefined ? [otherSkill] : []),
		...(basicAttack !== undefined ? [basicAttack] : []),
		...(tiny !== undefined ? [tiny] : []),
		...(levels !== undefined ? [levels] : []),
		...(autoLevel !== undefined ? [autoLevel] : []),
		...versionWarnings,
	];
	if (compare.basis.guideSource === "build-file") {
		warnings.push(
			"Partial guide: built from a game .build file (omits gem levels, jewels, anoints, PoB config, unique item rolls, and item quality/runes/implicits). Guide totals and unsupported rows are not measured.",
		);
	}
	const unrecognised = unrecognisedWarning(compare.unrecognised);
	if (unrecognised !== undefined) warnings.push(unrecognised);
	warnings.push(...unallocatedWarnings(compare.unallocatedPassives));
	warnings.push(...lostQuestWarnings(compare.lostQuestRewards));
	const failedChanges = failedChangesWarning(compare.failedChanges);
	if (failedChanges !== undefined) warnings.push(failedChanges);
	const statSet = statSetWarning(compare.statSetReview);
	if (statSet !== undefined) warnings.push(statSet);
	const dealsNo = dealsNoWarning(compare.mainSkill, compare);
	if (dealsNo !== undefined) warnings.push(dealsNo);
	const infinite = dpsStatWarning(compare);
	if (infinite !== undefined) warnings.push(infinite);
	// Without a main skill (R-17v rules 3 and 4) the player's one is only a basic attack: it says nothing about the build.
	if (!compare.dpsComparable && !noDpsInCode(compare)) {
		warnings.push(
			`Main skills differ (guide: ${guide.gem || "(none)"}, yours: ${user.gem || "(none)"}): this may not be the same build.`,
		);
	}
	if (warnings.length > 0) {
		lines.push("", ...warnings.map((w) => `> ⚠ ${w}`));
	}
	return lines;
}

function ehpSetWhy(
	who: string,
	s: { saved: number; measured: number; keptBy: string },
): string {
	if (s.keptBy === "main-skill-set")
		return `${who} stays in set ${s.saved} because its main skill is tied to that set`;
	if (s.keptBy === "equal")
		return s.measured === s.saved
			? `${who} stays in set ${s.saved} because both sets give the same EHP`
			: `${who} is measured in set ${s.measured}, where its DPS is read, because both sets give the same EHP`;
	return s.measured === s.saved
		? `${who} stays in set ${s.saved} because it gives the higher EHP`
		: `${who} is measured in set ${s.measured} because it gives higher EHP than its saved set ${s.saved}`;
}

/** True when a build's EHP is not measured in the weapon set its file was saved on: only then the set needs explaining. */
function ehpSetChanged(sets: {
	guide: { saved: number; measured: number };
	user: { saved: number; measured: number };
}): boolean {
	return (
		sets.guide.measured !== sets.guide.saved ||
		sets.user.measured !== sets.user.saved
	);
}

/** R-11-walk3 rule 3: what "saved" means and why the two sides can use different weapon sets (R-17k: the set with the higher TotalEHP). */
export function ehpWeaponSetNote(sets: {
	guide: { saved: number; measured: number; keptBy: string };
	user: { saved: number; measured: number; keptBy: string };
}): string {
	return `Weapon sets: "saved" is the set the PoB file was saved on. Each build's EHP is measured in its weapon set with the higher EHP, so the two sides can differ: ${ehpSetWhy("the guide", sets.guide)}; ${ehpSetWhy("your build", sets.user)}.`;
}

export function renderMarkdown(full: FullReport): string {
	const { compare, version, llmNotes, notice } = full;
	setDpsStatMode(compare.dpsStat);
	const rowsConfig = (compare.basis as { rowsConfig?: string }).rowsConfig;
	const rowsMeasuredUnder =
		rowsConfig === "realistic"
			? "realistic profile (both builds)"
			: "each build's loaded config";

	const spirit = full.spirit ?? buildSpiritReport(compare);
	const tree = full.tree ?? buildTreeReport(compare);
	const ranked =
		full.rankedDifferences ?? buildRankedDifferences(compare, spirit);
	const heads = headlinesOf(full, ranked);

	const blocks: string[] = [];

	const headerLines = [
		"# PoE2 Guide Check",
		"",
		`Preset: ${presetName(compare.basis.preset)}`,
		`Rows measured under: ${rowsMeasuredUnder}`,
	];
	const measured: string[] = [];
	const ehpSets = compare.basis.ehpWeaponSet;
	if (ehpSets) {
		measured.push(
			`EHP measured in: guide weapon set ${ehpSets.guide.measured} (saved: ${ehpSets.guide.saved}), your weapon set ${ehpSets.user.measured} (saved: ${ehpSets.user.saved})`,
		);
	}
	if (ehpSets && ehpSetChanged(ehpSets))
		measured.push(ehpWeaponSetNote(ehpSets));
	const dpsSets = compare.basis.dpsWeaponSet;
	if (dpsSets)
		measured.push(
			`DPS measured in: guide weapon set ${dpsSets.guide.measured} (saved: ${dpsSets.guide.saved}), your weapon set ${dpsSets.user.measured} (saved: ${dpsSets.user.saved}). Each build's DPS is measured in the weapon set where ${compare.dpsComparable ? compare.mainSkill.user.gem : "its main skill"} does more damage.`,
		);
	measured.push(
		`Config: ${compare.basis.config}${rowsConfig === "realistic" ? " (its saved settings; the rows don't use them)" : ""}`,
	);
	const ailments = dpsAilmentsNote(compare);
	if (ailments !== undefined && !ailmentsAtLimit(compare))
		measured.push(ailments);
	const stageLine = guideStageLine(compare);
	if (stageLine !== undefined) headerLines.splice(2, 0, stageLine); // first: what is compared
	measured.push(...guideSetLines(compare));
	headerLines.push(...mainSkillHeaderLines(compare, version.warnings, full));
	const mappingNote = weaponSetMappingNote(compare.weaponSetMapping);
	if (mappingNote !== undefined) measured.push("", mappingNote);
	const plain = full.plainSummary ?? plainSummaryOf(compare);
	if (plain)
		headerLines.push(
			"",
			renderPlainSummary(plain, compare.statSetReview, compare.spirit),
		);
	blocks.push(headerLines.join("\n"));

	blocks.push(
		renderSummary(
			compare,
			heads,
			ranked.length,
			ranked.filter((r) => verdictOf(r) === "quest-unset").length,
			ranked.filter((r) => verdictOf(r) === "unclear").length,
		).join("\n"),
	);
	blocks.push(renderMeasured(compare, measured).join("\n"));
	blocks.push(
		renderConfigSection(compare, heads.configChecks.length > 0).join("\n"),
	);
	if (spirit) {
		blocks.push(renderSpiritSection(spirit).join("\n"));
	}
	if (tree) {
		blocks.push(renderTreeSection(tree).join("\n"));
	}
	blocks.push(renderRankedDifferences(ranked, compare).join("\n"));
	const unranked = renderUnrankedRows(compare);
	if (unranked.length > 0) blocks.push(unranked.join("\n"));
	blocks.push(renderChecklist(compare).join("\n"));

	if (llmNotes !== undefined && llmNotes.trim().length > 0) {
		blocks.push(["## LLM notes", "", llmNotes.trim()].join("\n"));
	}

	if (compare.partialGuide && compare.partialGuide.notMeasured.length > 0) {
		blocks.push(
			[
				"## Partial guide",
				"",
				"This comparison uses a partial guide rebuilt from a game `.build` file. The following are not measured:",
				"",
				...compare.partialGuide.notMeasured.map(
					(n) => `- \`${n.what}\`: ${n.reason}`,
				),
			].join("\n"),
		);
	}

	blocks.push(
		[
			"## Limits",
			"",
			...(full.limits ?? REPORT_LIMITS).map((l) => `- ${l}`),
		].join("\n"),
	);

	blocks.push(HELP_LINE);
	if (full.tool) blocks.push(toolFooter(full.tool));
	blocks.push(notice);

	return `${blocks.join("\n\n")}\n`;
}
