/**
 * R-17t: the DPS stat both builds can use. R-17u: the weapon set each build's DPS is read in. Pure; the
 * readings come from the bridge (`weaponSetDps`, and `calc` with `sidebar`).
 */

import { pickDpsStat } from "./rows.ts";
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
	/** The stats whose value is not finite. */
	infinite: readonly SidebarDpsStat[];
};

/** One weapon set the build's main skill can use. */
export type DpsSetReading = DpsLines & {
	set: 1 | 2 | 3;
	sidebar: SidebarDps;
};

/** `saved` is the set PoB computes the build with; its reading is the first. */
export type WeaponSetDps = { saved: 1 | 2 | 3; sets: DpsSetReading[] };

/**
 * R-17t: the lines of the user's sidebar before the first one both builds can use, with why. Without `guide` (a
 * `.build` file) only the user's own values count. Full DPS the guide does not have is skipped only for another line.
 */
export function skippedDpsStats(
	user: DpsLines,
	guide: Pick<DpsLines, "countsFull" | "infinite"> | undefined,
): SkippedDpsStat[] {
	const lines: SidebarDpsStat[] = (
		["FullDPS", "CombinedDPS", "TotalDPS"] as const
	).filter((stat) => user.shown.includes(stat));
	if (user.average) lines.push("AverageDamage");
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
		if (stat !== "FullDPS" || !guide || guide.countsFull || !another) break;
		out.push({ stat, reason: "guide-has-none" });
	}
	return out;
}

/** `pickDpsStat` on the lines that are not skipped. */
export function usableDpsStat(
	user: DpsLines,
	skipped: readonly SkippedDpsStat[],
): DpsStat {
	const out = new Set<string>(skipped.map((s) => s.stat));
	return pickDpsStat(
		user.shown.filter((s) => !out.has(s)),
		user.average && !out.has("AverageDamage"),
	);
}

/**
 * The stat the weapon sets are compared by: the one of the user's saved set, or of the other set when the main skill
 * has no DPS line in the saved one (a bow skill saved with the mace out).
 */
export function dpsStatForSets(
	user: WeaponSetDps,
	guide: WeaponSetDps | undefined,
): DpsStat {
	const theirs = guide && {
		countsFull: guide.sets.some((s) => s.countsFull),
		infinite: (guide.sets[0]?.infinite ?? []).filter((stat) =>
			guide.sets.every((s) => s.infinite.includes(stat)),
		),
	};
	const savedFirst = [...user.sets].sort(
		(a, b) => Number(b.set === user.saved) - Number(a.set === user.saved),
	);
	for (const lines of savedFirst) {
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
