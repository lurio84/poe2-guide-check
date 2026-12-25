/**
 * R-17t: the DPS stat both builds can use. R-17u: the weapon set each build's DPS is read in. Pure; the
 * readings come from the bridge (`weaponSetDps`, and `calc` with `sidebar`).
 */

import type { SelectableSkill } from "./main-skill-choice.ts";
import type { SidebarDps, SidebarDpsStat } from "./sidebar-stat.ts";
import type { DpsStat, SkippedDpsStat } from "./types.ts";

/** What one build's sidebar shows, as far as the choice of the stat needs it. */
export type DpsLines = {
	/** The FullDPS, CombinedDPS and TotalDPS lines shown. */
	shown: readonly string[];
	/** R-17n: the sidebar shows the average hit instead. */
	average: boolean;
	/** At least one skill counts in Full DPS (R-08-full-dps). */
	countsFull: boolean;
	/** The skills that count, by gem name, sorted; one that two skill groups count is there twice. */
	countedSkills?: readonly string[] | undefined;
	/** The stats whose value is not finite; they read 0 in `sidebar`. */
	infinite: readonly SidebarDpsStat[];
	sidebar: SidebarDps;
};

/** One weapon set the build's main skill can use. */
export type DpsSetReading = DpsLines & {
	set: 1 | 2 | 3;
	/** R-17w: the skills the main one can be picked from, in this set. */
	skills?: readonly SelectableSkill[];
};

/** `saved` is the set PoB computes the build with; its reading is the first. */
export type WeaponSetDps = { saved: 1 | 2 | 3; sets: DpsSetReading[] };

/**
 * The user's DPS lines in the order they are preferred. After Full DPS comes the main skill's Combined DPS even where
 * the sidebar hides it (PoB does when it equals another line, such as "Total DPS inc. Ignite"): Full DPS counts all of
 * that damage, so Hit DPS alone would not be the same thing.
 */
function dpsLines(user: DpsLines): SidebarDpsStat[] {
	const combined =
		user.shown.includes("CombinedDPS") ||
		(user.shown.includes("FullDPS") &&
			!user.average &&
			user.sidebar.CombinedDPS > 0);
	return [
		...(user.shown.includes("FullDPS") ? (["FullDPS"] as const) : []),
		...(combined ? (["CombinedDPS"] as const) : []),
		...(user.shown.includes("TotalDPS") ? (["TotalDPS"] as const) : []),
		...(user.average ? (["AverageDamage"] as const) : []),
	];
}

type FullDpsSide = Pick<DpsLines, "countsFull" | "countedSkills">;

/** R-17t: why Full DPS is not the same thing in both builds; undefined when it is. */
export function fullDpsMismatch(
	user: FullDpsSide,
	guide: FullDpsSide,
): "guide-has-none" | "other-skills" | undefined {
	if (!guide.countsFull) return "guide-has-none";
	const list = (side: FullDpsSide) => JSON.stringify(side.countedSkills ?? []);
	return list(user) === list(guide) ? undefined : "other-skills";
}

/**
 * R-17t: the lines of the user's sidebar before the first one both builds can use, with why. Without `guide` (a
 * `.build` file) only the user's own values count. Full DPS is skipped when the two do not count the same skills in
 * it and there is another line.
 */
export function skippedDpsStats(
	user: DpsLines,
	guide: (FullDpsSide & Pick<DpsLines, "infinite">) | undefined,
): SkippedDpsStat[] {
	const lines = dpsLines(user);
	const infinite = (stat: SidebarDpsStat): SkippedDpsStat | undefined => {
		const inGuide = guide?.infinite.includes(stat) === true;
		const inUser = user.infinite.includes(stat);
		if (!inGuide && !inUser) return undefined;
		return {
			stat,
			reason: "infinite",
			...(inGuide ? { guide: true as const } : {}),
			...(inUser ? { user: true as const } : {}),
		};
	};
	const out: SkippedDpsStat[] = [];
	for (const [i, stat] of lines.entries()) {
		const skip = infinite(stat);
		if (skip) {
			out.push(skip);
			continue;
		}
		const another = lines.slice(i + 1).some((s) => !infinite(s));
		if (stat !== "FullDPS" || !guide || !another) break;
		const reason = fullDpsMismatch(user, guide);
		if (!reason) break;
		out.push({ stat, reason });
	}
	return out;
}

/** The first line that is not skipped. */
export function usableDpsStat(
	user: DpsLines,
	skipped: readonly SkippedDpsStat[],
): DpsStat {
	const out = new Set(skipped.map((s) => s.stat));
	return dpsLines(user).find((stat) => !out.has(stat)) ?? "none";
}

/**
 * The stat the weapon sets are compared by: the one of the user's saved set, or of the other set when the main skill
 * has no DPS line in the saved one (a bow skill saved with the mace out).
 */
export function dpsStatForSets(
	user: WeaponSetDps,
	guide: WeaponSetDps | undefined,
): DpsStat {
	const counting = guide?.sets.filter((s) => s.countsFull) ?? [];
	const infinite = (guide?.sets[0]?.infinite ?? []).filter((stat) =>
		guide?.sets.every((s) => s.infinite.includes(stat)),
	);
	const savedFirst = [...user.sets].sort(
		(a, b) => Number(b.set === user.saved) - Number(a.set === user.saved),
	);
	for (const lines of savedFirst) {
		// The guide's set that counts the user's skills, if there is one.
		const full =
			counting.find((s) => !fullDpsMismatch(lines, s)) ?? counting[0];
		const theirs = guide && {
			countsFull: full !== undefined,
			countedSkills: full?.countedSkills,
			infinite,
		};
		const stat = usableDpsStat(lines, skippedDpsStats(lines, theirs));
		if (stat !== "none") return stat;
	}
	return "none";
}

/** R-17u: the set where `stat` is higher; a tie (relative difference ≤ 1e-9) keeps the saved set. */
export function pickDpsWeaponSet(r: WeaponSetDps, stat: DpsStat): 1 | 2 | 3 {
	if (stat === "none") return r.saved;
	const dps = (s: DpsSetReading | undefined) =>
		s === undefined || s.infinite.includes(stat) ? 0 : s.sidebar[stat];
	const saved = dps(r.sets.find((s) => s.set === r.saved));
	const other = r.sets.find((s) => s.set !== r.saved);
	return other && dps(other) - saved > 1e-9 * dps(other) ? other.set : r.saved;
}
