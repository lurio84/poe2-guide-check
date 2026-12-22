/**
 * R-17p: the DPS stats as the ranked rows read them. The value is computed only in lua/bridge.lua
 * (`sidebarPowerValue`), which `calc` returns in `sidebar`; this side only reads it.
 */

import type { DpsStat } from "./types.ts";

export type SidebarDpsStat = Exclude<DpsStat, "none">;

export type SidebarDps = Record<SidebarDpsStat, number>;

/** The `sidebar` parameter of `calc`. */
export const SIDEBAR_DPS_STATS = [
	"FullDPS",
	"CombinedDPS",
	"TotalDPS",
	"AverageDamage",
] as const satisfies readonly SidebarDpsStat[];

/** Reads `calc`'s `sidebar`; throws when the bridge left a stat out (e.g. an older staged lua/). */
export function readSidebarDps(
	sidebar: Partial<Record<SidebarDpsStat, unknown>> | undefined,
): SidebarDps {
	const read = (stat: SidebarDpsStat): number => {
		const v = sidebar?.[stat];
		if (typeof v !== "number")
			throw new Error(`engine bridge returned no sidebar value for ${stat}`);
		return v;
	};
	return {
		FullDPS: read("FullDPS"),
		CombinedDPS: read("CombinedDPS"),
		TotalDPS: read("TotalDPS"),
		AverageDamage: read("AverageDamage"),
	};
}
