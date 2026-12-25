/** R-17 slice 1: every ComparePowerBuilder row for the DPS stat and TotalEHP, zero rows kept. */
import type { PresetConfig } from "../config/presets.ts";
import type { GuidePlacement } from "../diff/placement.ts";
import { indexGroups, pairGroups, type UserFlags } from "../diff/skills.ts";
import type { SkillGroupFact } from "../diff/skills-types.ts";
import {
	guideSlotFor,
	WEAPON_SWAP,
	type WeaponSetMapping,
} from "../diff/weaponsets.ts";
import type { EngineHost } from "../engine/host.ts";
import {
	mainSkillChange,
	mainSkillChangeFlag,
	offHandLeavesFlag,
} from "./main-skill-change.ts";
import type {
	BuilderRow,
	Candidate,
	ClassifiedUnit,
	CompareRows,
	DpsStat,
	FailedRow,
	GroupPairRef,
	KeyedRow,
	Row,
	UnrankedRow,
} from "./types.ts";
import type { WeaponSetNodes } from "./weapon-set-nodes.ts";

export type * from "./types.ts";

const EHP_STAT = "TotalEHP";

/** R-17t: what a unit or row whose change makes the DPS infinite says about its DPS. */
export const INFINITE_DPS =
	"Path of Building's DPS is infinite with this change, so it is not measured";

/**
 * True when the mapping does not send user set 1 to guide set 1 (`swapped`, `swap-1-3`,
 * `cycle-231`, `cycle-312`): Compare pairs Weapon N with Weapon N, so its plain weapon slots
 * hold the wrong user set (R-33b rules 2 and 3).
 */
export function movesWeaponSet1(mapping: WeaponSetMapping): boolean {
	return guideSlotFor("Weapon 1", mapping) !== "Weapon 1";
}

/** A weapon slot of an inactive set: " Swap" (set 2) or " Set 3" (R-33b rule 2). */
export function isOtherSetSlot(slot: string): boolean {
	return slot.endsWith(" Swap") || slot.endsWith(" Set 3");
}

/**
 * Compare has no swap slots and pairs Weapon 1 with Weapon 1, so its `... Swap` and `... Set 3`
 * rows, and its `slot:Weapon*` rows under a mapping that moves user set 1, are misattributed
 * (R-17, R-33b rule 2).
 */
export function isSwapSlotRowKey(
	key: string,
	mapping: WeaponSetMapping,
	mainSkillInSet3 = false,
): boolean {
	if (!key.startsWith("slot:")) return false;
	const slot = key.slice("slot:".length);
	if (isOtherSetSlot(slot)) return true;
	if (mainSkillInSet3 && slot in WEAPON_SWAP) return true;
	return movesWeaponSet1(mapping) && slot in WEAPON_SWAP;
}

/**
 * R-12 / R-17k: nonzero swap-slot rows are not ranked but never dropped; JSON, the MCP summary
 * and the Markdown list them with reason `swap-slot` (report order).
 */
export function unrankedSwapSlotRows(
	rows: readonly Pick<Row, "key" | "zero" | "partialGuideExcluded">[],
	mapping: WeaponSetMapping,
	mainSkillInSet3 = false,
): UnrankedRow[] {
	return rows
		.filter(
			(r) =>
				!r.zero &&
				!r.partialGuideExcluded &&
				isSwapSlotRowKey(r.key, mapping, mainSkillInSet3),
		)
		.map((r) => ({ key: r.key, reason: "swap-slot" as const }));
}

/** R-17n: gate inputs for selecting `AverageDamage` when PoB's sidebar shows no DPS line. */
export type AverageDamageGate = {
	showAverage: boolean;
	disabled: boolean;
	averageDamage: number;
};

/**
 * Sidebar DPS key: FullDPS if shown, else CombinedDPS, else TotalDPS; when none of them is shown
 * and the user's main skill is in average mode (`skillFlags.showAverage`), not disabled
 * (`!skillFlags.disable`), and has positive `AverageDamage` (GetFromOutput, player + minion),
 * AverageDamage (R-17n); else none.
 */
export function pickDpsStat(
	shown: readonly string[],
	average: boolean | AverageDamageGate = false,
): DpsStat {
	for (const k of ["FullDPS", "CombinedDPS", "TotalDPS"] as const)
		if (shown.includes(k)) return k;
	if (typeof average === "boolean") return average ? "AverageDamage" : "none";
	return average.showAverage &&
		!average.disabled &&
		Number.isFinite(average.averageDamage) &&
		average.averageDamage > 0
		? "AverageDamage"
		: "none";
}

function directKey(r: BuilderRow): string | undefined {
	if (r.category === "Tree" && r.nodeId !== undefined)
		return `node:${r.nodeId}`;
	if (r.category === "Item" && r.slotName !== undefined)
		return `slot:${r.slotName}`;
	return undefined;
}

const nameKey = (category: string, name: string | undefined) =>
	`${category}\u0000${name ?? ""}`;

function keyed(r: BuilderRow, key: string, ambiguousKeys?: string[]) {
	const out: KeyedRow = {
		key,
		category: r.category,
		name: r.name,
		impact: r.impact,
		impactPercent: r.impactPercent,
	};
	if (r.perPoint !== undefined) out.perPoint = r.perPoint;
	if (r.mainSkillChange) out.mainSkillChange = r.mainSkillChange;
	if (r.offHandNeeds) out.offHandNeeds = r.offHandNeeds;
	if (r.resist) out.resist = r.resist;
	// The bridge's JSON has no infinity: it arrives as null.
	if (!Number.isFinite(r.impact))
		Object.assign(out, { impact: 0, impactPercent: 0, infinite: true });
	if (ambiguousKeys) out.ambiguousKeys = ambiguousKeys;
	return out;
}

/**
 * Gives each builder row its candidate key. Tree rows go by node id and base-slot items by slot.
 * The rest (jewels, groups, supports, config) carry only the builder's row name, so they go to the
 * evaluated candidates of the same category and name: with as many rows as candidates, in order
 * (the builder emits them in candidate order); with fewer rows (some dropped as zero), the rows
 * cannot be told apart, so each becomes an ambiguous row (synthetic key, `ambiguousKeys`) and none
 * of the candidates gets its impact. A row with no candidate of its name throws `unknown row key`.
 */
export function keyRows(
	results: readonly BuilderRow[],
	candidates: readonly Candidate[],
	stat = "stat",
): KeyedRow[] {
	const pools = new Map<string, Candidate[]>();
	for (const c of candidates) {
		if (!c.evaluated) continue;
		const k = nameKey(c.category, c.name);
		pools.set(k, [...(pools.get(k) ?? []), c]);
	}
	const rowCount = new Map<string, number>();
	for (const r of results) {
		if (directKey(r) !== undefined) continue;
		const k = nameKey(r.category, r.name);
		rowCount.set(k, (rowCount.get(k) ?? 0) + 1);
	}
	const seen = new Map<string, number>();
	return results.map((r) => {
		const direct = directKey(r);
		if (direct !== undefined) return keyed(r, direct);
		const k = nameKey(r.category, r.name);
		const pool = pools.get(k) ?? [];
		const i = seen.get(k) ?? 0;
		seen.set(k, i + 1);
		const n = rowCount.get(k) ?? 0;
		if (pool.length === 0)
			throw new Error(`unknown row key: ${r.category} "${r.name}"`);
		if (n > pool.length)
			throw new Error(
				`${n} builder rows for ${pool.length} candidates: ${r.category} "${r.name}"`,
			);
		const c = pool[i];
		if (n === pool.length && c) return keyed(r, c.key);
		return keyed(
			r,
			`ambiguous:${stat}:${r.category}:${r.name}#${i + 1}`,
			pool.map((p) => p.key),
		);
	});
}

type StatRows = { rows: Map<string, KeyedRow>; ambiguous: KeyedRow[] };

function byKey(
	rows: readonly KeyedRow[],
	known: ReadonlySet<string>,
): StatRows {
	const out: StatRows = { rows: new Map(), ambiguous: [] };
	for (const r of rows) {
		for (const key of r.ambiguousKeys ?? [r.key])
			if (!known.has(key)) throw new Error(`unknown row key ${key}`);
		if (r.ambiguousKeys) out.ambiguous.push(r);
		else if (!out.rows.has(r.key)) out.rows.set(r.key, r);
	}
	return out;
}

const ambiguousSet = (s: StatRows) =>
	new Set(s.ambiguous.flatMap((r) => r.ambiguousKeys ?? []));

/**
 * Pure: merges the keyed rows of both stats into one row per candidate, in candidate order, then
 * one row per ambiguous builder row. Every evaluated candidate gets a row (0 where the builder
 * dropped it as zero); a row whose key is not a candidate throws `unknown row key`.
 */
export function mergeRows(
	dpsStat: DpsStat,
	candidates: readonly Candidate[],
	byStat: { dps: readonly KeyedRow[]; ehp: readonly KeyedRow[] },
): Row[] {
	const known = new Set(candidates.map((c) => c.key));
	const dps = byKey(dpsStat === "none" ? [] : byStat.dps, known);
	const ehp = byKey(byStat.ehp, known);
	const unsure = new Set([...ambiguousSet(dps), ...ambiguousSet(ehp)]);
	const rows: Row[] = [];
	const done = new Set<string>();
	for (const c of candidates) {
		if (done.has(c.key)) continue;
		done.add(c.key);
		const d = dps.rows.get(c.key);
		const e = ehp.rows.get(c.key);
		if (c.evaluated || d || e) rows.push(row(c, d, e, unsure.has(c.key)));
	}
	for (const d of dps.ambiguous) rows.push(ambiguousRow(d, "dps"));
	for (const e of ehp.ambiguous) rows.push(ambiguousRow(e, "ehp"));
	return rows;
}

function row(c: Candidate, d?: KeyedRow, e?: KeyedRow, unsure = false): Row {
	const out: Row = {
		key: c.key,
		category: d?.category ?? e?.category ?? c.category,
		name: d?.name ?? e?.name ?? c.name ?? c.key,
		dps: d?.impact ?? 0,
		dpsPercent: d?.impactPercent ?? 0,
		ehp: e?.impact ?? 0,
		ehpPercent: e?.impactPercent ?? 0,
		perPoint: d?.perPoint ?? null,
		ehpPerPoint: e?.perPoint ?? null,
		zero: !d && !e && !unsure,
	};
	if (unsure) out.ambiguous = true;
	// A jewel's best socket for EHP may not be the one for DPS: either may cost the off-hand.
	const flags = [
		...(d?.infinite ? [INFINITE_DPS] : []),
		...swapFlags(d ?? e, d?.offHandNeeds ?? e?.offHandNeeds),
	];
	if (flags.length > 0) out.flags = flags;
	return out;
}

/** What else an item swap does: a new main skill (R-08-granted), an off-hand that leaves (R-08-weapon-pair). */
export function swapFlags(
	r: Pick<KeyedRow, "mainSkillChange" | "offHandNeeds"> | undefined,
	offHandNeeds = r?.offHandNeeds,
): string[] {
	const swap = r?.mainSkillChange;
	const change = swap && mainSkillChange(swap.before, swap.after);
	return [
		...(change ? [mainSkillChangeFlag(change)] : []),
		...(offHandNeeds ? [offHandLeavesFlag(offHandNeeds)] : []),
	];
}

function ambiguousRow(r: KeyedRow, stat: "dps" | "ehp"): Row {
	const isDps = stat === "dps";
	const flags = [
		...(isDps && r.infinite ? [INFINITE_DPS] : []),
		...swapFlags(r),
	];
	return {
		key: r.key,
		category: r.category,
		name: r.name,
		dps: isDps ? r.impact : 0,
		dpsPercent: isDps ? r.impactPercent : 0,
		ehp: isDps ? 0 : r.impact,
		ehpPercent: isDps ? 0 : r.impactPercent,
		perPoint: isDps ? (r.perPoint ?? null) : null,
		ehpPerPoint: isDps ? null : (r.perPoint ?? null),
		zero: false,
		ambiguousKeys: r.ambiguousKeys ?? [],
		...(flags.length > 0 ? { flags } : {}),
	};
}

/** R-08-usable item 5: a guide group (1-based) with its main gem at a level the player can use. */
export type GroupLevel = {
	guideGroup: number;
	level: number;
	corruptLevel: number;
};

type CandidatesResult = {
	candidates: Candidate[];
	sidebar: string[];
	averageMode?: boolean;
	averageGate?: AverageDamageGate;
};

const asArray = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

type BuilderRows = {
	rows: KeyedRow[];
	failed: FailedRow[];
	/** The EHP rows from the same calculations, when they were asked for. */
	also?: BuilderRows;
};

async function builderRows(
	engine: EngineHost,
	stat: string,
	label: "dps" | "ehp",
	candidates: readonly Candidate[],
	params: Record<string, unknown>,
): Promise<BuilderRows> {
	const r = await engine.call<{
		results: unknown;
		alsoResults?: unknown;
		failed?: FailedRow[];
	}>("comparePower", { ...params, stat });
	const failed = r?.failed ?? [];
	// An empty Lua table may arrive as {} (no nonzero rows for this stat).
	const keyed = (rows: unknown, of: "dps" | "ehp"): BuilderRows => ({
		rows: keyRows(asArray<BuilderRow>(rows), candidates, of),
		failed,
	});
	return {
		...keyed(r?.results, label),
		...(r?.alsoResults ? { also: keyed(r.alsoResults, "ehp") } : {}),
	};
}

/**
 * R-17k: wraps the EHP builder call when the user's more defensive weapon set is not its saved
 * one (switches the loaded user build to it and restores it). Candidates and DPS rows stay as
 * saved. The guide's own set does not move the rows (F1 probe 2026-12-08: same EHP rows with the
 * guide in either set), so the guide XML is passed as saved.
 */
export type EhpContext = <T>(fn: () => Promise<T>) => Promise<T>;

/**
 * `lineSkipped`: the stat stands in for a line that cannot be used (R-17t). Otherwise it needs a DPS line, or a poison,
 * bleed or ignite one, in the sidebar under the config the rows are measured with; without one there is no DPS (R-17x).
 */
export type UsableDps = { stat: DpsStat; lineSkipped: boolean };

/**
 * Runs PoB2's ComparePowerBuilder with the loaded build as the user (primary) and `guideXml` as
 * the compared build, for the user's sidebar DPS stat and TotalEHP. The loaded build is restored.
 * `nodeSets`: how to measure the guide's weapon-set passives (R-17q); `false` ones get no row (R-33f).
 * `place` (R-07): where each guide charm and jewel is compared. `useDps`: the stat both builds can use (R-17t, R-17x).
 * `placed`: the keys of the jewels whose number is replaced (R-08-jewel-place): their rows here only tell whether they
 * do anything.
 */
export async function compareRows(
	engine: EngineHost,
	guideXml: string,
	guideConfig?: PresetConfig,
	ehpContext?: EhpContext,
	nodeSets?: WeaponSetNodes["nodeSets"],
	place?: GuidePlacement,
	supportGroup?: number,
	useDps?: UsableDps,
	placed: readonly string[] = [],
): Promise<CompareRows> {
	const c = await engine.call<CandidatesResult>("compareCandidates", {
		xml: guideXml,
		...(supportGroup !== undefined ? { supportGroup } : {}),
		...(guideConfig !== undefined ? { guideConfig } : {}),
		...(place !== undefined ? { place } : {}),
	});
	const candidates = asArray<Candidate>(c?.candidates).filter(
		(x) =>
			!x.key.startsWith("node:") ||
			nodeSets?.[x.key.slice("node:".length)] !== false,
	);
	const shown = asArray<string>(c?.sidebar);
	const dpsStat =
		useDps && (useDps.lineSkipped || shown.some((k) => k !== EHP_STAT))
			? useDps.stat
			: pickDpsStat(shown, c?.averageGate ?? c?.averageMode === true);
	const read = (
		stat: string,
		label: "dps" | "ehp",
		more: { also?: string; shown?: string[] } = {},
	) =>
		builderRows(engine, stat, label, candidates, {
			xml: guideXml,
			...(guideConfig !== undefined ? { guideConfig } : {}),
			...(nodeSets !== undefined ? { nodeSets } : {}),
			...(place !== undefined ? { place } : {}),
			...(supportGroup !== undefined ? { supportGroup } : {}),
			...(placed.length > 0 ? { placed } : {}),
			...more,
		});
	const dps: BuilderRows =
		dpsStat === "none"
			? { rows: [], failed: [] }
			: await read(dpsStat, "dps", ehpContext ? {} : { also: EHP_STAT });
	const ehpRows = () =>
		read(EHP_STAT, "ehp", { shown: dps.rows.map((r) => r.key) });
	const ehp =
		dps.also ?? (ehpContext ? await ehpContext(ehpRows) : await ehpRows());
	const failed = new Map(
		[...dps.failed, ...ehp.failed].map((f) => [f.key, f] as const),
	);
	const rows = mergeRows(dpsStat, candidates, { dps: dps.rows, ehp: ehp.rows });
	return {
		dpsStat,
		rows: rows.filter((r) => !failed.has(r.key)),
		resist: new Map(
			ehp.rows.flatMap((r) => (r.resist ? [[r.key, r.resist] as const] : [])),
		),
		...(failed.size > 0 ? { failedRows: [...failed.values()] } : {}),
	};
}

/**
 * R-08-usable item 5: some `group:` rows measured again as `compareRows` measures them, each with its main gem at
 * another level. Returns the two changes by row key; none for a row that cannot be told from another of its name.
 */
export async function groupsAtLevels(
	engine: EngineHost,
	guideXml: string,
	dpsStat: DpsStat,
	rows: readonly Row[],
	levels: readonly GroupLevel[],
	guideConfig?: PresetConfig,
	ehpContext?: EhpContext,
	place?: GuidePlacement,
): Promise<Map<string, { dpsPct: number; ehpPct: number }>> {
	const keys = new Set(levels.map((l) => `group:${l.guideGroup}`));
	const candidates = rows
		.filter((r) => keys.has(r.key))
		.map(({ key, category, name }) => ({
			key,
			category,
			name,
			evaluated: true,
		}));
	const read = (stat: string, label: "dps" | "ehp", also?: string) =>
		builderRows(engine, stat, label, candidates, {
			xml: guideXml,
			groupLevels: levels,
			only: [...keys],
			...(guideConfig !== undefined ? { guideConfig } : {}),
			...(place !== undefined ? { place } : {}),
			...(also !== undefined ? { also } : {}),
		});
	const dps: BuilderRows =
		dpsStat === "none"
			? { rows: [], failed: [] }
			: await read(dpsStat, "dps", ehpContext ? undefined : EHP_STAT);
	const ehpRows = () => read(EHP_STAT, "ehp");
	const ehp =
		dps.also ?? (ehpContext ? await ehpContext(ehpRows) : await ehpRows());
	return new Map(
		mergeRows(dpsStat, candidates, { dps: dps.rows, ehp: ehp.rows })
			.filter((r) => keys.has(r.key) && !r.ambiguous)
			.map((r) => [
				r.key,
				{
					dpsPct: r.flags?.includes(INFINITE_DPS) ? Number.NaN : r.dpsPercent,
					ehpPct: r.ehpPercent,
				},
			]),
	);
}

// assumed: PoB2 pin 601768b does not expose per-gem support-socket count (Jeweller's Orb sockets);
// Modules/CalcSetup.lua:2766-2786 itself hardcodes `socketedSupportGems > 5`, counting gems with a
// `supportEffect`, which only enabled gems get (:2380-2395).
export const MAX_SUPPORT_SOCKETS = 5;

/** The group has no free support socket; a disabled support does not take one (R-08-toggle). */
export const isGroupAtSupportLimit = (group: SkillGroupFact): boolean =>
	group.gems.filter((g) => g.support && g.enabled).length >=
	MAX_SUPPORT_SOCKETS;

const enabledGems = (group: SkillGroupFact): string =>
	JSON.stringify(
		group.gems
			.filter((g) => g.enabled)
			.map((g) => g.skillId ?? g.name)
			.sort(),
	);

/**
 * R-08-toggle: drops the `group:` rows PoB makes only because of a disabled gem. PoB compares groups by gem
 * names, disabled ones included, so a pair that is the same in everything that counts (on or off, weapon sets,
 * enabled gems) still gets a row: the whole guide group added a second time, which can read +100 % FullDPS.
 */
export function dropDisabledOnlyGroupRows(
	rows: readonly Row[],
	guideGroups: SkillGroupFact[],
	userGroups: SkillGroupFact[],
	userFlags: UserFlags,
	userMainGroup?: number,
): Row[] {
	const indexedUser = indexGroups(userGroups);
	const { guideForUser } = pairGroups(
		indexGroups(guideGroups),
		indexedUser,
		userFlags,
	);
	const dropped = new Set<string>();
	for (const user of indexedUser) {
		const { group } = user;
		const guide = guideForUser.get(user.index);
		if (!guide) continue;
		const sameState =
			// PoB computes the main group whether it is on or off.
			(guide.group.enabled === group.enabled ||
				user.index + 1 === userMainGroup) &&
			JSON.stringify(userFlags.guide(guide)) ===
				JSON.stringify(userFlags.user(user));
		const hasDisabled = [...guide.group.gems, ...group.gems].some(
			(g) => !g.enabled,
		);
		if (
			sameState &&
			hasDisabled &&
			enabledGems(guide.group) === enabledGems(group)
		)
			dropped.add(`group:${guide.index + 1}`);
	}
	return rows.filter((r) => !dropped.has(r.key));
}

/** R-11-card: the user group paired with the guide group of each nonzero, unclaimed `group:` row. */
export function pairedGroupRows(
	rows: readonly Row[],
	unmappedRows: readonly string[],
	guideGroups: SkillGroupFact[],
	userGroups: SkillGroupFact[],
	userFlags: UserFlags,
): Record<string, GroupPairRef> {
	const indexedUser = indexGroups(userGroups);
	const { guideForUser } = pairGroups(
		indexGroups(guideGroups),
		indexedUser,
		userFlags,
	);
	const out: Record<string, GroupPairRef> = {};
	for (const u of indexedUser) {
		const guide = guideForUser.get(u.index);
		if (!guide) continue;
		const key = `group:${guide.index + 1}`;
		if (!unmappedRows.includes(key)) continue;
		if (rows.some((r) => r.key === key && !r.zero))
			out[key] = { groupKey: u.key, groupOccurrence: u.occurrence };
	}
	return out;
}

/**
 * R-17s: the guide group whose supports the `support:` rows try: the headline's own (`guideMainGroup`) when it holds
 * the user's main skill (`sameMainSkill`, or the two groups start with the same gem), else the one paired with the
 * user's main group.
 */
export function supportRowGroup(
	guideGroups: SkillGroupFact[],
	userGroups: SkillGroupFact[],
	userFlags: UserFlags,
	userMainGroup: number,
	guideMainGroup?: number,
	sameMainSkill = false,
): number | undefined {
	const guideIndexed = indexGroups(guideGroups);
	const userIndexed = indexGroups(userGroups);
	const headline = guideIndexed[(guideMainGroup ?? 0) - 1];
	const main = userIndexed[userMainGroup - 1];
	if (
		headline &&
		main &&
		(sameMainSkill || headline.key === main.key) &&
		headline.granted === main.granted
	)
		return guideMainGroup;
	const { guideForUser } = pairGroups(guideIndexed, userIndexed, userFlags);
	const guide = guideForUser.get(userMainGroup - 1);
	return guide ? guide.index + 1 : undefined;
}

const activeNames = (group: SkillGroupFact, on = false): string[] =>
	group.gems.filter((g) => !g.support && (g.enabled || !on)).map((g) => g.name);

/**
 * R-17s rule 4: what the guide uses the supports of `guide` on, when that group does not hold `mainSkill`, the user's
 * main one: a meta gem's group pairs by the meta gem, whatever skill is socketed beside it. The gems of `guide` that
 * `user` lacks, else all of them. Undefined when it holds the skill.
 */
export function otherSkillOf(
	guide: SkillGroupFact,
	user: SkillGroupFact,
	mainSkill: string,
): string | undefined {
	const theirs = activeNames(guide);
	const listed = guide.skillNames ?? [];
	if (listed.includes(mainSkill) || theirs.includes(mainSkill))
		return undefined;
	const yours = activeNames(user);
	// PoB lists no skills for a group it does not calculate: without the user's gem to look for, it cannot be told.
	if (listed.length === 0 && !yours.includes(mainSkill)) return undefined;
	const on = activeNames(guide, true);
	const names = on.length > 0 ? on : theirs;
	const only = names.filter((n) => !yours.includes(n));
	return (
		[...new Set(only.length > 0 ? only : names)].join(" and ") || undefined
	);
}

export const guideSkillFlag = (guideSkill: string): string =>
	`the guide uses it on ${guideSkill}`;

/** R-17s rule 4: marks the measured units, swaps too, that put a support of the group paired with the user's main one on it. */
export function unitsWithGuideSkill(
	units: readonly ClassifiedUnit[],
	userGroups: SkillGroupFact[],
	userMainGroup: number,
	guideSkill: string,
): ClassifiedUnit[] {
	const main = indexGroups(userGroups)[userMainGroup - 1];
	if (!main) return [...units];
	const inMain = (u: ClassifiedUnit) =>
		u.kind === "support" &&
		u.measuredBy !== "none" &&
		u.groupKey === main.key &&
		u.groupOccurrence === main.occurrence;
	const gives = (u: ClassifiedUnit) =>
		u.kind === "support" &&
		(u.op === "add" || u.op === "toggle") &&
		u.guide?.support &&
		u.guide.enabled;
	// The gem a swap takes out has the swap's measurement, and may be the unit the report shows.
	const setKeyOf = (u: ClassifiedUnit) =>
		u.measuredBy === "loop" ? u.setKey : undefined;
	const swaps = new Set(
		units.flatMap((u) => (inMain(u) && gives(u) ? [setKeyOf(u)] : [])),
	);
	return units.map((u) =>
		inMain(u) &&
		u.measuredBy !== "none" &&
		(gives(u) || (setKeyOf(u) !== undefined && swaps.has(setKeyOf(u))))
			? {
					...u,
					guideSkill,
					flags: [...(u.flags ?? []), guideSkillFlag(guideSkill)],
				}
			: u,
	);
}

/** R-17s: marks the `support:` rows whose gems the guide uses on `guideSkill`, another skill than the user's main one. */
export function withGuideSkill(
	rows: readonly Row[],
	guideSkill: string,
): Row[] {
	return rows.map((r) =>
		r.key.startsWith("support:")
			? {
					...r,
					guideSkill,
					flags: [...(r.flags ?? []), guideSkillFlag(guideSkill)],
				}
			: r,
	);
}

/**
 * Flags Compare `support:` rows as `illegal: true` when the group they add the gem to already has 5 enabled
 * supports, the socket limit: the user's main group (R-17s), else the user group paired with the row's group.
 */
export function flagIllegalSupportRows(
	rows: readonly Row[],
	guideGroups: SkillGroupFact[],
	userGroups: SkillGroupFact[],
	userFlags: UserFlags,
	userMainGroup?: number,
): Row[] {
	const indexedGuide = indexGroups(guideGroups);
	const indexedUser = indexGroups(userGroups);
	const { guideForUser } = pairGroups(indexedGuide, indexedUser, userFlags);
	const userByGuideIndex = new Map<number, SkillGroupFact>();
	for (const userEntry of indexedUser) {
		const guideEntry = guideForUser.get(userEntry.index);
		if (guideEntry) {
			userByGuideIndex.set(guideEntry.index + 1, userEntry.group);
		}
	}
	return rows.map((r) => {
		const match = /^support:(\d+):/.exec(r.key);
		if (!match) return r;
		const userGroup =
			userMainGroup !== undefined
				? userGroups[userMainGroup - 1]
				: userByGuideIndex.get(Number(match[1]));
		if (!userGroup) return r;
		return isGroupAtSupportLimit(userGroup)
			? { ...r, illegal: true as const }
			: r;
	});
}
