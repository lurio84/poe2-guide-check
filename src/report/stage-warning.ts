/** R-19: warning when a compared guide set looks like a levelling stage for the user's character. */
import type { CompareReport } from "../compare/types.ts";
import {
	GUIDE_SET_KINDS,
	GUIDE_SET_META,
	type GuideSetKind,
} from "../guide-sets.ts";

export const STAGE_WARNING_START = "This guide is compared on its ";

const plainTitle = (title: string) =>
	title
		.replace(/\^x[0-9A-Fa-f]{6}/g, "")
		.replace(/\^\d/g, "")
		.replace(/\s+/g, " ")
		.trim();

// "Level 1-6", "Lvl 14 - 31", "Level 45"; not "Level 90+", "gem level 20", "Level 20 gems".
const LEVEL =
	/(?<!\b(?:gem|item)s? )\b(?:levels?|lvls?|lv)\b\.?\s*(\d{1,3})(?:\s*(?:-|–|—|to|~)\s*(?:(?:level|lvl|lv)\.?\s*)?(\d{1,3}))?(?![\d.]|\s*(?:\+|%|gems?\b))/gi;
// "up to 45", but not "up to 45 div".
const UP_TO =
	/\bup to\s+(?:(?:level|lvl|lv)\.?\s*)?(\d{1,3})(?![\d.]|\s*(?:\+|%|k\b|c\b|ex|div|chaos|mirrors?|gems?\b))/gi;
// A range that starts the title: "1-31", "(14 - 31)", "1-31: Bow".
const LEADING =
	/^[([]?\s*(\d{1,3})\s*[-–—]\s*(\d{1,3})(?![\p{L}\d%+]|\.\d|\s*%)/u;
// A leading range in a title with one of these words is a price or a map tier, not levels.
const NOT_LEVELS =
	/\b(?:budget|div(?:ine)?s?|ex|exalt(?:ed)?s?|chaos|mirrors?|c|k|maps?|tiers?)\b/i;
const WORD =
	/(?<!\b(?:post|after)[- ])\b(?:level(?:l)?ing|campaign|acts?\s*(?:\d|[IV]+\b))/i;

const ENDGAME = /\bend[\s-]*game\b/i;
/** A set for this level or higher ("Level 85") is a finished build, not a levelling stage. */
const ENDGAME_LEVEL = 80;

/** True when the title reads as a levelling stage for a character of this level. */
export function looksLikeLevelingStage(title: string, level: number): boolean {
	const text = plainTitle(title);
	if (ENDGAME.test(text)) return false;
	const upper = [...text.matchAll(LEVEL)].map((m) => Number(m[2] ?? m[1]));
	upper.push(...[...text.matchAll(UP_TO)].map((m) => Number(m[1])));
	const range = NOT_LEVELS.test(text) ? null : LEADING.exec(text);
	const [low, high] = [Number(range?.[1]), Number(range?.[2])];
	if (low >= 1 && low < high && high <= 100) upper.push(high);
	const caps = upper.filter((n) => n >= 1 && n <= 100);
	// Several caps in one title: the highest one is where the stage ends.
	if (caps.length > 0) {
		const cap = Math.max(...caps);
		return cap < ENDGAME_LEVEL && level - cap > 5;
	}
	return level >= 68 && WORD.test(text);
}

const joined = (parts: readonly string[]) =>
	parts.length < 2
		? (parts[0] ?? "")
		: `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

export function stageWarning(compare: {
	basis?: CompareReport["basis"] | undefined;
	tree?: CompareReport["tree"] | undefined;
}): string | undefined {
	const sets = compare.basis?.guideSets;
	const level = compare.tree?.user.level;
	if (!sets || level === undefined) return undefined;
	if (compare.basis?.guideSource === "build-file") return undefined;
	const hits = GUIDE_SET_KINDS.flatMap((kind) => {
		const list = sets.available[kind];
		const used = list.find((s) => s.id === sets.used[kind]);
		if (!used || list.length < 2) return [];
		if (!looksLikeLevelingStage(used.title, level)) return [];
		return [{ kind, title: plainTitle(used.title), used: used.id }];
	});
	if (hits.length === 0) return undefined;

	const titles = [...new Set(hits.map((h) => h.title))];
	const what =
		titles.length === 1
			? `"${titles[0]}" ${hits.length === 1 ? GUIDE_SET_META[(hits[0] as { kind: GuideSetKind }).kind].label : "sets"}`
			: joined(hits.map((h) => `${GUIDE_SET_META[h.kind].label} "${h.title}"`));

	const others = [
		...new Set(
			hits.flatMap((h) =>
				sets.available[h.kind]
					.filter((s) => s.id !== h.used)
					.map((s) => plainTitle(s.title))
					.filter((t) => t !== "" && !titles.includes(t)),
			),
		),
	];
	const named =
		others.find((t) => ENDGAME.test(t)) ??
		others.find((t) => !looksLikeLevelingStage(t, level)) ??
		others[0];
	const also =
		named === undefined
			? "other sets"
			: `"${named}"${others.length > 1 ? ` and ${others.length - 1} more` : ""}`;

	return `${STAGE_WARNING_START}${what}, but your character is level ${level}, so the advice below may not fit you. The guide's code also has ${also}. To compare one of those: open the guide in Path of Building, select those sets, and copy its code again (on the command line: --guide-tree, --guide-skills, --guide-items, --guide-config).`;
}
