/** R-37: warning when a build's main skill is flagged to deal no damage of one or more types. */
import type { MainSkill } from "../compare/types.ts";

function formatTypeList(types: readonly string[]): string {
	if (types.length === 1) return types[0] ?? "";
	if (types.length === 2) return `${types[0]} or ${types[1]}`;
	return `${types.slice(0, -1).join(", ")} or ${types.at(-1)}`;
}

function buildLine(prefix: string, types: readonly string[]): string {
	const list = formatTypeList(types);
	return `${prefix} deals no ${list} damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add ${list} damage measure 0 % for it.`;
}

/**
 * R-37 warning line for the report header, JSON warnings, HTML attention banner, and MCP summary.
 * User side takes precedence; if only the guide has a non-empty `dealsNo` list, emits a matching
 * "Guide's main skill..." line. Returns `undefined` when neither side has any `DealNo*` flag.
 */
export function dealsNoWarning(mainSkill: {
	guide?: Pick<MainSkill, "dealsNo">;
	user?: Pick<MainSkill, "dealsNo">;
}): string | undefined {
	const user = mainSkill.user?.dealsNo;
	if (user && user.length > 0) {
		return buildLine("Your main skill", user);
	}
	const guide = mainSkill.guide?.dealsNo;
	if (guide && guide.length > 0) {
		return buildLine("Guide's main skill", guide);
	}
	return undefined;
}
