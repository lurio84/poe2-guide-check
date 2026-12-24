/** R-12-text: lists that come from a build end in the summary where real builds end, so a longer one cannot push the rest out. */
import type { GuideSetsBasis } from "../compare/types.ts";
import type { SetRef } from "../parse.ts";

type ListLimit = { count: number; chars: number };
/** Mod lines on one side of an item slot (most in 7,000 real items: 19 lines, 808 characters). */
const MODS_LIMIT: ListLimit = { count: 24, chars: 1000 };
/** What is kept of a longer one: short, or a guide with only such items still fills the summary. */
const MODS_SHORT: ListLimit = { count: 8, chars: 400 };
/** Sets of one kind in a guide, ids and titles (most in 362 real builds: 10 sets, 254 characters). */
const SETS_LIMIT: ListLimit = { count: 24, chars: 600 };

/** The first entries of `list` that fit in `limit`. */
function fitting<T>(
	list: readonly T[],
	limit: ListLimit,
	size: (entry: T) => number,
): T[] {
	const kept: T[] = [];
	let chars = 0;
	for (const entry of list) {
		chars += size(entry);
		if (kept.length === limit.count || chars > limit.chars) break;
		kept.push(entry);
	}
	return kept;
}

export type ItemModDiff = {
	guide: string[];
	user: string[];
	/** Mod lines left out of the two lists; only on an item with more text than a real one. */
	notShown?: number;
};

function modList(lines: readonly string[]): string[] {
	const size = (line: string) => line.length;
	const kept = fitting(lines, MODS_LIMIT, size);
	return kept.length === lines.length ? kept : fitting(lines, MODS_SHORT, size);
}

export function itemModDiff(
	guide: readonly string[],
	user: readonly string[],
): ItemModDiff {
	const diff = { guide: modList(guide), user: modList(user) };
	const notShown =
		guide.length + user.length - diff.guide.length - diff.user.length;
	return notShown > 0 ? { ...diff, notShown } : diff;
}

/** `list` with the compared set and the first others that fit, in the guide's order. */
function listedSets(list: readonly SetRef[], used: string): SetRef[] {
	const first = list.filter((s) => s.id === used).slice(0, 1);
	const others = list.filter((s) => !first.includes(s));
	const kept = new Set(
		fitting(
			[...first, ...others],
			SETS_LIMIT,
			(s) => s.id.length + s.title.length,
		),
	);
	return list.filter((s) => kept.has(s));
}

/** R-19: the guide's sets as the summary lists them; `notListed` counts the ones left out. */
export function listedGuideSets(
	sets: GuideSetsBasis,
): GuideSetsBasis & { notListed?: number } {
	const { used, available } = sets;
	const listed = {
		tree: listedSets(available.tree, used.tree),
		skills: listedSets(available.skills, used.skills),
		items: listedSets(available.items, used.items),
		config: listedSets(available.config, used.config),
	};
	const count = (lists: GuideSetsBasis["available"]) =>
		Object.values(lists).reduce((n, list) => n + list.length, 0);
	const notListed = count(available) - count(listed);
	return notListed > 0 ? { used, available: listed, notListed } : sets;
}
