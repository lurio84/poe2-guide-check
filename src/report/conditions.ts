/**
 * R-11-condition (spec/R-11.md): where a PoB condition of the Realistic profile comes from. The profile switches
 * a condition on for a build because it found a gem, item or passive that gives it (the config rules), so a row
 * that compares the condition compares that thing, not a box the player forgot to tick.
 */
import type { ClassifiedUnit, CompareReport } from "../compare/types.ts";
import type { RuleRow } from "../config/evaluate.ts";
import { POISON_LEFT_OFF } from "../config/rules.ts";
import type { UnplacedReason } from "../diff/placement.ts";

type Side = "guide" | "user";

/** The parts of a rule's source text ("Shock uptime 100 % from Orb of Storms"). */
export type ConditionSource = {
	/** "Shock", "Onslaught", "Full Life" */
	what: string;
	/** "shock uptime 100 %", for a condition that holds only part of the time */
	uptime?: string;
	/** the gems, items or passives that give it; empty when the rule names none */
	names: string[];
	/** the whole text without PoB's internal flag names */
	plain: string;
};

/** How the verdict of a condition starts; the ranked table's short label goes by it (row-verdict.ts). */
export const TO_KEEP = "keep it";
export const NOT_TO_TICK = "not a setting to tick";
export const NOT_TO_CHANGE = "not a setting to change";

/** The units and the keys of the ranked entries. */
export type Ranked = {
	units: ReadonlySet<ClassifiedUnit>;
	keys: ReadonlySet<string>;
};

export type ConditionNote = {
	/** replaces the "check your PoB config" verdict */
	verdict: string;
	/** "Label: text" lines of the card and the detail panel */
	remarks: string[];
};

/** "(CanGainRage)", "(FullLife)": a PoB flag, one word with a capital inside. */
const POB_FLAG = / \((?=[^)\s]*[a-z][A-Z])[A-Za-z]+\)/g;
const MAX_NAMES = 3;

export function parseConditionSource(
	key: string,
	text: string,
): ConditionSource {
	const plain = text.replace(POB_FLAG, "").trim();
	// Path of Building sets this condition itself, and only for Chaos Inoculation (CalcDefence.lua).
	if (key === "conditionFullLife")
		return { what: "Full Life", names: ["Chaos Inoculation"], plain };
	const from = /^(.+?) from (.+?)(?: support)?$/.exec(plain);
	const uptime = /^(.+?) uptime \d+ %$/.exec(from?.[1] ?? "");
	const named = /^(.+?) \(([^()]+)\)$/.exec(plain);
	const list = from?.[2] ?? named?.[2];
	const unlisted = list === "an unlisted source";
	return {
		what: uptime?.[1] ?? from?.[1] ?? named?.[1] ?? plain,
		...(uptime
			? { uptime: (from?.[1] ?? "").replace(/^./, (c) => c.toLowerCase()) }
			: {}),
		names: list && !unlisted ? list.split(", ") : [],
		plain,
	};
}

function listOf(names: readonly string[]): string {
	const over = names.length - MAX_NAMES;
	const shown =
		over > 0 ? [...names.slice(0, MAX_NAMES), `${over} more`] : names;
	return shown.length < 2
		? shown.join("")
		: `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

type ItemUnit = Extract<ClassifiedUnit, { kind: "item" }>;

const itemNamed = (
	name: string,
	side: Side,
	compare: CompareReport,
): ItemUnit | undefined =>
	compare.units.find(
		(u): u is ItemUnit => u.kind === "item" && u[side]?.name === name,
	);

/** "The Fall of the Axe (Charm 3)": an item says where it is worn, a gem or passive only its name. */
function withSlot(name: string, side: Side, compare: CompareReport): string {
	const item = itemNamed(name, side, compare);
	if (!item) return name;
	const slot =
		side === "guide"
			? (item.guideSlot ?? item.slot)
			: (item.userSlot ?? item.slot);
	return `${name} (${slot})`;
}

/** The name a source has in both builds: "Blackheart (Rend)" is the item Blackheart; "Living Bolt (Spell)" is a whole name. */
const nameInBoth = (n: string, compare: CompareReport): string | undefined =>
	[n, n.replace(/ \(.*\)$/, "")].find((name) =>
		compare.realisticConfig?.inBoth?.includes(name),
	);

/** R-11j: the sources the other build does not have. */
const onlyHere = (names: readonly string[], compare: CompareReport): string[] =>
	names.filter((n) => nameInBoth(n, compare) === undefined);

const ruleOf = (
	compare: CompareReport,
	side: Side,
	key: string,
): RuleRow | undefined =>
	compare.realisticConfig?.[side].rows.find((r) => r.key === key);

/** Why the build without the condition does not have it, by its own rule row. `names`: what gives it to the other build. */
function whyNot(
	row: RuleRow | undefined,
	who: string,
	names: readonly string[],
	compare: CompareReport,
): string {
	if (!row) {
		if (names.length === 0) return `${who} does not`;
		const shared = names
			.map((n) => nameInBoth(n, compare))
			.filter((n) => n !== undefined);
		return shared.length > 0
			? `${who} has ${listOf(shared)} too, but does not get this from ${shared.length === 1 ? "it" : "them"}`
			: `no source found in ${who}`;
	}
	const s = parseConditionSource(row.key, row.source);
	if (row.source.includes(POISON_LEFT_OFF))
		return `${row.source.endsWith(" 0 %") ? "" : "part of "}${who}'s own poison works only on enemies that are not Poisoned`;
	if (s.uptime) return `${who} does not keep it up (${s.uptime})`;
	return `for ${who} the tool could not confirm it (${s.plain.replace("an unlisted source", "a source it does not know").replace(/\.$/, "")})`;
}

/**
 * The verdict of a `config:` row whose condition the Realistic profile took from a build; undefined when both
 * values come from a saved config or a preset, which the player can indeed check in Path of Building.
 */
export function conditionNote(
	entry: { key: string; dpsPercent: number; ehpPercent: number },
	compare: CompareReport,
	ranked: Ranked = { units: new Set(), keys: new Set() },
): ConditionNote | undefined {
	if (!entry.key.startsWith("config:")) return undefined;
	const key = entry.key.slice("config:".length);
	const guide = ruleOf(compare, "guide", key);
	const user = ruleOf(compare, "user", key);
	const guideHas = guide?.status === "enabled";
	const userHas = user?.status === "enabled";
	if (guideHas && userHas)
		return {
			verdict: `${NOT_TO_CHANGE}. Both builds meet this condition, with a different value`,
			remarks: [],
		};
	if (guideHas) return guideCondition(guide, user, compare, ranked);
	if (userHas) return userCondition(entry, user, guide, compare);
	return undefined;
}

function guideCondition(
	guide: RuleRow,
	user: RuleRow | undefined,
	compare: CompareReport,
	ranked: Ranked,
): ConditionNote {
	const s = parseConditionSource(guide.key, guide.source);
	const names = listOf(s.names.map((n) => withSlot(n, "guide", compare)));
	const gets = names
		? `The guide gets this from ${names}${s.uptime ? ` (${s.uptime})` : ""}`
		: `The guide's build meets it (${s.plain})`;
	const verdict = `${NOT_TO_TICK}. ${gets}; ${whyNot(user, "your build", s.names, compare)}`;
	const missing = onlyHere(s.names, compare);
	const remarks: string[] = [];
	if (user?.source.includes(POISON_LEFT_OFF)) return { verdict, remarks };
	if (guide.key === "conditionFullLife")
		remarks.push(
			"Same change: the row of Chaos Inoculation already counts this",
		);
	else if (missing.length === 0) return { verdict, remarks };
	else if (s.uptime)
		remarks.push(
			`To get it: ${listOf(missing)} may not be enough on your build; the uptime depends on the rest of it.`,
		);
	else remarks.push(toGet(missing, compare, ranked));
	return { verdict, remarks };
}

/** A change that prints +0.0 % DPS and EHP. */
export function isZeroDisplayedDelta(dpsPct: number, ehpPct: number): boolean {
	return Number(dpsPct.toFixed(1)) === 0 && Number(ehpPct.toFixed(1)) === 0;
}

/**
 * Where the report has the own change of a condition's source: a ranked row, or "Not shown", under `as` when another
 * name. A source that was not measured has neither.
 */
type Place =
	| { in: "ranked" }
	| { in: "not-shown"; as?: string }
	| { in: "not-measured"; unplaced?: UnplacedReason }
	| undefined;

function placeOf(name: string, compare: CompareReport, ranked: Ranked): Place {
	const units = compare.units.filter((u) =>
		unitNames(u, compare).guide.includes(name),
	);
	// A group Compare measures has a row and can have no unit; "Not shown" lists it by its first gem.
	const rows = compare.rows.filter(
		(r) =>
			r.name.split(" + ").includes(name) ||
			units.some(
				(u) => u.measuredBy === "compare" && u.rowKeys?.includes(r.key),
			),
	);
	if (
		units.some((u) => ranked.units.has(u)) ||
		rows.some((r) => ranked.keys.has(r.key))
	)
		return { in: "ranked" };
	if (
		rows.length === 0 &&
		units.length > 0 &&
		units.every((u) => u.measuredBy === "none")
	) {
		const [unplaced] = units.flatMap((u) =>
			u.kind === "item" && u.unplaced ? [u.unplaced] : [],
		);
		return { in: "not-measured", ...(unplaced ? { unplaced } : {}) };
	}
	const listed = (as: string | undefined): Place => ({
		in: "not-shown",
		...(as !== undefined && !as.includes(name) ? { as } : {}),
	});
	// A row a loop measurement claims is not listed: the measurement stands for it.
	const claimed = new Set(
		compare.units.flatMap((u) =>
			u.measuredBy === "loop" ? (u.rowKeys ?? []) : [],
		),
	);
	const row = rows.find(
		(r) =>
			!claimed.has(r.key) && isZeroDisplayedDelta(r.dpsPercent, r.ehpPercent),
	);
	if (row) return listed(row.name.split(" + ")[0]);
	const unit = units.find(
		(u) => u.measuredBy === "loop" && isZeroDisplayedDelta(u.dpsPct, u.ehpPct),
	);
	if (!unit) return undefined;
	return listed(unit.kind === "skill-group" ? unit.name : undefined);
}

/** Why a charm was not tried, agreeing with its Checklist line (classify.ts, UNPLACED_NOTES). */
const NO_SLOT =
	": you have no charm slot left for it, so it would have to replace one of yours";
const UNPLACED_WHY: Readonly<Partial<Record<UnplacedReason, string>>> = {
	"guide-charm-limit": NO_SLOT,
	"no-free-charm-slot": NO_SLOT,
	"no-charm-slots": ": you have no charm slots",
};

/** For the sources of `missing` that were not measured: no number of theirs to speak of. */
function notMeasured(
	missing: readonly string[],
	places: readonly Place[],
): string | undefined {
	const names = missing.filter((_, i) => places[i]?.in === "not-measured");
	if (names.length === 0) return undefined;
	const [place] = places;
	if (missing.length === 1 && place?.in === "not-measured")
		return `It was not measured${(place.unplaced && UNPLACED_WHY[place.unplaced]) ?? ""}`;
	if (names.length === missing.length) return "They were not measured";
	return `${listOf(names)} ${names.length === 1 ? "was" : "were"} not measured`;
}

/** The source may have no ranked row: its own change can measure +0.0 %, and then only "Not shown" names it. */
function toGet(
	missing: readonly string[],
	compare: CompareReport,
	ranked: Ranked,
): string {
	const items = missing.every((n) => itemNamed(n, "guide", compare));
	const places = missing.map((n) => placeOf(n, compare, ranked));
	const [one, own] =
		missing.length === 1 ? [true, "Its own"] : [false, "Their own"];
	const renamed = places.flatMap((p, i) =>
		p?.in === "not-shown" && p.as !== undefined
			? [`${missing[i]} is listed as ${p.as}`]
			: [],
	);
	const listed = renamed.length > 0 ? ` (${renamed.join("; ")})` : "";
	const notShown = `the "Not shown" list under`;
	let where = `${own} numbers do not include this effect`;
	if (places.every((p) => p?.in === "ranked"))
		where = `${own} ${one ? "row" : "rows"} in Ranked differences ${one ? "leaves" : "leave"} this effect out`;
	else if (places.every((p) => p?.in === "not-shown"))
		where = `${own} +0.0 % leaves this effect out; ${one ? "it is" : "they are"} in ${notShown} Ranked differences${listed}`;
	else if (places.every((p) => p !== undefined))
		where = `${own} numbers, in Ranked differences or in ${notShown} it, leave this effect out${listed}`;
	return `To get it: ${items ? "equip" : "use"} ${listOf(missing)}. ${notMeasured(missing, places) ?? where}`;
}

function userCondition(
	entry: { dpsPercent: number; ehpPercent: number },
	user: RuleRow,
	guide: RuleRow | undefined,
	compare: CompareReport,
): ConditionNote {
	const s = parseConditionSource(user.key, user.source);
	const names = listOf(s.names.map((n) => withSlot(n, "user", compare)));
	const gets = names
		? `Your build gets this from ${names}${s.uptime ? ` (${s.uptime})` : ""}`
		: `Your build meets it (${s.plain})`;
	const lost = onlyHere(s.names, compare);
	const main =
		Math.abs(entry.dpsPercent) > Math.abs(entry.ehpPercent)
			? entry.dpsPercent
			: entry.ehpPercent;
	return {
		verdict: `${main < 0 ? TO_KEEP : NOT_TO_CHANGE}. ${gets}; ${whyNot(guide, "the guide", s.names, compare)}`,
		remarks:
			lost.length > 0 && main < 0
				? [
						`Not the whole cost: this is the condition alone; without ${listOf(lost)} you also lose what ${lost.length === 1 ? "it does itself" : "they do themselves"}`,
					]
				: [],
	};
}

/** Every name a unit puts in or takes out on one side: an item, a gem with its group, the passives of a path. */
function unitNames(
	u: ClassifiedUnit,
	compare: CompareReport,
): Record<Side, string[]> {
	const none = { guide: [], user: [] };
	switch (u.kind) {
		case "item":
		case "jewel":
			return {
				guide: u.guide ? [u.guide.name] : [],
				user: u.user ? [u.user.name] : [],
			};
		case "skill-group": {
			const gems = (side: Side) => [
				...(u[side]?.gems ?? []).map((g) => g.name),
				...(u[side] ? [u.name] : []),
			];
			return { guide: gems("guide"), user: gems("user") };
		}
		case "support":
			if (u.op === "toggle") return none;
			return u.op === "add"
				? { guide: [u.name], user: [] }
				: { guide: [], user: [u.name] };
		case "tree": {
			const names = u.nodes.map(
				(id) => compare.tree?.nodeNames?.[String(id)]?.trim() ?? "",
			);
			return u.op === "add"
				? { guide: names, user: [] }
				: { guide: [], user: names };
		}
		default:
			return none;
	}
}

const YOU_MAY_LOSE = "you may lose ";

export type Uncounted = {
	/** "Armour Break, which you get from yours": by whose version of the changed piece gives it */
	uncounted: string;
	/**
	 * What the number assumes instead, for a condition both builds meet: no row of the report shows its worth. Empty
	 * when there is nothing to add to `uncounted`.
	 */
	assumed?: string;
};

/**
 * The conditions that a change's own number leaves out, because the profile keeps them as they are while the change
 * is measured: the ranked ones, and those of both builds that the change takes from the player.
 */
export function uncountedConditions(
	units: readonly ClassifiedUnit[],
	configKeys: readonly string[],
	compare: CompareReport,
): Uncounted | undefined {
	const lost = [
		...lostSources(units, compare),
		...placeLosses(units, configKeys, compare),
	];
	const sources = (side: Side) =>
		configKeys
			.map((k) => oneSidedSource(k.slice("config:".length), side, compare))
			.filter((s) => s !== undefined)
			.filter((s) => units.some((u) => givesAny(u, s.names, side, compare)));
	const whats = (list: readonly { what: string }[]) => [
		...new Set(list.map((s) => s.what)),
	];
	const yours = sources("user");
	const guides = whats(sources("guide"));
	// An uptime row names one skill, and another of the player's may keep the condition up too.
	const perhaps = whats(yours.filter((s) => s.uptime));
	const given = whats([...yours.filter((s) => !s.uptime), ...lost]);
	const parts = [
		...(guides.length > 0
			? [`${listOf(guides)}, which the guide's version gives`]
			: []),
		...(perhaps.length > 0
			? [
					`${YOU_MAY_LOSE}${listOf(perhaps)}, if none of your other skills gives ${perhaps.length === 1 ? "it" : "them"}`,
				]
			: []),
		...(given.length > 0 ? [`${listOf(given)}, which you get from yours`] : []),
	];
	if (parts.length === 0) return undefined;
	const assumed = [...new Set(lost.flatMap((l) => l.assumed || []))].join("; ");
	const inARow =
		yours.length + guides.length > 0 ||
		lost.some((l) => l.assumed === undefined);
	return {
		uncounted: parts.join("; "),
		...(assumed || !inARow ? { assumed } : {}),
	};
}

/**
 * R-08-charm-place: the conditions only the replaced charm gives, on a charm that had no other place. One the guide
 * lacks has a row of its own, so it is left out when that row shows no change (it is not in `configKeys`).
 */
function placeLosses(
	units: readonly ClassifiedUnit[],
	configKeys: readonly string[],
	compare: CompareReport,
): { what: string; assumed?: string }[] {
	return units
		.flatMap((u) => (u.kind === "item" ? (u.place?.loses ?? []) : []))
		.flatMap((key) => {
			const row = ruleOf(compare, "user", key);
			const inBoth = ruleOf(compare, "guide", key)?.status === "enabled";
			if (!row || !(inBoth || configKeys.includes(`config:${key}`))) return [];
			const { what } = parseConditionSource(key, row.source);
			return [{ what, ...(inBoth ? { assumed: ASSUMED[key] ?? "" } : {}) }];
		});
}

/** The same as one text that follows "without". */
export function uncountedText({ uncounted, assumed }: Uncounted): string {
	const what = uncounted.replace(YOU_MAY_LOSE, "");
	return assumed ? `${what}; ${assumed}` : what;
}

/**
 * What the number of a change assumes about a condition both builds meet. Only conditions listed here get the note:
 * no row measures what such a condition is worth, and on most builds the others change nothing (F5's warcry one).
 */
const ASSUMED: Readonly<Record<string, string>> = {
	conditionEnemyArmourBroken:
		"the number assumes the enemy's Armour is still Broken without it",
};

/** Those conditions, when every source in the player's build goes with the change, and it brings none of the guide's. */
function lostSources(
	units: readonly ClassifiedUnit[],
	compare: CompareReport,
): { what: string; assumed: string }[] {
	const changed = units.map((u) => unitNames(u, compare));
	const brought = new Set(changed.flatMap((n) => n.guide));
	const taken = new Set(
		changed.flatMap((n) => n.user).filter((n) => !brought.has(n)),
	);
	return (compare.realisticConfig?.user.rows ?? []).flatMap((row) => {
		const assumed = ASSUMED[row.key];
		const guide = ruleOf(compare, "guide", row.key);
		if (!assumed || row.status !== "enabled" || guide?.status !== "enabled")
			return [];
		const s = parseConditionSource(row.key, row.source);
		// An uptime row names one skill of those that may keep the condition up, so its loss proves nothing.
		if (s.uptime) return [];
		const theirs = parseConditionSource(guide.key, guide.source).names;
		return s.names.length > 0 &&
			s.names.every((n) => taken.has(n)) &&
			!theirs.some((n) => brought.has(n))
			? [{ what: s.what, assumed }]
			: [];
	});
}

/** The source of a condition only this side has; Chaos Inoculation's is left out: it sets its own in every measurement. */
function oneSidedSource(
	key: string,
	side: Side,
	compare: CompareReport,
): ConditionSource | undefined {
	const row = ruleOf(compare, side, key);
	const other = ruleOf(compare, side === "guide" ? "user" : "guide", key);
	return key !== "conditionFullLife" &&
		row?.status === "enabled" &&
		other?.status !== "enabled"
		? parseConditionSource(key, row.source)
		: undefined;
}

function givesAny(
	u: ClassifiedUnit,
	sources: readonly string[],
	side: Side,
	compare: CompareReport,
): boolean {
	const names = unitNames(u, compare);
	const opposite = names[side === "guide" ? "user" : "guide"];
	return sources.some((n) => names[side].includes(n) && !opposite.includes(n));
}
