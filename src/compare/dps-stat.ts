/**
 * R-17t: the DPS stat both builds can use. Pure; the readings come from the bridge (`weaponSetDps`, and `calc`
 * with `sidebar`).
 */

import type { SidebarDps, SidebarDpsStat } from "./sidebar-stat.ts";
import type { SkippedDpsStat } from "./types.ts";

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
