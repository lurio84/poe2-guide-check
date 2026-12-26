/**
 * R-11-row-verdict, spec/R-11.md: what to do with one row of Ranked differences, in a table's few words. Nothing is
 * measured here: the words come from the verdict the entry already has, and the cards say the same in full.
 */
import { NOT_TO_CHANGE, NOT_TO_TICK, TO_KEEP } from "./conditions.ts";
import { type RankedDifference, type Verdict, verdictOf } from "./render.ts";
import { levelInUse } from "./usable-cards.ts";
import { DO_INSTEAD } from "./whole-change.ts";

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
	// R-11-whole-change: a loss alone and part of a gain; "Keep yours" would deny what its own flag says.
	if (
		(verdict === "keep-yours" || verdict === "not-counted") &&
		entry.instead?.startsWith(DO_INSTEAD)
	)
		return {
			kind: "wait",
			label: "Not alone",
			detail: entry.instead.slice(DO_INSTEAD.length).replace(/ together$/, ""),
		};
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

/** The same as one text, for a Markdown cell. */
export function rowVerdictText(entry: RankedDifference): string {
	const { label, detail } = rowVerdict(entry);
	return detail === undefined ? label : `${label} (${detail})`;
}
