/** R-17 slice 2: assemble one deterministic Compare JSON report for a guide/user pair. */

import { isAutoLevel, savedAtLevel } from "../auto-level.ts";
import {
	type EvaluateBuildInput,
	evaluateRealisticConfig,
	pobDefaultConfig,
	sourcesInBoth,
} from "../config/evaluate.ts";
import { loadConfigIfSkill, loadConfigLabels } from "../config/ifskill.ts";
import {
	PRESETS,
	type PresetConfig,
	type PresetName,
} from "../config/presets.ts";
import type { ConfigSignalsResult } from "../config/signals.ts";
import { diffAnoints } from "../diff/anoints.ts";
import type { ConfigFacts, CustomModsBlock } from "../diff/config-types.ts";
import { type DiffUnit, diffFacts, readFacts } from "../diff/index.ts";
import { makeNodeLabeler, withWeaponSet } from "../diff/node-labels.ts";
import {
	inEitherWeaponSet,
	OVER_GUIDE_LIMIT_NOTE,
	placedItems,
	placeGuideItems,
	withMeasuredCharms,
} from "../diff/placement.ts";
import type { SkillGroupFact } from "../diff/skills-types.ts";
import { countTreePoints } from "../diff/tree.ts";
import type { BuildFacts, ItemsFacts, NodeFact } from "../diff/types.ts";
import {
	activeWeaponSet,
	chooseWeaponSetMapping,
	hasThreeSets,
	isThreeSetComparison,
	userFlagsFor,
	WEAPON_SWAP,
	type WeaponSetMapping,
} from "../diff/weaponsets.ts";
import type { EngineHost } from "../engine/host.ts";
import {
	activeGuideSets,
	applyGuideSets,
	type GuideSetSelection,
	guideSetLists,
	hasGuideSetSelection,
	refusedTreeIds,
} from "../guide-sets.ts";
import { maskXmlNoise, oneLineNames, parseBuild } from "../parse.ts";
import {
	assertComparedTreeVersions,
	assertSupportedTreeVersions,
} from "../version.ts";
import {
	assertNoActiveWeaponSet3,
	normalizeWeaponSetFormat,
	savedOnWeaponSet,
	UnsupportedMainSkillWeaponSetError,
	weaponSet3ItemSets,
} from "../weapon-set-format.ts";
import { type CardContext, checkCards } from "./card-checks.ts";
import {
	countCharmsOnce,
	isCharmTry,
	tickedByCharm,
	withoutWorthless,
} from "./charm-places.ts";
import { classifyUnits } from "./classify.ts";
import {
	comparedWith,
	type DpsLines,
	dpsAilmentsField,
	dpsStatForSets,
	fullDpsMismatch,
	guideShowsNoDps,
	pickDpsWeaponSet,
	skippedDpsStats,
	usableDpsStat,
	type WeaponSetDps,
} from "./dps-stat.ts";
import {
	hasUnplacedRow,
	placeJewelRows,
	replacedJewelKeys,
	withPlaces,
} from "./jewel-places.ts";
import {
	changeRunner,
	engineMessage,
	type OpenMutations,
	openMutations,
	orLost,
	withoutFailed,
	withoutReplacedRows,
} from "./loop-recovery.ts";
import { lostQuestRewards, type QuestLoad } from "./lost-quest-rewards.ts";
import {
	mainSkillNotice,
	playerSkills,
	resolveMainSkill,
	type SelectableSkill,
	selectableSkills,
} from "./main-skill-choice.ts";
import {
	hasMainSkill,
	hasSkill,
	otherSetHasSkills,
	UNARMED_ATTACK,
	withoutMainSkillChange,
	withoutStandIn,
} from "./no-skills.ts";
import { withOneNumber } from "./one-number.ts";
import {
	applyPartialGuide,
	stripGuideMainSkillTotals,
	withoutUncarriedItemSkills,
} from "./partial-guide.ts";
import {
	markPassiveSkills,
	passiveSkills,
	withLockedSkills,
} from "./passive-skills.ts";
import {
	compareRows,
	dropDisabledOnlyGroupRows,
	type EhpContext,
	flagIllegalSupportRows,
	groupsAtLevels,
	otherSkillOf,
	pairedGroupRows,
	supportRowGroup,
	unitsWithGuideSkill,
	unrankedSwapSlotRows,
	withGuideSkill,
} from "./rows.ts";
import {
	readSidebarDps,
	SIDEBAR_DPS_STATS,
	type SidebarDps,
	type SidebarDpsStat,
} from "./sidebar-stat.ts";
import {
	stageMeasureStat,
	stageMutation,
	stageReviewRequest,
	stageReviewRow,
} from "./stage-review.ts";
import {
	statSetMeasureStat,
	statSetReviewRequest,
	statSetReviewRow,
} from "./stat-set-review.ts";
import type {
	BuildSpirit,
	ClassifiedUnit,
	CompareProfiles,
	CompareReport,
	CompareSpirit,
	CompareTree,
	ConfigBasisEntry,
	DpsStat,
	DpsWeaponSet,
	EhpWeaponSet,
	FailedChange,
	GuideSetsBasis,
	LoopRequest,
	LoopResult,
	LostQuestRewardsReport,
	MainSkill,
	ProfileTotals,
	RealisticConfigResult,
	Row,
	SkippedSupport,
	StageReview,
	StatSetReading,
	StatSetReview,
	UnallocatedPassive,
	UnallocatedPassivesReport,
	UnrankedRow,
	UnrecognisedReport,
	UnrecognisedSide,
} from "./types.ts";
import { groupPartners, markUsable } from "./usable.ts";
import { dropPairedWeaponRows, readWeaponPairs } from "./weapon-pairs.ts";
import {
	weaponSetNodes,
	withRowSets,
	withUnitSets,
} from "./weapon-set-nodes.ts";

export type * from "./types.ts";

function byteCompare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

const QUEST_LABELS: Readonly<Record<string, string>> = {
	"questAct 1ClearfellBeira": "Act 1: Clearfell — Beira",
	"questAct 1FreythornKing In The Mists":
		"Act 1: Freythorn — King In The Mists",
	"questAct 1Ogham ManorCandlemass": "Act 1: Ogham Manor — Candlemass",
	"questAct 2Valley of the TitansMedallion":
		"Act 2: Valley of the Titans — Medallion",
	"questAct 2Spires of DesharSisters of Garukhan Shrine":
		"Act 2: Spires of Deshar — Sisters of Garukhan Shrine",
	"questAct 3Azak BogIgnagduk": "Act 3: Azak Bog — Ignagduk",
	"questAct 3Venom CryptsVenom Draught": "Act 3: Venom Crypts — Venom Draught",
	"questAct 3Jiquani's MachinariumBlackjaw":
		"Act 3: Jiquani's Machinarium — Blackjaw",
	"questAct 4Eye of HinekoraSilent Hall":
		"Act 4: Eye of Hinekora — Silent Hall",
	"questAct 4Eye of HinekoraTribal Medicine":
		"Act 4: Eye of Hinekora — Tribal Medicine",
	"questAct 4Halls Of The DeadTawhoa's Test":
		"Act 4: Halls Of The Dead — Tawhoa's Test",
	"questAct 4Halls Of The DeadTasalio's Test":
		"Act 4: Halls Of The Dead — Tasalio's Test",
	"questAct 4Halls Of The DeadNgamahu's Test":
		"Act 4: Halls Of The Dead — Ngamahu's Test",
	"questAct 4Abandoned PrisonGoddess of Justice":
		"Act 4: Abandoned Prison — Goddess of Justice",
	"questInterlude 2Khari CrossingMolten Shrine":
		"Interlude 2: Khari Crossing — Molten Shrine",
	"questInterlude 2QimahSeven Pillars": "Interlude 2: Qimah — Seven Pillars",
	"questInterlude 3Kriar VillageLythara":
		"Interlude 3: Kriar Village — Lythara",
};

export function questLabel(key: string): string | null {
	const known = QUEST_LABELS[key];
	if (known) return known;
	const m = /^quest((?:Act|Interlude)\s+\d+|Epilog)(.+)$/.exec(key);
	if (!m) return null;
	const act = m[1];
	const rest = m[2];
	if (!act || !rest) return null;
	const split = rest.replace(/([a-z])([A-Z])/, "$1 — $2");
	return `${act}: ${split}`;
}

function stripConfigRowSuffix(name: string): string {
	const trimmed = name.trim();
	if (!trimmed.endsWith(")")) return trimmed;
	let depth = 0;
	for (let i = trimmed.length - 1; i >= 0; i--) {
		const ch = trimmed[i];
		if (ch === ")") {
			depth++;
		} else if (ch === "(") {
			depth--;
			if (depth === 0) {
				if (i > 0 && /\s/.test(trimmed[i - 1] ?? "")) {
					return trimmed.slice(0, i).trim();
				}
				return trimmed;
			}
		}
	}
	return trimmed;
}

export function configLabel(
	key: string,
	rowByKey: ReadonlyMap<string, Row>,
	pobLabels?: ReadonlyMap<string, string>,
): string {
	const quest = questLabel(key);
	if (quest) return quest;
	const row = rowByKey.get(`config:${key}`);
	const stripped = row ? stripConfigRowSuffix(row.name) : "";
	if (stripped.length > 0 && stripped !== key) return stripped;
	return pobLabels?.get(key) ?? key;
}

function buildConfigBasis(
	guide: ConfigFacts,
	user: ConfigFacts,
	rows: readonly Row[],
): ConfigBasisEntry[] {
	const guideByKey = new Map(guide.options.map((o) => [o.key, o]));
	const userByKey = new Map(user.options.map((o) => [o.key, o]));
	const rowByKey = new Map(rows.map((r) => [r.key, r]));
	const pobLabels = loadConfigLabels();
	const keys = [...new Set([...guideByKey.keys(), ...userByKey.keys()])].sort(
		byteCompare,
	);
	return keys.map((key) => {
		const g = guideByKey.get(key);
		const u = userByKey.get(key);
		const guideVal = g ? g.value : null;
		const userVal = u ? u.value : null;
		const setBy = g && u ? "both" : g ? "guide" : "user";
		const same = g !== undefined && u !== undefined && g.value === u.value;
		return {
			key,
			label: configLabel(key, rowByKey, pobLabels),
			guide: guideVal,
			user: userVal,
			setBy,
			same,
		};
	});
}

export type CompareReportOptions = {
	/** Unit order for `loopMeasure` (default "forward"); tests pass "reversed" to check order-independence. */
	loopOrder?: "forward" | "reversed";
	/** R-09c1: scenario preset for profile calculation ("none" or omitted leaves report unchanged). */
	preset?: "none" | PresetName;
	/** R-19: which of the guide's sets to compare; kinds left out keep the guide's active set. */
	guideSets?: GuideSetSelection;
	/** R-32b: `"build-file"` when the guide XML was rebuilt from a GGG `.build` file. */
	guideSource?: "build-file";
	/** R-32e: with `guideSource: "build-file"`, the PoB slots whose `.build` item could not be rebuilt (`fromBuildFile`'s `skippedSlots`). */
	guideSkippedSlots?: readonly string[];
	/** R-32e rule 7: with `guideSource: "build-file"`, support gems skipped because PoB lacks them (`fromBuildFile`'s `skippedSupports`). */
	guideSkippedSupports?: readonly SkippedSupport[];
	/** R-17w: the player's skill to compare on, by name; left out, the one the code was saved with. */
	mainSkill?: string;
};

/** R-19: the guide's sets and the compared ones, when it has several of a kind or a selection was given. */
function guideSetsBasis(
	guideXml: string,
	sel: GuideSetSelection | undefined,
): { guideSets?: GuideSetsBasis } {
	const info = parseBuild(guideXml);
	const available = guideSetLists(info);
	if (
		!hasGuideSetSelection(sel) &&
		Object.values(available).every((l) => l.length <= 1)
	)
		return {};
	const refusedTrees = refusedTreeIds(info);
	const refusedItems = weaponSet3ItemSets(guideXml);
	return {
		guideSets: {
			used: activeGuideSets(info),
			available,
			...(refusedTrees.length > 0 ? { refusedTrees } : {}),
			...(refusedItems.length > 0 ? { refusedItems } : {}),
		},
	};
}

/** The options for a CLI or MCP run: undefined when there is no preset, guide set selection or picked main skill. */
export function compareOptionsFor(
	preset: "none" | PresetName,
	guideSets: GuideSetSelection | undefined,
	mainSkill?: string,
): CompareReportOptions | undefined {
	const options: CompareReportOptions = {
		...(preset !== "none" ? { preset } : {}),
		...(hasGuideSetSelection(guideSets) ? { guideSets } : {}),
		...(mainSkill !== undefined ? { mainSkill } : {}),
	};
	return Object.keys(options).length > 0 ? options : undefined;
}

function configFactsToBuildInput(facts: ConfigFacts): EvaluateBuildInput {
	const input: PresetConfig = {};
	for (const opt of facts.options) {
		input[opt.key] = opt.value;
	}
	const customMods: string[] = [];
	for (const block of facts.customMods) {
		for (const raw of block.text.split(/\r?\n/)) {
			const line = raw.trim();
			if (line.length > 0) {
				customMods.push(line);
			}
		}
	}
	return { input, customMods };
}

type WeaponSetEhpResult = {
	saved: 1 | 2 | 3;
	ehp: { set: 1 | 2 | 3; TotalEHP: number }[];
};

/**
 * R-17k / R-33e: the set with the higher TotalEHP; a tie (relative difference ≤ 1e-9) keeps the saved set.
 * One entry means PoB kept the saved set when switched (main skill group bound to it).
 */
export function pickEhpWeaponSet(
	r: WeaponSetEhpResult,
	allowThirdSet = false,
): EhpWeaponSet {
	const validSet = (s: number): s is 1 | 2 | 3 =>
		s === 1 || s === 2 || (allowThirdSet && s === 3);
	if (!validSet(r.saved)) {
		throw new Error(
			`EhpWeaponSet does not support weapon set ${String(r.saved)}`,
		);
	}
	for (const entry of r.ehp) {
		if (!validSet(entry.set)) {
			throw new Error(
				`EhpWeaponSet does not support weapon set ${String(entry.set)}`,
			);
		}
	}
	const saved = r.ehp.find((e) => e.set === r.saved)?.TotalEHP ?? 0;
	const other = r.ehp.find((e) => e.set !== r.saved);
	if (!other)
		return { saved: r.saved, measured: r.saved, keptBy: "main-skill-set" };
	const denom = Math.max(Math.abs(saved), Math.abs(other.TotalEHP));
	const tie = denom === 0 || Math.abs(other.TotalEHP - saved) <= 1e-9 * denom;
	if (tie) return { saved: r.saved, measured: r.saved, keptBy: "equal" };
	return {
		saved: r.saved,
		measured: other.TotalEHP > saved ? other.set : r.saved,
		keptBy: "higher-ehp",
	};
}

function thirdWeaponSetMessage(label: "Guide build" | "User build"): string {
	return `${label}'s main skill is used only in the third weapon set, which this tool does not support yet.`;
}

/**
 * R-33d rules 1-2 / R-33e rule 1: the refusal message when a build's main skill is computed in
 * weapon set 3 (with `allowBoth`, refuses only when exactly one is 3; else the guide is named when
 * both are), else null.
 */
export function thirdWeaponSetRefusal(
	guide: BuildFacts,
	user: BuildFacts,
	options?: { allowBoth?: boolean },
): string | null {
	const guideIs3 = guide.skills.mainSkillWeaponSet === 3;
	const userIs3 = user.skills.mainSkillWeaponSet === 3;
	if (options?.allowBoth && guideIs3 && userIs3) return null;
	const label = guideIs3 ? "Guide build" : userIs3 ? "User build" : null;
	return label === null ? null : thirdWeaponSetMessage(label);
}

function withSet3Anoints(
	units: readonly DiffUnit[],
	anoints: readonly DiffUnit[],
): DiffUnit[] {
	const without = units.filter((u) => u.kind !== "anoint");
	const insertAt = without.findIndex(
		(u) =>
			u.kind !== "tree" &&
			u.kind !== "ascendancy" &&
			u.kind !== "attribute" &&
			u.kind !== "passive-choice" &&
			u.kind !== "item" &&
			u.kind !== "jewel",
	);
	if (insertAt === -1) return [...without, ...anoints];
	return [
		...without.slice(0, insertAt),
		...anoints,
		...without.slice(insertAt),
	];
}

/** R-12 / R-17k: `{ unrankedRows }` when some nonzero row is not ranked, else nothing. */
function unrankedField(
	rows: readonly Row[],
	mapping: WeaponSetMapping,
	mainSkillInSet3 = false,
): { unrankedRows?: UnrankedRow[] } {
	const unrankedRows = unrankedSwapSlotRows(rows, mapping, mainSkillInSet3);
	return unrankedRows.length > 0 ? { unrankedRows } : {};
}

/**
 * R-08-swap rule 1 under an R-07b main-skill choice: the sets both main skills are computed in, which
 * the mapping pairs. `fallback` when either is set 3 (the third-set plan handles that case).
 */
function mainSkillSets(
	guide: BuildFacts,
	user: BuildFacts,
	fallback: { guide: 1 | 2; user: 1 | 2 },
): { guide: 1 | 2; user: 1 | 2 } {
	const g = guide.skills.mainSkillWeaponSet;
	const u = user.skills.mainSkillWeaponSet;
	return (g === 1 || g === 2) && (u === 1 || u === 2)
		? { guide: g, user: u }
		: fallback;
}

/** R-17k: runs `fn` with the loaded build switched to weapon set `set` (no-op when null). */
async function inWeaponSet<T>(
	engine: EngineHost,
	buildId: number,
	set: 1 | 2 | 3 | null,
	fn: () => Promise<T>,
): Promise<T> {
	if (set === null) return fn();
	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId,
		kind: "weaponSet",
		set,
	});
	try {
		return await fn();
	} finally {
		await engine.call("restore", { buildId, token });
	}
}

function ehpContextFor(
	mutations: OpenMutations,
	sets: EhpWeaponSet,
): EhpContext | undefined {
	const set = ehpSwitch(sets);
	if (set === null) return undefined;
	return (fn) => mutations.during({ kind: "weaponSet", set }, fn);
}

/** R-17k: loop results with every `ehpPct` taken from the EHP-set pass (same units, same ids). */
function withEhpOf(
	saved: readonly LoopResult[],
	ehp: readonly LoopResult[],
): LoopResult[] {
	const byId = new Map(ehp.map((u) => [u.id, u]));
	return saved.map((u) => {
		const inSet = byId.get(u.id);
		if (inSet === undefined)
			throw new Error(`loopMeasure EHP pass lost unit ${u.id}`);
		const { ehpPct, resist } = inSet;
		return { ...u, ehpPct, ...(resist ? { resist } : {}) };
	});
}

/** The guide slots a loop unit fills; a one-slot weapon set has no `setKey` (R-08-weapon-pair item 5). */
function swappedSlots(u: ClassifiedUnit): string[] {
	if (u.measuredBy === "loop" && u.setKey?.startsWith("slotset:"))
		return u.setKey.slice("slotset:".length).split("+");
	return u.kind === "item" ? [u.slot] : [];
}

/** The mappings that send a guide weapon to one known slot of the user's sets 1 and 2. */
const inOneSet = (mapping: WeaponSetMapping): boolean =>
	mapping === "swapped" || mapping === "identity";

/** The user's slot for a guide weapon slot of sets 1 and 2; undefined for any other slot. */
const userWeaponSlot = (
	slot: string,
	mapping: WeaponSetMapping,
): string | undefined => {
	const other = WEAPON_SWAP[slot];
	return mapping === "swapped" || other === undefined ? other : slot;
};

/**
 * R-31: when EHP is measured in a different weapon set than the user's one a guide weapon slotset
 * lands in, the unit's EHP delta is not a measurement: flag it (`ehpPct` is left as measured).
 * With the sets the same way round that delta is 0, because Path of Building leaves out the other
 * set's weapons; any other value was measured.
 */
function markEhpNotMeasured(
	units: ClassifiedUnit[],
	mapping: WeaponSetMapping,
	measuredSet: 1 | 2 | 3 | undefined,
): ClassifiedUnit[] {
	if (!inOneSet(mapping) || measuredSet === undefined) return units;
	return units.map((u) => {
		if (u.measuredBy !== "loop") return u;
		if (mapping === "identity" && u.ehpPct !== 0) return u;
		const slots = swappedSlots(u);
		if (slots.length === 0 || !slots.every((s) => s in WEAPON_SWAP)) return u;
		const userSlots = slots.map((s) => userWeaponSlot(s, mapping) as string);
		const holds = userSlots.every((s) => s.endsWith(" Swap")) ? 2 : 1;
		if (userSlots.some((s) => s.endsWith(" Swap") !== (holds === 2))) return u;
		if (holds === measuredSet) return u;
		return { ...u, ehpNotMeasured: true, ehpNotMeasuredSet: holds };
	});
}

/**
 * R-31: same condition as `markEhpNotMeasured`, for the Compare `slot:` rows. Under a swapped
 * mapping the row's EHP comes from the wrong weapon-set pairing; otherwise it is 0, as above.
 * `ehpPercent` is left as measured.
 */
function markRowsEhpNotMeasured(
	rows: readonly Row[],
	mapping: WeaponSetMapping,
	measuredSet: 1 | 2 | 3 | undefined,
): Row[] {
	if (!inOneSet(mapping) || measuredSet === undefined) return [...rows];
	return rows.map((r) => {
		if (!r.key.startsWith("slot:")) return r;
		if (mapping === "identity" && r.ehpPercent !== 0) return r;
		const userSlot = userWeaponSlot(r.key.slice("slot:".length), mapping);
		if (userSlot === undefined) return r;
		const holds = userSlot.endsWith(" Swap") ? 2 : 1;
		if (holds === measuredSet) return r;
		return { ...r, ehpNotMeasured: true as const, ehpNotMeasuredSet: holds };
	});
}

/** The set to switch to for EHP, or null when the measured set is the saved one. */
const ehpSwitch = (s: EhpWeaponSet): 1 | 2 | 3 | null =>
	s.measured === s.saved ? null : s.measured;

async function readWeaponSetEhp(
	engine: EngineHost,
	buildId: number,
	allowThirdSet = false,
): Promise<EhpWeaponSet> {
	return pickEhpWeaponSet(
		await engine.call<WeaponSetEhpResult>("weaponSetEhp", { buildId }),
		allowThirdSet,
	);
}

type RawProfileTotals = {
	/** Player CombinedDPS as the build is: the figure kept when `dpsStat` is "none". */
	CombinedDPS: number;
	/** R-17p: each DPS stat as the ranked rows read it (bridge `sidebarPowerValue`). */
	sidebar: SidebarDps;
	/** R-17t: the ones whose value is not finite. */
	infinite: readonly SidebarDpsStat[];
	TotalEHP: number;
};

function finalizeProfileTotals(
	t: RawProfileTotals,
	dpsStat: DpsStat,
): ProfileTotals {
	return {
		// R-17p: the field holds the report's dpsStat, read as the rows read it (R-17n for AverageDamage); "none" keeps CombinedDPS.
		CombinedDPS: dpsStat === "none" ? t.CombinedDPS : t.sidebar[dpsStat],
		TotalEHP: t.TotalEHP,
	};
}

/** The DPS stats as the build is (read as the ranked rows read them, R-17p); TotalEHP in weapon set `ehpSet` (R-17k) when not null. */
async function readProfileTotals(
	engine: EngineHost,
	buildId: number,
	ehpSet: 1 | 2 | 3 | null = null,
): Promise<RawProfileTotals> {
	const { output, sidebar, infinite } = await engine.call<{
		output: { CombinedDPS?: number | null; TotalEHP?: number };
		sidebar?: Partial<SidebarDps>;
		infinite?: SidebarDpsStat[];
	}>("calc", {
		buildId,
		keys: ["CombinedDPS", "TotalEHP"],
		sidebar: SIDEBAR_DPS_STATS,
	});
	const ehp =
		ehpSet === null
			? output.TotalEHP
			: (
					await inWeaponSet(engine, buildId, ehpSet, () =>
						engine.call<{ output: { TotalEHP?: number } }>("calc", {
							buildId,
							keys: ["TotalEHP"],
						}),
					)
				).output.TotalEHP;
	return {
		CombinedDPS: output.CombinedDPS ?? 0,
		sidebar: readSidebarDps(sidebar),
		infinite: infinite ?? [],
		TotalEHP: ehp ?? 0,
	};
}

type BuildFactsWithSpirit = BuildFacts & {
	spirit: BuildSpirit;
	/** R-20: gems with no resolved effect, and the item ids PoB2 registered (lua/facts.lua). */
	loadCheck?: {
		unrecognisedGems: string[];
		itemIds: number[];
		/** R-35: saved passives of the selected Spec PoB left unallocated on load. */
		unallocatedPassives?: UnallocatedPassive[];
		/** R-35b: what is left of an older save's quest rewards. */
		questLoad?: QuestLoad;
	};
};

const xmlTextUnescape = (s: string) =>
	s
		.replaceAll("&quot;", '"')
		.replaceAll("&apos;", "'")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&");

const RARITY_LINE_RE = /^Rarity:\s*(\S+)/i;
const PROPERTY_LINE_RE = /^[^:{}]+:\s/;

/**
 * R-20: the display name of an item from its XML text: the lines after `Rarity:` up to the first
 * property or mod line (rare/unique: name and base; normal/magic: one line), joined by a space.
 */
export function itemNameFromText(text: string): string {
	const lines = text
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l !== "");
	const r = lines.findIndex((l) => RARITY_LINE_RE.test(l));
	const rarity = (RARITY_LINE_RE.exec(lines[r] ?? "")?.[1] ?? "").toUpperCase();
	const max = rarity === "NORMAL" || rarity === "MAGIC" ? 1 : 2;
	const name: string[] = [];
	for (const l of lines.slice(r + 1)) {
		if (name.length >= max || PROPERTY_LINE_RE.test(l)) break;
		name.push(l);
	}
	return name.join(" ");
}

/** R-20: `<Item id>` elements of the XML (outside comments, CDATA and Notes), with their names. */
export function xmlItems(xml: string): { id: number; name: string }[] {
	const masked = maskXmlNoise(xml);
	const out: { id: number; name: string }[] = [];
	for (const m of masked.matchAll(/<Item(?=[\s/>])[^<>]*>/g)) {
		const idAttr = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(m[0]);
		const id = Number(idAttr?.[1] ?? idAttr?.[2]);
		if (!idAttr || !Number.isInteger(id)) continue;
		let name = "";
		if (!m[0].endsWith("/>")) {
			const start = m.index + m[0].length;
			const next = masked.indexOf("<", start);
			const text = xml.slice(start, next === -1 ? undefined : next);
			name = itemNameFromText(xmlTextUnescape(text));
		}
		out.push({ id, name: name || `Item ${id}` });
	}
	return out;
}

function dedupe(names: readonly string[]): string[] {
	return [...new Set(names)];
}

function unrecognisedSide(
	xml: string,
	facts: BuildFactsWithSpirit,
): UnrecognisedSide {
	const check = facts.loadCheck;
	if (!check) return { gems: [], items: [] };
	const loaded = new Set(check.itemIds);
	return {
		gems: dedupe(check.unrecognisedGems),
		items: dedupe(
			xmlItems(xml)
				.filter((item) => !loaded.has(item.id))
				.map((item) => item.name),
		),
	};
}

/** R-20: the report field, only when either side has an unrecognised gem or a dropped item. */
function unrecognisedField(
	guideXml: string,
	guideFacts: BuildFactsWithSpirit,
	userXml: string,
	userFacts: BuildFactsWithSpirit,
): { unrecognised?: UnrecognisedReport } {
	const guide = unrecognisedSide(guideXml, guideFacts);
	const user = unrecognisedSide(userXml, userFacts);
	const flagged = [guide, user].some(
		(s) => s.gems.length > 0 || s.items.length > 0,
	);
	return flagged ? { unrecognised: { guide, user } } : {};
}

/** R-35: the report field, only when PoB left a saved passive unallocated on either side. */
function unallocatedPassivesField(
	guideFacts: BuildFactsWithSpirit,
	userFacts: BuildFactsWithSpirit,
): { unallocatedPassives?: UnallocatedPassivesReport } {
	const guide = guideFacts.loadCheck?.unallocatedPassives ?? [];
	const user = userFacts.loadCheck?.unallocatedPassives ?? [];
	return guide.length > 0 || user.length > 0
		? { unallocatedPassives: { guide, user } }
		: {};
}

/** R-35b: the report field, only when either side lost quest rewards. A preset puts the fixed ones back (R-09q). */
function lostQuestRewardsField(
	guideXml: string | undefined,
	userXml: string,
	loaded: PreparedBuilds["questLoad"],
): { lostQuestRewards?: LostQuestRewardsReport } {
	const side = (xml: string | undefined, load: QuestLoad | undefined) =>
		xml !== undefined && load ? lostQuestRewards(xml, load) : undefined;
	const guide = side(guideXml, loaded.guide);
	const user = side(userXml, loaded.user);
	return guide || user
		? {
				lostQuestRewards: {
					...(guide ? { guide } : {}),
					...(user ? { user } : {}),
				},
			}
		: {};
}

function readFactsWithSpirit(
	engine: EngineHost,
	buildId: number,
): Promise<BuildFactsWithSpirit> {
	return readFacts(engine, buildId) as Promise<BuildFactsWithSpirit>;
}

/** R-07: `items` (read in the saved weapon set) with the charms that count in the EHP set too. */
async function withEhpSetCharms(
	engine: EngineHost,
	buildId: number,
	items: ItemsFacts,
	ehpWeaponSet: EhpWeaponSet,
): Promise<ItemsFacts> {
	const set = ehpSwitch(ehpWeaponSet);
	if (set === null) return items;
	const inSet = await inWeaponSet(engine, buildId, set, () =>
		readFacts(engine, buildId),
	);
	return inEitherWeaponSet(items, inSet.items);
}

/**
 * R-11h: the profile's Spirit without the quest rewards it adds; undefined when the build has every one that
 * gives Spirit. The build as saved already has that figure, and nothing is calculated again when the rewards'
 * flat Spirit is the whole difference between it and the profile.
 */
async function spiritWithoutAddedQuests(
	engine: EngineHost,
	buildId: number,
	mutation: { questNodes?: true },
	saved: BuildSpirit,
	profile: BuildSpirit,
): Promise<BuildSpirit["withoutAddedQuests"]> {
	if (!mutation.questNodes) return undefined;
	const { names, flat } = await engine.call<{ names: string[]; flat: number }>(
		"missingQuestSpirit",
		{ buildId },
	);
	if (names.length === 0) return undefined;
	if (
		saved.total + flat === profile.total &&
		saved.reserved === profile.reserved
	)
		return { names, total: saved.total, unreserved: saved.unreserved };
	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId,
		...mutation,
		questNodes: false,
	});
	try {
		const { spirit } = await readFactsWithSpirit(engine, buildId);
		return { names, total: spirit.total, unreserved: spirit.unreserved };
	} finally {
		await engine.call("restore", { buildId, token });
	}
}

/** The realistic profile; also picks the build's EHP weapon set under it (R-17k: the rows' config). */
async function measureRealisticProfile(
	engine: EngineHost,
	buildId: number,
	mutation: {
		kind: "configBatch";
		reset: true;
		values: PresetConfig;
		/** R-09q: allocate the loaded 1_0 tree's fixed quest nodes (realistic and pobDefault only). */
		questNodes?: true;
		customMods: CustomModsBlock[];
		flasksAndCharms?: "all";
	},
	savedSpirit: BuildSpirit,
	allowThirdSet = false,
): Promise<{
	totals: RawProfileTotals;
	spirit: BuildSpirit;
	ehpWeaponSet: EhpWeaponSet;
	/** The items as PoB counts them under this profile (R-07: which charms count). */
	items: ItemsFacts;
}> {
	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId,
		...mutation,
	});
	let measured: Awaited<ReturnType<typeof measureRealisticProfile>>;
	try {
		const ehpWeaponSet = await readWeaponSetEhp(engine, buildId, allowThirdSet);
		const totals = await readProfileTotals(
			engine,
			buildId,
			ehpSwitch(ehpWeaponSet),
		);
		const { spirit, items } = await readFactsWithSpirit(engine, buildId);
		measured = {
			totals,
			spirit,
			ehpWeaponSet,
			items: await withEhpSetCharms(engine, buildId, items, ehpWeaponSet),
		};
	} finally {
		await engine.call("restore", { buildId, token });
	}
	// Nothing else is open on the build here, so there is nothing to make again.
	const redo = async () => {};
	const withoutAddedQuests = await orLost({ redo }, async () => ({
		spirit: await spiritWithoutAddedQuests(
			engine,
			buildId,
			mutation,
			savedSpirit,
			measured.spirit,
		),
	})).then((r) => (r ? r.spirit : { notMeasured: true as const }));
	return withoutAddedQuests
		? { ...measured, spirit: { ...measured.spirit, withoutAddedQuests } }
		: measured;
}

async function measureProfile(
	engine: EngineHost,
	buildId: number,
	mutation: {
		kind: "configBatch";
		reset: true;
		values: PresetConfig;
		/** R-09q: allocate the loaded 1_0 tree's fixed quest nodes (realistic and pobDefault only). */
		questNodes?: true;
		customMods: CustomModsBlock[];
		flasksAndCharms?: "all";
	},
	ehpSet: 1 | 2 | 3 | null,
): Promise<RawProfileTotals> {
	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId,
		...mutation,
	});
	try {
		return await readProfileTotals(engine, buildId, ehpSet);
	} finally {
		await engine.call("restore", { buildId, token });
	}
}

/** R-07: the row's name also says where the guide has the item, when that is another slot or socket; a charm the guide's own build does not count is flagged. */
function nameGuidePlaces(
	rows: readonly Row[],
	units: readonly DiffUnit[],
): Row[] {
	const guidePlace = new Map<string, string>();
	const uncounted = new Set<string>();
	for (const u of units) {
		if (u.kind === "item" && u.overGuideLimit) uncounted.add(`slot:${u.slot}`);
		if (u.kind === "item" && u.guideSlot !== undefined)
			guidePlace.set(`slot:${u.slot}`, u.guideSlot);
		if (u.kind === "jewel" && u.guideNodeId !== undefined)
			guidePlace.set(`jewel:${u.nodeId}`, `socket ${u.guideNodeId}`);
	}
	return rows.map((r) => {
		const place = guidePlace.get(r.key);
		return {
			...r,
			...(place ? { name: `${r.name} (guide: ${place})` } : {}),
			...(uncounted.has(r.key)
				? { flags: [...(r.flags ?? []), OVER_GUIDE_LIMIT_NOTE] }
				: {}),
		};
	});
}

/**
 * R-32e: the slots whose guide item could not be rebuilt, once the guide's charms are placed: any
 * charm slot left without a guide charm may be the one the missing charm belongs to.
 */
function placedSkippedSlots(
	skipped: readonly string[],
	placed: ItemsFacts,
): string[] {
	const isCharm = (slot: string) => slot.startsWith("Charm ");
	if (!skipped.some(isCharm)) return [...skipped];
	const empty = placed.slots.filter((s) => isCharm(s.slot) && s.item === null);
	return [...skipped.filter((s) => !isCharm(s)), ...empty.map((s) => s.slot)];
}

type NodeLabeler = ReturnType<typeof makeNodeLabeler>;

/** A tree row's name gets its location when it is a small passive and its weapon set when it has one (R-17q); an empty or key-only name gets the plain unnamed-passive label. */
export function nameNodeRow(
	row: Row,
	nodeLabel: NodeLabeler,
	mapping?: WeaponSetMapping,
): Row {
	const m = /^node:(\d+)$/.exec(row.key);
	if (!m) return row;
	const own =
		row.name.trim() !== "" && row.name !== row.key ? row.name : undefined;
	return {
		...row,
		name: withWeaponSet(nodeLabel(Number(m[1]), own), row.weaponSet, mapping),
	};
}

function collectTreeNodeNames(
	units: readonly ClassifiedUnit[],
	guideNodes: readonly NodeFact[],
	userNodes: readonly NodeFact[],
	nodeLabel: NodeLabeler,
): Record<string, string> {
	const guideById = new Map(guideNodes.map((n) => [n.id, n.name.trim()]));
	const userById = new Map(userNodes.map((n) => [n.id, n.name.trim()]));
	const entries = new Map<number, string>();
	for (const unit of units) {
		if (unit.kind !== "tree") continue;
		const primary = unit.op === "add" ? guideById : userById;
		const secondary = unit.op === "add" ? userById : guideById;
		for (const id of unit.nodes) {
			const name = nodeLabel(
				id,
				primary.get(id) || secondary.get(id) || undefined,
			);
			if (!entries.has(id)) entries.set(id, name);
		}
	}
	const out: Record<string, string> = {};
	for (const id of [...entries.keys()].sort((a, b) => a - b)) {
		out[String(id)] = entries.get(id) as string;
	}
	return out;
}

/** The weapon set of every set-bound passive in the tree units: the guide's for paths to add, else the user's. */
function collectTreeNodeSets(
	units: readonly ClassifiedUnit[],
	nodes: Record<"guide" | "user", readonly NodeFact[]>,
): NonNullable<CompareTree["nodeSets"]> {
	const setsOf = (build: "guide" | "user", op: "add" | "remove") => {
		const listed = new Set(
			units.flatMap((u) => (u.kind === "tree" && u.op === op ? u.nodes : [])),
		);
		return Object.fromEntries(
			nodes[build].flatMap(({ id, allocMode }) =>
				listed.has(id) && allocMode !== 0
					? [[String(id), allocMode as 1 | 2 | 3]]
					: [],
			),
		);
	};
	return { guide: setsOf("guide", "add"), user: setsOf("user", "remove") };
}

/** R-17l: the user build's main gem (a separate load: the engine holds one build at a time). */
type LoadedBuild = {
	buildId: number;
	facts: BuildFactsWithSpirit;
	/** R-09: read on the build as loaded; undefined without a preset. */
	signals: ConfigSignalsResult["signals"] | undefined;
};

/** R-17w: `main` is the skill the player picked, selected as PoB's dropdowns do; without it the saved one stays. */
async function loadXml(
	engine: EngineHost,
	name: "guide" | "user",
	xml: string,
	main?: SelectableSkill,
): Promise<number> {
	const { buildId } = await engine.call<{ buildId: number }>("load", {
		xml,
		name,
		...(main
			? { main: { group: main.group, skill: main.skill, name: main.name } }
			: {}),
	});
	return buildId;
}

/**
 * R-06-auto-level: an auto-level build saved at the level PoB shows for it, set by hand; any other build as it is. PoB takes that
 * level from the passives, but only after calculating (`EstimatePlayerProgress`, `Modules/Build.lua`), and `ImportBuild` never
 * does: without this, the first numbers and PoB's copy of the guide are of the level saved in the code.
 */
async function atShownLevel(
	engine: EngineHost,
	name: "guide" | "user",
	xml: string,
): Promise<string> {
	if (!isAutoLevel(xml)) return xml;
	const { level } = await engine.call<{ level: number }>("load", { xml, name });
	return savedAtLevel(xml, level);
}

async function loadBuild(
	engine: EngineHost,
	name: "guide" | "user",
	xml: string,
	preset: PresetName | undefined,
	main?: SelectableSkill,
): Promise<LoadedBuild> {
	const buildId = await loadXml(engine, name, xml, main);
	const facts = await readFactsWithSpirit(engine, buildId);
	return {
		buildId,
		facts,
		signals: await readSignals(engine, buildId, preset),
	};
}

async function readSignals(
	engine: EngineHost,
	buildId: number,
	preset: PresetName | undefined,
): Promise<LoadedBuild["signals"]> {
	if (!preset) return undefined;
	const { signals } = await engine.call<ConfigSignalsResult>("configSignals", {
		buildId,
		values: PRESETS[preset],
	});
	return signals;
}

/** R-09j: the realistic config of a build; the evaluator resolves the aligned main skill when R-17l switched it. */
function realisticConfigOf(
	build: LoadedBuild,
	preset: PresetName | undefined,
	main?: MainSkill,
	skill?: number,
): RealisticConfigResult | undefined {
	if (!preset || !build.signals) return undefined;
	const input = configFactsToBuildInput(build.facts.config);
	if (main?.switchedFrom !== undefined) {
		input.alignedMain = {
			group: main.group,
			gem: main.gem,
			...(skill !== undefined ? { skill } : {}),
		};
	}
	return evaluateRealisticConfig(build.signals, preset, input);
}

/** R-17t/R-17u: the loaded build's DPS lines in each weapon set it can use, under the config the rows use. */
async function readWeaponSetDps(
	engine: EngineHost,
	buildId: number,
	realistic: RealisticConfigResult | undefined,
): Promise<WeaponSetDps> {
	const read = () => engine.call<WeaponSetDps>("weaponSetDps", { buildId });
	if (!realistic) return read();
	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId,
		kind: "configBatch",
		reset: true,
		values: realistic.values,
		questNodes: true,
		customMods: [],
		flasksAndCharms: "all",
	});
	try {
		return await read();
	} finally {
		await engine.call("restore", { buildId, token });
	}
}

/**
 * One R-17m alignment candidate: a guide group (1-based) and the skill (1-based) to select in it;
 * `skill` is undefined when PoB had not listed the group's skills, so it is read after the switch.
 */
export type MainSkillCandidate = { group: number; skill?: number };

/** R-17l: the group has an enabled non-support gem named `name`. */
function hasActiveGem(group: SkillGroupFact, name: string): boolean {
	return group.gems.some((g) => g.enabled && !g.support && g.name === name);
}

/** R-17m: one group's candidate (see `mainSkillCandidates`), and whether the skill is already selected. */
function groupCandidate(
	group: SkillGroupFact,
	index: number,
	userMainGem: string,
	savedGroup: number,
): { candidate: MainSkillCandidate; selected: boolean } | undefined {
	if (!group.enabled) return undefined;
	const names = group.skillNames ?? [];
	if (names.length === 0) {
		return index !== savedGroup && hasActiveGem(group, userMainGem)
			? { candidate: { group: index }, selected: false }
			: undefined;
	}
	const skill = names.indexOf(userMainGem) + 1;
	if (skill === 0) return undefined;
	const sel = group.selectedSkill ?? 0;
	const selected = sel > 0 && names[sel - 1] === userMainGem;
	if (index === savedGroup && selected) return undefined;
	return { candidate: { group: index, skill }, selected };
}

/**
 * R-17m: the guide groups whose selected-skill list holds the user's main skill, in pick order.
 * Candidates are the enabled groups listing `userMainGem` (non-empty), the saved main group only
 * when its selected skill differs; groups where the skill is already selected come first, then by
 * group index; the skill is the lowest index with that name. A group PoB left unlisted (empty list:
 * CalcSetup.lua:2427-2431 fills it only for groups in the calculated weapon set) is a candidate
 * when one of its enabled non-support gems has that name (R-17l). Exported for tests only.
 */
export function mainSkillCandidates(
	groups: readonly SkillGroupFact[],
	userMainGem: string,
	savedGroup: number,
): MainSkillCandidate[] {
	if (userMainGem === "") return [];
	const selectedFirst: MainSkillCandidate[] = [];
	const others: MainSkillCandidate[] = [];
	groups.forEach((group, i) => {
		const c = groupCandidate(group, i + 1, userMainGem, savedGroup);
		if (c) (c.selected ? selectedFirst : others).push(c.candidate);
	});
	return [...selectedFirst, ...others];
}

/**
 * R-17m: the skill to select in `group` once it is main, read from PoB's refreshed list: the
 * selected one when it already is `userMainGem`, else the lowest index with that name; 0 if none.
 */
async function selectedSkillAfterSwitch(
	engine: EngineHost,
	buildId: number,
	group: number,
	userMainGem: string,
): Promise<number> {
	const facts = await readFacts(engine, buildId);
	const g = facts.skills.groups[group - 1];
	const names = g?.skillNames ?? [];
	const selected = g?.selectedSkill ?? 0;
	if (selected > 0 && names[selected - 1] === userMainGem) return selected;
	return names.indexOf(userMainGem) + 1;
}

/**
 * R-09k: measures the user's main gem at the guide's stage (one `skillStage` mutate on the user build,
 * restored before returning) under whatever config is loaded. The gem is the one PoB uses as the
 * main skill (bridge `stageGem`), read under that config, and the trigger is decided on that same
 * reading, so a config that moves the main skill can neither send the mutate to another gem nor drop
 * or invent the row; the mutate also checks the gem grants the main skill's id.
 * No row when the stages match, the bridge could not locate the gem or its skill id, or `dpsStat` is
 * "none"; FullDPS falls back to TotalDPS when the main group is not in FullDPS.
 */
async function measureStageReview(
	engine: Pick<EngineHost, "call">,
	userId: number,
	guideMain: MainSkill,
	dpsStat: DpsStat,
): Promise<StageReview | undefined> {
	// Only checks that do not depend on the user's reading before the window.
	if (!guideMain.stage || dpsStat === "none") return undefined;
	const before = await engine.call<MainSkill>("mainSkill", { buildId: userId });
	const request = stageReviewRequest(guideMain, before);
	const stat = stageMeasureStat(dpsStat, before);
	const mutation = request && stageMutation(request, before);
	if (!stat || !mutation?.skillId) return undefined;
	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId: userId,
		kind: "skillStage",
		...mutation,
	});
	let after: MainSkill;
	try {
		after = await engine.call<MainSkill>("mainSkill", { buildId: userId });
	} finally {
		await engine.call("restore", { buildId: userId, token });
	}
	return stageReviewRow(
		guideMain,
		before,
		stat,
		before[stat] ?? 0,
		after[stat] ?? 0,
	);
}

/**
 * R-09l: measures the user's main gem with the guide's stat set (one `skillStatSet` mutate on the
 * user build, restored before returning) under whatever config is loaded. The target gem comes from
 * the user's main skill read under that config, so a config that moves the main skill cannot send
 * the mutate to another gem. No row when the sets match, the gem cannot be located, `dpsStat` is
 * "none" or the change rounds to 0.0 %.
 */
async function measureStatSetReview(
	engine: Pick<EngineHost, "call">,
	userId: number,
	guideMain: MainSkill,
	userMain: MainSkill,
	dpsStat: DpsStat,
): Promise<StatSetReview | undefined> {
	if (!statSetReviewRequest(guideMain, userMain)) return undefined;
	const before = await engine.call<MainSkill>("mainSkill", { buildId: userId });
	const request = statSetReviewRequest(guideMain, before);
	const stat = statSetMeasureStat(dpsStat, before);
	if (!request || !stat) return undefined;
	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId: userId,
		kind: "skillStatSet",
		...request,
	});
	let after: MainSkill;
	try {
		after = await engine.call<MainSkill>("mainSkill", { buildId: userId });
	} finally {
		await engine.call("restore", { buildId: userId, token });
	}
	return (
		statSetReviewRow(
			guideMain,
			before,
			stat,
			before[stat] ?? 0,
			after[stat] ?? 0,
		) ?? undefined
	);
}

type Reviews = { stageReview?: StageReview; statSetReview?: StatSetReview };

/**
 * R-09k then R-09l, one after the other on the user build: each mutate is restored before the next,
 * so neither review sees the other's change. Absent rows are left out. Exported for tests only.
 */
export async function measureReviews(
	engine: Pick<EngineHost, "call">,
	userId: number,
	guideMain: MainSkill,
	userMain: MainSkill,
	dpsStat: DpsStat,
): Promise<Reviews> {
	const stageReview = await measureStageReview(
		engine,
		userId,
		guideMain,
		dpsStat,
	);
	const statSetReview = await measureStatSetReview(
		engine,
		userId,
		guideMain,
		userMain,
		dpsStat,
	);
	return {
		...(stageReview ? { stageReview } : {}),
		...(statSetReview ? { statSetReview } : {}),
	};
}

/**
 * R-17o: the `skillStatSet` mutate that gives the switched guide gem the user's effective stat set,
 * or null when the guide saved one, the sets already match or differ in granted effect, the index is
 * not valid for the guide's skill, or the gem PoB uses is not located.
 */
function alignedStatSetRequest(
	guide: MainSkill,
	userStatSet: StatSetReading | undefined,
): { group: number; index: number; skillId: string; statSet: number } | null {
	const g = guide.statSet;
	const u = userStatSet;
	if (!g || !u || g.saved !== null || g.skillId !== u.skillId) return null;
	if (g.effective === u.effective) return null;
	if (!Number.isInteger(u.effective)) return null;
	if (u.effective < 1 || u.effective > g.labels.length) return null;
	if (!guide.statSetGem) return null;
	return {
		group: guide.group,
		index: guide.statSetGem.index,
		skillId: g.skillId,
		statSet: u.effective,
	};
}

/**
 * R-17o: applies `alignedStatSetRequest` to the switched guide (its restore token pushed onto
 * `tokens`) and returns the re-read main skill with `statSet.saved` kept null; `main` unchanged
 * when there is nothing to fill.
 */
async function alignStatSet(
	engine: EngineHost,
	guideId: number,
	main: MainSkill,
	userStatSet: StatSetReading | undefined,
	tokens: number[],
): Promise<MainSkill> {
	const fill = alignedStatSetRequest(main, userStatSet);
	if (!fill) return main;
	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId: guideId,
		kind: "skillStatSet",
		...fill,
	});
	tokens.push(token);
	const filled = await engine.call<MainSkill>("mainSkill", {
		buildId: guideId,
	});
	if (filled.gem !== main.gem || !filled.statSet) return filled;
	// The guide saved none: report it as unsaved with the user's set in effect.
	return { ...filled, statSet: { ...filled.statSet, saved: null } };
}

/**
 * R-17l/R-17m: runs `fn` with the guide's main skill, switched to the user's main skill when the
 * saved one differs (group and selected skill from `mainSkillCandidates`, the first whose switch
 * PoB confirms); the guide is restored afterwards. `fn` also gets the selected skill index when
 * switched (R-09j `alignedMain.skill`). R-17o: when switched and the guide's gem saved no stat set,
 * the guide takes the user's effective stat set (`userStatSet`, one `skillStatSet` mutate restored
 * with the switch); the main skill passed to `fn` keeps `statSet.saved` null. Exported for tests only.
 */
export async function withGuideMainAligned(
	engine: EngineHost,
	guideId: number,
	guideFacts: BuildFacts,
	userMainGem: string,
	fn: (main: MainSkill, skill?: number) => Promise<void>,
	userStatSet?: StatSetReading,
): Promise<void> {
	const saved = await engine.call<MainSkill>("mainSkill", {
		buildId: guideId,
	});
	if (userMainGem === "" || saved.gem === userMainGem) return fn(saved);
	for (const candidate of mainSkillCandidates(
		guideFacts.skills.groups,
		userMainGem,
		saved.group,
	)) {
		const { group } = candidate;
		const tokens: number[] = [];
		try {
			const mutate = async (skill?: number) => {
				const { token } = await engine.call<{ token: number }>("mutate", {
					buildId: guideId,
					kind: "mainSocketGroup",
					group,
					...(skill !== undefined ? { skill } : {}),
				});
				tokens.push(token);
			};
			await mutate(candidate.skill);
			let skill = candidate.skill;
			if (skill === undefined) {
				// Unlisted group: once main, PoB lists it; select the user's skill by name.
				skill = await selectedSkillAfterSwitch(
					engine,
					guideId,
					group,
					userMainGem,
				);
				if (skill === 0) continue;
				await mutate(skill);
			}
			let main = await engine.call<MainSkill>("mainSkill", {
				buildId: guideId,
			});
			if (main.gem !== userMainGem) continue;
			main = await alignStatSet(engine, guideId, main, userStatSet, tokens);
			return await fn(
				{ ...main, switchedFrom: { group: saved.group, gem: saved.gem } },
				skill,
			);
		} finally {
			for (const token of tokens.reverse()) {
				await engine.call("restore", { buildId: guideId, token });
			}
		}
	}
	return fn(saved);
}

type PreparedBuilds = {
	/** Both builds as compared: saved on the weapon set their DPS is measured in (R-17u). */
	guideXml: string;
	userXml: string;
	/** Present only when a side is not compared in its saved set. */
	dpsWeaponSet?: { guide: DpsWeaponSet; user: DpsWeaponSet };
	/** The user's main skill, which decides the guide group that is main (R-17l). */
	userMain: MainSkill;
	/** R-17v rule 3: no DPS is measured, and the guide keeps its own main skill. */
	noSkill: boolean;
	/** R-17v rule 4: the same, unless the DPS is Full DPS, which does not depend on the main skill. */
	noMainSkill: boolean;
	/** Read on `userXml`; undefined when they are still to be read. */
	userSignals: LoadedBuild["signals"];
	userDps: WeaponSetDps;
	/** R-17w: the skill the player picked, for every later load of `userXml`; and the main skill as saved. */
	picked?: { skill: SelectableSkill; saved: MainSkill };
	/** Loaded, with its own main skill. */
	guide: LoadedBuild;
	guideSavedGem: string;
	/** R-35b: each code as it was saved, before any change of weapon set: the Spirit it saved is that set's. */
	questLoad: Partial<Record<"guide" | "user", QuestLoad>>;
	/** Of the guide's main skill after R-17l; absent for a `.build` guide, whose DPS is not measured. */
	guideDps?: WeaponSetDps;
};

type PreparedUser = {
	build: LoadedBuild;
	main: MainSkill;
	dps: WeaponSetDps;
	picked?: { skill: SelectableSkill; saved: MainSkill };
};

/** The user's build with the main skill it is compared on: the saved one, or `mainSkill` (R-17w). */
async function prepareUser(
	engine: EngineHost,
	xml: string,
	preset: PresetName | undefined,
	mainSkill: string | undefined,
): Promise<PreparedUser> {
	const read = async (skill?: SelectableSkill) => {
		const build = await loadBuild(engine, "user", xml, preset, skill);
		const { buildId } = build;
		const main = await engine.call<MainSkill>("mainSkill", { buildId });
		const config = realisticConfigOf(build, preset);
		return {
			build,
			main,
			dps: await readWeaponSetDps(engine, buildId, config),
		};
	};
	const saved = await read();
	if (mainSkill === undefined) return saved;
	const skill = resolveMainSkill(selectableSkills(saved.dps), mainSkill);
	const { main, build } = saved;
	const selected = hasMainSkill(build.facts.skills.groups, main);
	return {
		...(await read(skill)),
		picked: { skill, saved: selected ? main : { ...main, gem: "" } },
	};
}

/** R-17v rules 3 and 4: the config section gives no skill's name to PoB's "Punch". */
function nameStandIn(
	signals: ConfigSignalsResult["signals"],
	main: MainSkill,
): void {
	if (main.defaultAttack) return;
	for (const skill of [signals.mainSkill, ...signals.skills])
		if (skill.name.trim() === main.gem) skill.name = UNARMED_ATTACK;
}

/** Reads what both builds must be known for before either is measured, and leaves the guide loaded. */
async function prepareBuilds(
	engine: EngineHost,
	guideXml: string,
	userXml: string,
	preset: PresetName | undefined,
	isPartialGuide: boolean,
	mainSkill: string | undefined,
): Promise<PreparedBuilds> {
	const user = await prepareUser(engine, userXml, preset, mainSkill);
	const { main: userMain, dps: userDps } = user;
	const { groups } = user.build.facts.skills;
	const noSkill = !hasSkill(groups);
	const noMainSkill = !noSkill && !hasMainSkill(groups, userMain);
	const guide = await loadBuild(engine, "guide", guideXml, preset);
	const out: PreparedBuilds = {
		guideXml,
		userXml,
		userMain,
		noSkill,
		noMainSkill,
		userSignals: user.build.signals,
		userDps,
		...(user.picked ? { picked: user.picked } : {}),
		guide,
		guideSavedGem: "",
		questLoad: {
			guide: guide.facts.loadCheck?.questLoad,
			user: user.build.facts.loadCheck?.questLoad,
		},
	};
	let guideDps: WeaponSetDps | undefined;
	if (!isPartialGuide)
		await withGuideMainAligned(
			engine,
			guide.buildId,
			guide.facts,
			noSkill || noMainSkill ? "" : userMain.gem,
			async (main, skill) => {
				out.guideSavedGem = main.switchedFrom?.gem ?? main.gem;
				guideDps = comparedWith(
					await readWeaponSetDps(
						engine,
						guide.buildId,
						realisticConfigOf(guide, preset, main, skill),
					),
					main.gem === userMain.gem,
				);
			},
			userMain.statSet,
		);
	if (guideDps) out.guideDps = guideDps;
	const shared = dpsStatForSets(userDps, guideDps);
	const stat =
		noSkill || (noMainSkill && shared !== "FullDPS") ? "none" : shared;
	const inBestSet = (dps: WeaponSetDps): DpsWeaponSet => ({
		saved: dps.saved,
		measured: pickDpsWeaponSet(dps, stat),
	});
	const sets = {
		user: inBestSet(userDps),
		// A `.build` guide has no DPS: its own set is the one it was rebuilt on.
		guide: inBestSet(
			guideDps ?? { saved: activeWeaponSet(guideXml), sets: [] },
		),
	};
	const moved = (s: DpsWeaponSet) => s.measured !== s.saved;
	if (!moved(sets.user) && !moved(sets.guide)) return out;
	out.dpsWeaponSet = sets;
	if (moved(sets.user)) {
		out.userXml = savedOnWeaponSet(userXml, sets.user.measured as 1 | 2);
		out.userSignals = undefined;
	}
	if (moved(sets.guide)) {
		out.guideXml = savedOnWeaponSet(guideXml, sets.guide.measured as 1 | 2);
		out.guide = await loadBuild(engine, "guide", out.guideXml, preset);
	}
	return out;
}

/** R-17w: the skills to pick from, the picked one, and the notice (rule 4: not for a picked skill, a `.build` guide or Full DPS). */
function mainSkillFields(
	prepared: PreparedBuilds,
	userMain: MainSkill,
	dpsStat: DpsStat,
): Pick<CompareReport, "playerSkills" | "mainSkillChoice" | "mainSkillNotice"> {
	const { picked, guideDps, guideSavedGem } = prepared;
	const skills = selectableSkills(prepared.userDps);
	const notice =
		picked || !guideDps || dpsStat === "FullDPS" || prepared.noMainSkill
			? undefined
			: mainSkillNotice(
					{ gem: guideSavedGem, skills: selectableSkills(guideDps) },
					{ gem: userMain.gem, skills },
				);
	return {
		playerSkills: playerSkills(skills, userMain),
		...(picked
			? {
					mainSkillChoice: {
						group: picked.skill.group,
						name: picked.skill.name,
						saved: { group: picked.saved.group, name: picked.saved.gem },
					},
				}
			: {}),
		...(notice ? { mainSkillNotice: notice } : {}),
	};
}

/** R-17t: a build's DPS lines in the set it is compared in, with every stat that is infinite in one of `profiles` too. */
function dpsLinesOf(
	dps: WeaponSetDps,
	compared: DpsWeaponSet | undefined,
	profiles: readonly RawProfileTotals[],
): DpsLines {
	const set = compared?.measured ?? dps.saved;
	const lines = dps.sets.find((s) => s.set === set) as DpsLines;
	const infinite = [lines, ...profiles].flatMap((p) => p.infinite);
	return { ...lines, infinite: [...new Set(infinite)] };
}

/**
 * Runs R-07 diffing, main-skill inspection, and PoB2's ComparePowerBuilder on `(guideXml, userXml)`,
 * returning one deterministic JSON report.
 */
export async function compareReport(
	engine: EngineHost,
	guideXmlAsGiven: string,
	userXmlAsGiven: string,
	options?: CompareReportOptions,
): Promise<CompareReport> {
	// R-30: normalize v0.25 weaponSet="1|2" onto useSecondWeaponSet before anything reads the XML.
	const normalizedGuideXml = normalizeWeaponSetFormat(guideXmlAsGiven);
	const savedUserXml = oneLineNames(normalizeWeaponSetFormat(userXmlAsGiven));
	// R-19: the selected guide sets are written into the guide XML before anything reads it.
	const savedGuideXml = oneLineNames(
		applyGuideSets(normalizedGuideXml, options?.guideSets),
	);
	const isPartialGuide = options?.guideSource === "build-file";

	let preset: PresetName | undefined;
	if (options?.preset !== undefined && options.preset !== "none") {
		if (!Object.hasOwn(PRESETS, options.preset)) {
			throw new Error(
				`Unknown preset "${String(options.preset)}" (expected "none", "pinnacle-boss", or "mapping")`,
			);
		}
		preset = options.preset;
	}

	// R-34 item 7: the spec each side compares must be a 1.0 tree; inactive 0.x specs may stay. First,
	// so that an Early Access build is named as one even when its tree is not shipped.
	assertComparedTreeVersions(savedGuideXml, savedUserXml);
	assertSupportedTreeVersions(savedGuideXml, {
		label: "Guide build",
		side: "guide",
	});
	assertSupportedTreeVersions(savedUserXml, {
		label: "User build",
		side: "user",
	});
	assertNoActiveWeaponSet3(savedGuideXml, { label: "Guide build" });
	assertNoActiveWeaponSet3(savedUserXml, { label: "User build" });

	const prepared = await prepareBuilds(
		engine,
		await atShownLevel(engine, "guide", savedGuideXml),
		await atShownLevel(engine, "user", savedUserXml),
		preset,
		isPartialGuide,
		options?.mainSkill,
	);
	const { guideXml, userXml, dpsWeaponSet, picked, noSkill } = prepared;
	const userMainAsSaved = prepared.userMain;
	const { buildId: guideId, facts: guideFacts } = prepared.guide;
	const guideHasThreeSets = hasThreeSets(guideFacts);
	let alignedGuideFacts: BuildFacts = guideFacts;
	let guideSpirit: BuildSpirit = guideFacts.spirit;

	let guideMain!: MainSkill;
	let guideGuideConfig: RawProfileTotals | undefined;
	let guideRealistic: RawProfileTotals | undefined;
	let guidePobDefault: RawProfileTotals | undefined;
	let guideRealisticConfig: RealisticConfigResult | undefined;
	let guideEhpSet!: EhpWeaponSet;
	let guideMeasuredItems = guideFacts.items;
	await withGuideMainAligned(
		engine,
		guideId,
		guideFacts,
		noSkill || prepared.noMainSkill ? "" : userMainAsSaved.gem,
		async (main, skill) => {
			guideMain = main;
			if (main.switchedFrom !== undefined) {
				// R-33e rule 1: read the aligned guide's main-skill set for the post-alignment check.
				alignedGuideFacts = await readFacts(engine, guideId);
			}
			// Realistic-config signals are read on the guide as loaded (R-17l); the evaluator follows the
			// aligned main skill when R-17l switched it (R-09f/R-09j).
			guideRealisticConfig = realisticConfigOf(
				prepared.guide,
				preset,
				main,
				skill,
			);
			if (preset && guideRealisticConfig) {
				const guideRealisticMeasured = await measureRealisticProfile(
					engine,
					guideId,
					{
						kind: "configBatch",
						reset: true,
						values: guideRealisticConfig.values,
						questNodes: true,
						customMods: [],
						flasksAndCharms: "all",
					},
					guideFacts.spirit,
					guideHasThreeSets,
				);
				guideRealistic = guideRealisticMeasured.totals;
				guideSpirit = guideRealisticMeasured.spirit;
				guideEhpSet = guideRealisticMeasured.ehpWeaponSet;
				guideMeasuredItems = guideRealisticMeasured.items;
				guideGuideConfig = await readProfileTotals(
					engine,
					guideId,
					ehpSwitch(guideEhpSet),
				);
				guidePobDefault = await measureProfile(
					engine,
					guideId,
					{
						kind: "configBatch",
						reset: true,
						values: pobDefaultConfig(preset),
						questNodes: true,
						customMods: [],
						flasksAndCharms: "all",
					},
					ehpSwitch(guideEhpSet),
				);
			} else {
				guideEhpSet = await readWeaponSetEhp(
					engine,
					guideId,
					guideHasThreeSets,
				);
				guideMeasuredItems = await withEhpSetCharms(
					engine,
					guideId,
					guideFacts.items,
					guideEhpSet,
				);
			}
		},
		userMainAsSaved.statSet,
	);

	const userId = await loadXml(engine, "user", userXml, picked?.skill);
	const userMain = await engine.call<MainSkill>("mainSkill", {
		buildId: userId,
	});
	const userFacts = await readFactsWithSpirit(engine, userId);
	// R-33e rule 1: after R-17l alignment, refuse only when exactly one main skill is computed in set 3.
	const thirdSetRefusal = thirdWeaponSetRefusal(alignedGuideFacts, userFacts, {
		allowBoth: true,
	});
	if (thirdSetRefusal !== null)
		throw new UnsupportedMainSkillWeaponSetError(thirdSetRefusal);
	const userHasThreeSets = hasThreeSets(userFacts);
	const mainSkillInSet3 =
		alignedGuideFacts.skills.mainSkillWeaponSet === 3 &&
		userFacts.skills.mainSkillWeaponSet === 3;
	let userSpirit: BuildSpirit = userFacts.spirit;
	let userEhpSet: EhpWeaponSet | undefined;
	let userMeasuredItems = userFacts.items;

	let rawProfileFields:
		| {
				rawProfiles: {
					guideConfig: { guide: RawProfileTotals; user: RawProfileTotals };
					realistic: { guide: RawProfileTotals; user: RawProfileTotals };
					pobDefault: { guide: RawProfileTotals; user: RawProfileTotals };
				};
				realisticConfig: {
					guide: RealisticConfigResult;
					user: RealisticConfigResult;
					inBoth: string[];
				};
		  }
		| undefined;
	const guideSignals = prepared.guide.signals;
	if (
		preset &&
		guideSignals &&
		guideGuideConfig &&
		guideRealistic &&
		guidePobDefault &&
		guideRealisticConfig
	) {
		const userSignals = (prepared.userSignals ??
			(await readSignals(
				engine,
				userId,
				preset,
			))) as ConfigSignalsResult["signals"];
		if (noSkill || prepared.noMainSkill)
			nameStandIn(userSignals, prepared.userMain);
		const userRealisticConfig = realisticConfigOf(
			{ buildId: userId, facts: userFacts, signals: userSignals },
			preset,
		) as RealisticConfigResult;
		const guideBuildInput = configFactsToBuildInput(guideFacts.config);
		const userRealisticMeasured = await measureRealisticProfile(
			engine,
			userId,
			{
				kind: "configBatch",
				reset: true,
				values: userRealisticConfig.values,
				questNodes: true,
				customMods: [],
				flasksAndCharms: "all",
			},
			userFacts.spirit,
			userHasThreeSets,
		);
		const userRealistic = userRealisticMeasured.totals;
		userSpirit = userRealisticMeasured.spirit;
		userEhpSet = userRealisticMeasured.ehpWeaponSet;
		userMeasuredItems = userRealisticMeasured.items;
		const userGuideConfig = await measureProfile(
			engine,
			userId,
			{
				kind: "configBatch",
				reset: true,
				values: guideBuildInput.input,
				customMods: guideFacts.config.customMods,
			},
			ehpSwitch(userEhpSet),
		);
		const userPobDefault = await measureProfile(
			engine,
			userId,
			{
				kind: "configBatch",
				reset: true,
				values: pobDefaultConfig(preset),
				questNodes: true,
				customMods: [],
				flasksAndCharms: "all",
			},
			ehpSwitch(userEhpSet),
		);
		rawProfileFields = {
			rawProfiles: {
				guideConfig: { guide: guideGuideConfig, user: userGuideConfig },
				realistic: { guide: guideRealistic, user: userRealistic },
				pobDefault: { guide: guidePobDefault, user: userPobDefault },
			},
			realisticConfig: {
				guide: guideRealisticConfig,
				user: userRealisticConfig,
				inBoth: sourcesInBoth(guideSignals, userSignals, [
					...guideRealisticConfig.rows,
					...userRealisticConfig.rows,
				]),
			},
		};
	}

	if (userEhpSet === undefined) {
		userEhpSet = await readWeaponSetEhp(engine, userId, userHasThreeSets);
		userMeasuredItems = await withEhpSetCharms(
			engine,
			userId,
			userFacts.items,
			userEhpSet,
		);
	}
	// R-17k: EHP rows and loop EHP in the user's measured set; DPS stays as saved. The guide's set
	// does not move the rows (see EhpContext), so only the user's switch needs a second context.
	const mutations = openMutations(engine, userId);
	const ehpContext = ehpContextFor(mutations, userEhpSet);

	const activeSets = {
		guide: activeWeaponSet(guideXml),
		user: activeWeaponSet(userXml),
	};
	// R-07b: a cost tie reads the guide's main skill as aligned by R-17l.
	const { mapping, byMainSkill } = chooseWeaponSetMapping(
		isPartialGuide
			? withoutUncarriedItemSkills(guideFacts, guideXml)
			: guideFacts,
		userFacts,
		{
			guideMainSet: alignedGuideFacts.skills.mainSkillWeaponSet,
			guideActiveSet: activeSets.guide,
			userActiveSet: activeSets.user,
		},
	);
	const swapSets = byMainSkill
		? mainSkillSets(alignedGuideFacts, userFacts, activeSets)
		: activeSets;
	const setNodes = weaponSetNodes(guideFacts.tree, mapping, mainSkillInSet3);
	const weaponPairs = await readWeaponPairs(
		engine,
		userId,
		guideFacts.items,
		userFacts.items,
		mapping,
		mainSkillInSet3,
		swapSets.guide,
	);
	// R-07: where each guide charm and jewel is compared. The guide build itself is never changed.
	const skippedSlots = options?.guideSkippedSlots ?? [];
	const guideCharms = withMeasuredCharms(guideFacts.items, guideMeasuredItems);
	const placement = placeGuideItems(
		// R-32e: without the guide's belt its charm limit is unknown, so its charms count.
		isPartialGuide && skippedSlots.includes("Belt")
			? {
					...guideCharms,
					charms: guideCharms.charms?.map((c) => ({ ...c, counts: true })),
				}
			: guideCharms,
		withMeasuredCharms(userFacts.items, userMeasuredItems),
	);
	const placedGuideItems = placedItems(guideFacts.items, placement);
	const rawDiffUnits = withUnitSets(
		diffFacts(guideFacts, userFacts, mapping, placement),
		setNodes,
	);
	const passiveGrants = passiveSkills(guideFacts, userFacts, rawDiffUnits);
	const diffUnits = withLockedSkills(
		mainSkillInSet3
			? withSet3Anoints(
					rawDiffUnits,
					diffAnoints(
						guideFacts.items,
						userFacts.items,
						userFacts.tree,
						mapping,
						isThreeSetComparison(guideFacts, userFacts),
						true,
					),
				)
			: rawDiffUnits,
		guideFacts.skills.groups,
		passiveGrants,
	);
	const configIfSkill = loadConfigIfSkill();
	const userTicked = rawProfileFields?.realisticConfig.user.values;
	const ticked =
		userTicked &&
		(await tickedByCharm(
			diffUnits,
			(slot) =>
				userFacts.items.slots.find((s) => s.slot === slot)?.item ?? null,
			userTicked,
			async () => {
				const signals = await readSignals(engine, userId, preset);
				return (
					realisticConfigOf(
						{ buildId: userId, facts: userFacts, signals },
						preset,
					)?.values ?? {}
				);
			},
			mutations,
		));

	const groupFlags = userFlagsFor(
		mapping,
		isThreeSetComparison(guideFacts, userFacts),
	);
	const sameSkillGroup = supportRowGroup(
		guideFacts.skills.groups,
		userFacts.skills.groups,
		groupFlags,
		userMain.group,
		guideMain.group,
		guideMain.gem !== "" && guideMain.gem === userMain.gem,
	);
	const pairedGroup = supportRowGroup(
		guideFacts.skills.groups,
		userFacts.skills.groups,
		groupFlags,
		userMain.group,
	);
	const otherSkillIn = (group: number | undefined) => {
		const guide = guideFacts.skills.groups[(group ?? 0) - 1];
		const user = userFacts.skills.groups[userMain.group - 1];
		return guide && user && otherSkillOf(guide, user, userMain.gem);
	};
	// R-17s rule 4: the gems of the rows, and of the units of the user's main group, come from another skill.
	const otherGuideSkill =
		sameSkillGroup !== undefined
			? otherSkillIn(sameSkillGroup)
			: guideMain.gem !== userMain.gem
				? guideMain.gem
				: undefined;
	const unitsGuideSkill = otherSkillIn(pairedGroup);
	const supportGroup =
		sameSkillGroup ??
		// PoB reads group 1 as the main one of a guide without skill groups (a `.build` file that names none).
		(guideFacts.skills.groups.length > 0 ? guideMain.group : undefined);
	const measuredProfiles = (side: "guide" | "user") =>
		Object.values(rawProfileFields?.rawProfiles ?? {}).map((p) => p[side]);
	const guideDpsLines =
		prepared.guideDps &&
		dpsLinesOf(
			prepared.guideDps,
			dpsWeaponSet?.guide,
			measuredProfiles("guide"),
		);
	const userDpsLines = dpsLinesOf(
		prepared.userDps,
		dpsWeaponSet?.user,
		measuredProfiles("user"),
	);
	const skippedLines = skippedDpsStats(userDpsLines, guideDpsLines);
	const usableStat = usableDpsStat(userDpsLines, skippedLines, guideDpsLines);
	const noMainSkill = prepared.noMainSkill && usableStat !== "FullDPS";
	const noDps = noSkill || noMainSkill;
	const skippedDps = noDps ? [] : skippedLines;
	const mismatch =
		guideDpsLines && fullDpsMismatch(userDpsLines, guideDpsLines);
	const runCompareAndLoop = async (guideConfig?: PresetConfig) => {
		const failedChanges: FailedChange[] = [];
		const run = changeRunner(mutations, failedChanges);
		const skillGroups = [
			guideFacts.skills.groups,
			userFacts.skills.groups,
			groupFlags,
		] as const;
		const measureRows = async (replaced: readonly string[]) => {
			const { rows: rawRows, ...compared } = await compareRows(
				engine,
				guideXml,
				guideConfig,
				ehpContext,
				setNodes.nodeSets,
				placement,
				supportGroup,
				noDps
					? { stat: "none", lineSkipped: true }
					: { stat: usableStat, lineSkipped: skippedDps.length > 0 },
				replaced,
			);
			const legalRows = flagIllegalSupportRows(
				dropDisabledOnlyGroupRows(
					markPassiveSkills(
						dropPairedWeaponRows(withRowSets(rawRows, setNodes), weaponPairs),
						passiveGrants,
					),
					...skillGroups,
					userMain.group,
				),
				...skillGroups,
				userMain.group,
			);
			const placed = await placeJewelRows({
				engine,
				userId,
				dpsStat: compared.dpsStat,
				rows: otherGuideSkill
					? withGuideSkill(legalRows, otherGuideSkill)
					: legalRows,
				guideItems: placedGuideItems,
				userItems: userFacts.items,
				run,
				ehpContext,
			});
			return { ...compared, placed };
		};
		const replacedJewels = replacedJewelKeys(placedGuideItems, userFacts.items);
		let measured = await measureRows(replacedJewels);
		// A jewel that fits nowhere keeps Compare's number, for which PoB2 has to try every socket.
		if (hasUnplacedRow(replacedJewels, measured.placed)) {
			failedChanges.length = 0;
			measured = await measureRows([]);
		}
		const { dpsStat, failedRows = [], resist, placed } = measured;
		const classifyBase = {
			units: diffUnits,
			rows: placed.rows,
			placedJewels: new Set(
				[...placed.places.keys(), ...placed.failed].map((k) =>
					Number(k.slice("jewel:".length)),
				),
			),
			weaponSetMapping: mapping,
			userFlags: groupFlags,
			guideGroups: guideFacts.skills.groups,
			userGroups: userFacts.skills.groups,
			userMainGroup: userMain.group,
			guideSlots: guideFacts.items.slots,
			userSlots: userFacts.items.slots,
			...(ticked
				? {
						tickedByCharm: withoutWorthless(
							ticked,
							placed.rows,
							guideConfig ?? {},
							dpsStat,
						),
					}
				: {}),
			guideJewels: placedGuideItems.jewels,
			userJewels: userFacts.items.jewels,
			userAllocatedNodeIds: userFacts.tree.nodes.map((n) => n.id),
			configIfSkill,
			guideActiveWeaponSet: swapSets.guide,
			userActiveWeaponSet: swapSets.user,
			...(mainSkillInSet3 ? { mainSkillInSet3: true } : {}),
			nodeSets: setNodes.nodeSets,
			guideNodeSets: setNodes.guideSets,
			...(weaponPairs ? { weaponPairs } : {}),
			failedRows: new Set(failedRows.map((f) => f.key)),
		};
		const loop = async (requests: LoopRequest[]): Promise<LoopResult[]> => {
			// R-11l: the resistances are read with the EHP.
			const pass = (stat: string, resist: boolean) =>
				run(requests, (units, baseline) =>
					engine.call<{ units: LoopResult[] }>("loopMeasure", {
						buildId: userId,
						xml: guideXml,
						stat,
						units,
						...(resist ? { resist } : {}),
						...(guideConfig ? { guideConfig } : {}),
						...(baseline ? { baseline } : {}),
					}),
				);
			// R-17t: the bridge's JSON has no infinity; it arrives as null.
			const saved = (await pass(dpsStat, !ehpContext)).map((u) => ({
				...u,
				dpsPct: u.dpsPct ?? Number.NaN,
			}));
			const ehp = ehpContext && (await ehpContext(() => pass("none", true)));
			const measured = withoutFailed(saved, failedChanges);
			return ehp ? withEhpOf(measured, ehp) : measured;
		};
		const { loopRequests, unitRequests: asked } = classifyUnits(classifyBase);
		// A weapon measured with its pair does not need the row of one hand, so that failure is nobody's.
		for (const { key, error } of failedRows)
			if (asked.includes(key))
				failedChanges.push({ id: key, error: engineMessage(error) });
		const loopResults =
			loopRequests.length > 0
				? await loop(
						options?.loopOrder === "reversed"
							? [...loopRequests].reverse()
							: loopRequests,
					)
				: [];
		// R-08-recover: a change the engine fails on while its requirements are read has no number either, so the
		// units are classified again without it.
		for (;;) {
			const known = failedChanges.length;
			const failedLoops = new Set(failedChanges.map((f) => f.id));
			const { units, unmappedRows, unitRequests, failedGroupRows } =
				classifyUnits({
					...classifyBase,
					loopResults: withoutFailed(loopResults, failedChanges),
					failedLoops,
				});
			const marked = await markUsable({
				engine,
				userId,
				guideXml,
				rows: withoutReplacedRows(withOneNumber(placed.rows, units), units, [
					...failedLoops,
					...failedGroupRows,
				]),
				units: withPlaces(
					unitsGuideSkill
						? unitsWithGuideSkill(
								units,
								userFacts.skills.groups,
								userMain.group,
								unitsGuideSkill,
							)
						: units,
					placed.rows,
				),
				unitRequests,
				loopRequests,
				guideItems: placedGuideItems,
				jewels: placed.places,
				groupPartners: groupPartners(...skillGroups),
				run,
				loop,
				groups: (levels) =>
					groupsAtLevels(
						engine,
						guideXml,
						dpsStat,
						placed.rows,
						levels,
						guideConfig,
						ehpContext,
						placement,
					),
			});
			if (failedChanges.length === known)
				return {
					dpsStat,
					...marked,
					unmappedRows,
					failedChanges: countCharmsOnce(failedChanges, units),
					// Of the tries of a charm, only the one its number comes from.
					loopRequests: loopRequests.filter(
						(r) => !isCharmTry(r) || unitRequests.includes(r.id),
					),
					loopResults: withoutFailed(loopResults, failedChanges).filter(
						(r) => !isCharmTry(r) || unitRequests.includes(r.id),
					),
					places: placed.places,
					resist,
				};
		}
	};

	let measured: Awaited<ReturnType<typeof runCompareAndLoop>>;
	let reviews: Reviews;
	if (rawProfileFields) {
		const guideValues = rawProfileFields.realisticConfig.guide.values;
		[measured, reviews] = await mutations.during(
			{
				kind: "configBatch",
				reset: true,
				values: rawProfileFields.realisticConfig.user.values,
				questNodes: true,
				customMods: [],
				flasksAndCharms: "all",
			},
			async () => {
				const m = await runCompareAndLoop(guideValues);
				return [
					m,
					await measureReviews(engine, userId, guideMain, userMain, m.dpsStat),
				];
			},
		);
	} else {
		measured = await runCompareAndLoop();
		reviews = await measureReviews(
			engine,
			userId,
			guideMain,
			userMain,
			measured.dpsStat,
		);
	}
	const { dpsStat, unmappedRows, failedChanges } = measured;
	const profileFields = rawProfileFields
		? {
				profiles: isPartialGuide
					? ({
							guideConfig: {
								user: finalizeProfileTotals(
									rawProfileFields.rawProfiles.guideConfig.user,
									dpsStat,
								),
							},
							realistic: {
								user: finalizeProfileTotals(
									rawProfileFields.rawProfiles.realistic.user,
									dpsStat,
								),
							},
							pobDefault: {
								user: finalizeProfileTotals(
									rawProfileFields.rawProfiles.pobDefault.user,
									dpsStat,
								),
							},
						} as unknown as CompareProfiles)
					: {
							guideConfig: {
								guide: finalizeProfileTotals(
									rawProfileFields.rawProfiles.guideConfig.guide,
									dpsStat,
								),
								user: finalizeProfileTotals(
									rawProfileFields.rawProfiles.guideConfig.user,
									dpsStat,
								),
							},
							realistic: {
								guide: finalizeProfileTotals(
									rawProfileFields.rawProfiles.realistic.guide,
									dpsStat,
								),
								user: finalizeProfileTotals(
									rawProfileFields.rawProfiles.realistic.user,
									dpsStat,
								),
							},
							pobDefault: {
								guide: finalizeProfileTotals(
									rawProfileFields.rawProfiles.pobDefault.guide,
									dpsStat,
								),
								user: finalizeProfileTotals(
									rawProfileFields.rawProfiles.pobDefault.user,
									dpsStat,
								),
							},
						},
				realisticConfig: rawProfileFields.realisticConfig,
			}
		: undefined;
	const baseUnits = markEhpNotMeasured(
		measured.units,
		mapping,
		userEhpSet?.measured,
	);
	const nodeLabel = makeNodeLabeler(
		guideFacts.tree.nodes,
		userFacts.tree.nodes,
	);
	const baseRows = markRowsEhpNotMeasured(
		nameGuidePlaces(measured.rows, diffUnits).map((r) =>
			nameNodeRow(r, nodeLabel, mapping),
		),
		mapping,
		userEhpSet?.measured,
	);
	const partial = isPartialGuide
		? applyPartialGuide({
				units: baseUnits,
				rows: baseRows,
				guideXml,
				guideFacts: { ...guideFacts, items: placedGuideItems },
				userFacts,
				weaponSetMapping: mapping,
				skippedSlots: placedSkippedSlots(skippedSlots, placedGuideItems),
				skippedSupports: options?.guideSkippedSupports ?? [],
				dpsStat,
			})
		: undefined;
	const units = partial ? partial.units : baseUnits;
	const rows = partial ? partial.rows : baseRows;

	const dpsComparable =
		!noDps && guideMain.gem !== "" && guideMain.gem === userMain.gem;
	const config = buildConfigBasis(guideFacts.config, userFacts.config, rows);
	const { level: userLevel } = parseBuild(userXml);
	const { level: savedLevel } = parseBuild(savedUserXml);
	const tree = {
		guide: {
			level: parseBuild(guideXml).level,
			...countTreePoints(guideFacts.tree),
		},
		user: {
			level: userLevel,
			...(savedLevel !== userLevel ? { savedLevel } : {}),
			...countTreePoints(userFacts.tree),
		},
		nodeNames: collectTreeNodeNames(
			units,
			guideFacts.tree.nodes,
			userFacts.tree.nodes,
			nodeLabel,
		),
		nodeSets: collectTreeNodeSets(units, {
			guide: guideFacts.tree.nodes,
			user: userFacts.tree.nodes,
		}),
	};

	const groupRowPairs = pairedGroupRows(
		rows,
		unmappedRows,
		guideFacts.skills.groups,
		userFacts.skills.groups,
		groupFlags,
	);
	const guideDealsNo = alignedGuideFacts.skills.mainSkillDealsNo;
	const userDealsNo = userFacts.skills.mainSkillDealsNo;
	const guideMainWithDealsNo: MainSkill = guideDealsNo?.length
		? { ...guideMain, dealsNo: guideDealsNo }
		: guideMain;
	const userMainWithDealsNo: MainSkill =
		!noDps && userDealsNo?.length
			? { ...userMain, dealsNo: userDealsNo }
			: userMain;
	const mainSkills = {
		guide: isPartialGuide
			? stripGuideMainSkillTotals(guideMainWithDealsNo)
			: {
					...guideMainWithDealsNo,
					...(guideShowsNoDps(dpsStat, guideDpsLines)
						? { dpsNotMeasured: true as const }
						: {}),
				},
		user: userMainWithDealsNo,
	};

	const report: CompareReport = {
		basis: {
			config: "each build's own active set",
			preset: preset ?? "none",
			configSetId: {
				guide: guideFacts.config.configSetId,
				user: userFacts.config.configSetId,
			},
			...(preset ? { rowsConfig: "realistic" as const } : {}),
			ehpWeaponSet: dpsWeaponSet
				? {
						guide: { ...guideEhpSet, saved: dpsWeaponSet.guide.saved },
						user: { ...userEhpSet, saved: dpsWeaponSet.user.saved },
					}
				: { guide: guideEhpSet, user: userEhpSet },
			...(dpsWeaponSet ? { dpsWeaponSet } : {}),
			...guideSetsBasis(guideXml, options?.guideSets),
			...(isPartialGuide ? { guideSource: "build-file" as const } : {}),
			...(mainSkillInSet3 ? { mainSkillWeaponSet: 3 as const } : {}),
		},
		dpsStat,
		...(skippedDps.length > 0 ? { skippedDpsStats: skippedDps } : {}),
		...dpsAilmentsField(dpsStat, userDpsLines, guideDpsLines),
		...(dpsStat === "FullDPS" && mismatch === "guide-has-none"
			? { guideHasNoFullDps: true as const }
			: {}),
		...(dpsStat === "FullDPS" && mismatch === "other-skills"
			? { fullDpsSkillsDiffer: true as const }
			: {}),
		weaponSetMapping: mapping,
		mainSkill: noDps ? withoutStandIn(mainSkills) : mainSkills,
		...(noSkill ? { playerHasNoSkill: true as const } : {}),
		...(noSkill && otherSetHasSkills(savedUserXml)
			? { playerHasOtherSkillSet: true as const }
			: {}),
		...(noMainSkill ? { playerHasNoMainSkill: true as const } : {}),
		...mainSkillFields(prepared, userMain, dpsStat),
		dpsComparable,
		config,
		units: noDps ? withoutMainSkillChange(units) : units,
		rows: noDps ? withoutMainSkillChange(rows) : rows,
		unmappedRows,
		...(Object.keys(groupRowPairs).length > 0 ? { groupRowPairs } : {}),
		...unrankedField(rows, mapping, mainSkillInSet3),
		spirit: isPartialGuide
			? ({ user: userSpirit } as unknown as CompareSpirit)
			: { guide: guideSpirit, user: userSpirit },
		tree,
		...(profileFields ?? {}),
		...unrecognisedField(guideXml, guideFacts, userXml, userFacts),
		...unallocatedPassivesField(guideFacts, userFacts),
		...(preset
			? {}
			: lostQuestRewardsField(
					// Other sets than the saved ones: the saved Spirit is not theirs.
					savedGuideXml === normalizedGuideXml ? savedGuideXml : undefined,
					savedUserXml,
					prepared.questLoad,
				)),
		...(failedChanges.length > 0 ? { failedChanges } : {}),
		...reviews,
		...(partial ? { partialGuide: partial.partialGuide } : {}),
	};
	const cardContext: CardContext = {
		userId,
		guideXml,
		ehpContext,
		nodeSets: setNodes.nodeSets,
		place: placement,
		supportGroup,
		rows: measured.rows,
		loopRequests: measured.loopRequests,
		loopResults: measured.loopResults,
		mutations,
		places: measured.places,
		guideItems: placedGuideItems,
		userItems: userFacts.items,
		resist: measured.resist,
	};
	const cardChecks = await checkCards(
		engine,
		report,
		cardContext,
		preset && rawProfileFields
			? { preset, realisticConfig: rawProfileFields.realisticConfig }
			: undefined,
	);
	return cardChecks.length > 0 ? { ...report, cardChecks } : report;
}
