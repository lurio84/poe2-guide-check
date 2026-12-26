/**
 * R-11-row-verdict, spec/R-11.md: what to do with one row of Ranked differences, in a table's few words. Nothing is
 * measured here: the words come from the verdict the entry already has, and the cards say the same in full.
 */
import type { ClassifiedUnit, CompareReport } from "../compare/types.ts";
import { NOT_TO_CHANGE, NOT_TO_TICK, TO_KEEP } from "./conditions.ts";
import { type RankedDifference, type Verdict, verdictOf } from "./render.ts";
import { levelInUse } from "./usable-cards.ts";
import { insteadWords } from "./whole-change.ts";

export type RowVerdict = {
	/** The style of the HTML cell; the words alone must be enough. */
	kind: "adopt" | "keep" | "wait" | "none" | "setting";
	label: string;
	/** A second, smaller line. */
	detail?: string;
};

const SETTINGS: readonly [start: string, label: string][] = [
	[TO_KEEP, "Keep it"],
	[NOT_TO_TICK, "Don't tick it"],
	[NOT_TO_CHANGE, "Don't change it"],
];

const settingLabel = (entry: RankedDifference): string =>
	SETTINGS.find(([start]) => entry.condition?.verdict.startsWith(start))?.[1] ??
	"Check it";

const WORDS: Readonly<Record<Exclude<Verdict, "check-config">, RowVerdict>> = {
	adopt: { kind: "adopt", label: "Adopt" },
	try: { kind: "adopt", label: "Worth trying" },
	depends: { kind: "wait", label: "Depends", detail: "on the fight" },
	"keep-yours": { kind: "keep", label: "Keep yours" },
	"not-counted": {
		kind: "none",
		label: "No verdict",
		detail: "part not counted",
	},
	unclear: { kind: "none", label: "Unclear" },
	"quest-unset": { kind: "none", label: "Not compared" },
};

export function rowVerdict(entry: RankedDifference): RowVerdict {
	const verdict = entry.verdict ?? verdictOf(entry);
	if (verdict === "check-config")
		return { kind: "setting", label: settingLabel(entry) };
	if ((verdict === "adopt" || verdict === "try") && entry.needs?.length)
		return {
			kind: "wait",
			label: "Not usable yet",
			...(entry.usableNow
				? { detail: `level ${levelInUse(entry.usableNow)} works now` }
				: {}),
		};
	// R-11-row-verdict: "Adopt" on each would read as "take them all".
	if ((verdict === "adopt" || verdict === "try") && entry.oneOf)
		return {
			kind: "adopt",
			label: "Only one fits",
			detail: `${entry.oneOf} jewels for one socket`,
		};
	// R-11-whole-change: a loss alone and part of a gain; "Keep yours" would deny what its own flag says.
	const instead =
		verdict === "keep-yours" || verdict === "not-counted"
			? insteadWords(entry)
			: undefined;
	if (instead) return { kind: "wait", label: "Not alone", detail: instead };
	return WORDS[verdict];
}

/** A condition or a Path of Building setting: a row that is no change to make. */
const isSetting = (entry: RankedDifference): boolean =>
	(entry.verdict ?? verdictOf(entry)) === "check-config";

/**
 * The entries as the ranked table shows them, each list in ranked order. A row's number is its place among the
 * changes; a setting has none.
 */
export const tableGroups = (
	ranked: readonly RankedDifference[],
): Record<"changes" | "settings", RankedDifference[]> => ({
	changes: ranked.filter((e) => !isSetting(e)),
	settings: ranked.filter(isSetting),
});

const isGainWord = (v: Verdict): boolean =>
	v === "adopt" || v === "try" || v === "depends";

/**
 * Sets `oneOf` on the guide jewels that are gains in place of the same jewel of the player's. Not for an empty or a new
 * socket: each is measured in its best one, and the next jewel can go to another. A jewel that is also part of a swap
 * of several has its place on its row only.
 */
export function markOneOf(
	ranked: readonly RankedDifference[],
	unitsOf: (e: RankedDifference) => readonly ClassifiedUnit[],
	{ units, rows }: Pick<CompareReport, "units" | "rows">,
): void {
	const placeOfRow = new Map(rows.map((r) => [r.key, r.place]));
	const socketOfRow = (key: string): number | undefined => {
		const own = /^jewel:(\d+)$/.exec(key)?.[1];
		return own === undefined
			? undefined
			: (placeOfRow.get(key)?.nodeId ?? Number(own));
	};
	const socketOf = (u: ClassifiedUnit | undefined): number | undefined =>
		u?.kind === "jewel" && u.guide
			? (u.place?.nodeId ?? socketOfRow(`jewel:${u.nodeId}`))
			: undefined;
	const jewels = new Map<number, number>();
	const taken = new Set<number>();
	for (const u of units) {
		const at = socketOf(u);
		if (at === undefined || u.kind !== "jewel") continue;
		jewels.set(at, (jewels.get(at) ?? 0) + 1);
		const place = u.place ?? placeOfRow.get(`jewel:${u.nodeId}`);
		if (place ? place.replaces : u.user) taken.add(at);
	}
	const gains = new Map<number, RankedDifference[]>();
	for (const e of ranked) {
		if (!isGainWord(e.verdict ?? verdictOf(e))) continue;
		const own = unitsOf(e);
		const at =
			socketOfRow(e.key) ?? (own.length === 1 ? socketOf(own[0]) : undefined);
		if (at !== undefined) gains.set(at, [...(gains.get(at) ?? []), e]);
	}
	for (const [at, entries] of gains) {
		const n = jewels.get(at) ?? 0;
		if (entries.length > 1 && n > 1 && taken.has(at))
			for (const e of entries) e.oneOf = n;
	}
}

/** The same as one text, for a Markdown cell. */
export function rowVerdictText(entry: RankedDifference): string {
	const { label, detail } = rowVerdict(entry);
	return detail === undefined ? label : `${label} (${detail})`;
}
