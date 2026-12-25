/** R-12-budget: what gives way when a summary is over its budget without any item mods, the least useful first. */
import type {
	CompactUnit,
	DroppedCounts,
	LoopRow,
	SummarizableConfigEntry,
	SummaryRow,
} from "./summary.ts";

/** The fields of the summary that a step below shortens. */
type Shortened = {
	rows: SummaryRow[];
	loopRows?: LoopRow[];
	zeroRows: string[];
	config: SummarizableConfigEntry[];
	units: CompactUnit[];
	unmappedRows: readonly string[];
	unrankedRows?: readonly { key: string }[];
	spiritWarnings?: readonly string[];
	versionWarnings?: readonly string[];
	unrecognised?: object;
	partialGuide?: object;
	dropped: DroppedCounts;
};

/** What the steps need to know about the summary and it does not say. */
export type About = {
	/** Every key of `top`, `keepYours` and `configChecks`: what they name stays while anything else can go. */
	headlines: ReadonlySet<string>;
	/** The flags the comparison itself put on a row; the report added the others. */
	ownFlags: ReadonlyMap<string, readonly string[]>;
	/** The size of a change, whatever its sign. */
	impact: ReadonlyMap<string, number>;
};

type Step = {
	field: keyof Shortened;
	/** The name of its count in `dropped`. */
	count: Exclude<keyof DroppedCounts, "itemModSlots" | "allButTheReport">;
	/** What it can leave out, the least useful first. */
	entries: (s: Shortened, about: About) => readonly unknown[];
	without: (
		s: Shortened,
		gone: ReadonlySet<unknown>,
		about: About,
	) => Partial<Shortened>;
};

const bySize = (about: About) => (a: { key: string }, b: { key: string }) =>
	(about.impact.get(a.key) ?? 0) - (about.impact.get(b.key) ?? 0);

/** The rows no headline names, the smallest change first. */
const minorRows = (s: Shortened, about: About) =>
	s.rows.filter((r) => !about.headlines.has(r.key)).sort(bySize(about));

/** A text on the rows no headline names; the row itself stays. */
const rowText = (
	name: "notCounted" | "condition" | "grantedBy",
	count: Step["count"],
) =>
	({
		field: "rows",
		count,
		entries: (s, about) =>
			minorRows(s, about).filter((r) => r[name] !== undefined),
		without: (s, gone) => ({
			rows: s.rows.map((r) => {
				if (!gone.has(r)) return r;
				const { [name]: _, ...rest } = r;
				return rest;
			}),
		}),
	}) as const satisfies Step;

/** Whole entries of a list; `entries` leaves out the ones that must stay. */
const listed = <F extends keyof Shortened, C extends Step["count"]>(
	field: F,
	count: C,
	entries: Step["entries"],
) =>
	({
		field,
		count,
		entries,
		without: (s, gone) => ({
			[field]: (s[field] as readonly unknown[]).filter((x) => !gone.has(x)),
		}),
	}) as const satisfies Step;

const fromTheEnd = (field: keyof Shortened) => (s: Shortened) =>
	[...((s[field] as readonly unknown[] | undefined) ?? [])].reverse();

/** A field that goes as a whole. */
const whole = <F extends "unrecognised" | "partialGuide">(field: F) =>
	({
		field,
		count: field,
		entries: (s) => (s[field] === undefined ? [] : [s[field]]),
		without: () => ({ [field]: undefined }),
	}) as const satisfies Step;

const unmeasured = (u: CompactUnit) => u.measuredBy === "none";
/** A small passive nobody measured: its entry says that there is one, nothing else. */
const nameless = (u: CompactUnit) =>
	unmeasured(u) && u.name === undefined && u.target === null;

function unitSize(unit: CompactUnit, about: About): number {
	const own = Math.max(Math.abs(unit.dpsPct ?? 0), Math.abs(unit.ehpPct ?? 0));
	const rows = (unit.rowKeys ?? []).map((k) => about.impact.get(k) ?? 0);
	return Math.max(own, ...rows);
}

/** The measured units no headline names, the smallest change first. */
function minorUnits(s: Shortened, about: About): CompactUnit[] {
	const named = new Set((s.loopRows ?? []).flatMap((r) => r.units));
	return s.units
		.filter(
			(u) =>
				!unmeasured(u) &&
				!named.has(u.id) &&
				!u.rowKeys?.some((k) => about.headlines.has(k)),
		)
		.sort((a, b) => unitSize(a, about) - unitSize(b, about));
}

/**
 * The order. A step is used up before the next one starts, one entry at a time. A new field of the
 * summary gets its step here, before the first one that is more useful, or a place in `Stays` when its
 * size has a limit of its own; `summarize` does not typecheck until it has one. A new field inside a
 * row or unit goes with that row or unit, unless it gets a step.
 */
export const GIVES_WAY = [
	{
		field: "rows",
		count: "rowFlags",
		entries: (s, about) =>
			minorRows(s, about).filter(
				(r) =>
					(r.flags?.length ?? 0) > (about.ownFlags.get(r.key)?.length ?? 0),
			),
		without: (s, gone, about) => ({
			rows: s.rows.map((r) => {
				if (!gone.has(r)) return r;
				const { flags: _, ...rest } = r;
				const own = about.ownFlags.get(r.key);
				return own ? { ...rest, flags: [...own] } : rest;
			}),
		}),
	},
	rowText("notCounted", "rowNotCounted"),
	rowText("condition", "rowConditions"),
	listed("units", "units", (s) => s.units.filter(nameless).reverse()),
	listed("zeroRows", "zeroRows", fromTheEnd("zeroRows")),
	// The explaining prompt lists every ascendancy passive, so those are the last to go.
	listed("units", "units", (s) => {
		const all = s.units.filter(unmeasured).reverse();
		const kept = (u: CompactUnit) => u.id.startsWith("ascendancy:");
		return [...all.filter((u) => !kept(u)), ...all.filter(kept)];
	}),
	rowText("grantedBy", "rowGrantedBy"),
	listed("config", "config", fromTheEnd("config")),
	listed("units", "units", minorUnits),
	listed("rows", "rows", minorRows),
	listed("unrankedRows", "unrankedRows", fromTheEnd("unrankedRows")),
	listed("unmappedRows", "unmappedRows", fromTheEnd("unmappedRows")),
	whole("unrecognised"),
	whole("partialGuide"),
	listed("versionWarnings", "versionWarnings", fromTheEnd("versionWarnings")),
	listed("loopRows", "loopRows", fromTheEnd("loopRows")),
	listed("spiritWarnings", "spiritWarnings", fromTheEnd("spiritWarnings")),
] as const satisfies readonly Step[];

/** Fields that stay: each is one short text or number, or has a limit of its own. */
type Stays =
	| "basis"
	| "profiles"
	| "dpsStat"
	| "dpsNote"
	| "weaponSetMapping"
	| "weaponSetNote"
	| "mainSkill"
	| "dpsComparable"
	| "top"
	| "keepYours"
	| "configChecks"
	| "cardNotes"
	| "path"
	| "mdPath"
	| "htmlPath"
	| "notice"
	| "limits"
	| "levelStageWarning"
	| "unrecognisedWarning"
	| "unallocatedWarnings"
	| "unallocatedPassives"
	| "failedChangesWarning"
	| "failedChangesTotal"
	| "failedChanges"
	| "statSetWarning"
	| "sameBuild"
	| "dealsNoWarning"
	| "defaultAttackWarning"
	| "mainSkillChoice"
	| "mainSkillNotice"
	| "dpsStatWarning"
	| "dpsStatNote"
	| "partialGuideNote"
	| "itemMods"
	| "dropped";

type Placed = Stays | (typeof GIVES_WAY)[number]["field"];
/** Makes a field without a place a type error that says so. */
type EachPlaced<P> = Record<
	Exclude<keyof P, Placed>,
	"this field needs a place in src/mcp/give-way.ts"
>;

/** What a summary comes down to when nothing else fits: where the whole report is. */
const THE_REPORT = [
	"dpsStat",
	"path",
	"mdPath",
	"htmlPath",
	"notice",
	"limits",
] as const;

/** The summary as JSON of at most `budget` characters, with what had to go counted in `dropped`. */
export function giveWay<P extends Shortened>(
	summary: P & EachPlaced<P>,
	budget: number,
	about: About,
): string {
	let now: Shortened = summary;
	for (const step of GIVES_WAY as readonly Step[]) {
		const entries = step.entries(now, about);
		if (entries.length === 0) continue;
		const from = now;
		const without = (n: number): Shortened => ({
			...from,
			...step.without(from, new Set(entries.slice(0, n)), about),
			dropped: {
				...from.dropped,
				[step.count]: (from.dropped[step.count] ?? 0) + n,
			},
		});
		const fits = (n: number) => JSON.stringify(without(n)).length <= budget;
		if (!fits(entries.length)) {
			now = without(entries.length);
			continue;
		}
		let [tooFew, enough] = [0, entries.length];
		while (enough - tooFew > 1) {
			const half = Math.floor((tooFew + enough) / 2);
			if (fits(half)) enough = half;
			else tooFew = half;
		}
		return JSON.stringify(without(enough));
	}
	const all = now as Record<string, unknown>;
	return JSON.stringify({
		...Object.fromEntries(THE_REPORT.map((k) => [k, all[k]])),
		dropped: { ...now.dropped, allButTheReport: true },
	});
}
