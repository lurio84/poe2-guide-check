/**
 * R-17p: a DPS stat read from a `calc` output the way the ranked rows read it. The rows go through
 * lua/bridge.lua `sidebarPowerValue`, which is PoB2's `data.powerStatList.GetFromOutput`
 * (Modules/Data.lua at fe64d19) plus one fallback. This is a line-for-line mirror of both, kept here
 * because the bridge exposes no method returning that value alone:
 * - FullDPS: when `SkillDPS` is empty or absent (no skill ticked "Include in Full DPS"), mainOutput.FullDPS
 *   is 0 but the sidebar shows CombinedDPS + Minion.CombinedDPS (bridge fallback); otherwise FullDPS as is.
 * - CombinedDPS, TotalDPS, AverageDamage: player value + the minion's (`Minion.<stat>`, 0 without a minion).
 */

export type SidebarDpsStat =
	| "FullDPS"
	| "CombinedDPS"
	| "TotalDPS"
	| "AverageDamage";

/** `calc` keys `sidebarDpsValue` needs (outputKey resolves the dotted minion keys; `SkillDPS` comes back as a list). */
export const SIDEBAR_DPS_KEYS = [
	"CombinedDPS",
	"FullDPS",
	"TotalDPS",
	"AverageDamage",
	"SkillDPS",
	"Minion.CombinedDPS",
	"Minion.TotalDPS",
	"Minion.AverageDamage",
] as const;

export type SidebarDpsOutput = Partial<
	Record<Exclude<(typeof SIDEBAR_DPS_KEYS)[number], "SkillDPS">, number | null>
> & { SkillDPS?: unknown };

const num = (v: number | null | undefined): number =>
	typeof v === "number" ? v : 0;

/** dkjson sends an empty Lua table as `{}`, a filled one as an array. */
function hasSkillDps(v: unknown): boolean {
	if (Array.isArray(v)) return v.length > 0;
	return typeof v === "object" && v !== null && Object.keys(v).length > 0;
}

export function sidebarDpsValue(
	out: SidebarDpsOutput,
	stat: SidebarDpsStat,
): number {
	if (stat === "FullDPS") {
		if (hasSkillDps(out.SkillDPS) && out.FullDPS !== undefined)
			return num(out.FullDPS);
		return num(out.CombinedDPS) + num(out["Minion.CombinedDPS"]);
	}
	return num(out[stat]) + num(out[`Minion.${stat}`]);
}
