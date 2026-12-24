/** R-37: warning when a build's main skill is flagged to deal no damage of one or more types. */
import type { MainSkill } from "../compare/types.ts";

type Side = "guide" | "user";
type Sources = {
	units: readonly {
		kind: string;
		slot?: string;
		guideSlot?: string;
		userSlot?: string;
		guide?: unknown;
		user?: unknown;
	}[];
	basis?: { ehpWeaponSet?: Record<Side, { saved: number }> };
};

function formatTypeList(types: readonly string[]): string {
	if (types.length === 1) return types[0] ?? "";
	if (types.length === 2) return `${types[0]} or ${types[1]}`;
	return `${types.slice(0, -1).join(", ")} or ${types.at(-1)}`;
}

/** The weapon set a slot belongs to; undefined for a slot worn in every set. */
function weaponSetOf(slot: string): number | undefined {
	if (!slot.startsWith("Weapon ")) return undefined;
	if (slot.endsWith(" Set 3")) return 3;
	return slot.endsWith(" Swap") ? 2 : 1;
}

/** The worn item with a "Deal no <type> Damage" mod for every flagged type; undefined when none of the differing items has them. */
function stoppingItem(
	types: readonly string[],
	side: Side,
	{ units, basis }: Sources,
): { name: string; slot: string; mod: string } | undefined {
	const activeSet = basis?.ehpWeaponSet?.[side].saved ?? 1;
	for (const u of units) {
		if (u.kind !== "item") continue;
		const item = u[side] as { name?: string; text?: string } | null | undefined;
		const slot = (side === "guide" ? u.guideSlot : u.userSlot) ?? u.slot;
		if (!item?.name || !item.text || !slot) continue;
		if ((weaponSetOf(slot) ?? activeSet) !== activeSet) continue;
		const found = item.text
			.split("\n")
			.map((l) => l.trim().replace(/^(\{[^}]*\})+/, ""))
			.filter((l) => /^Deal no \w+ Damage$/i.test(l));
		const stops = (t: string) =>
			found.some(
				(l) => l.toLowerCase() === `deal no ${t} damage`.toLowerCase(),
			);
		if (types.length > 0 && types.every(stops))
			return { name: item.name, slot, mod: found.join('", "') };
	}
	return undefined;
}

function buildLine(
	side: Side,
	types: readonly string[],
	sources: Sources | undefined,
): string {
	const list = formatTypeList(types);
	const who = side === "user" ? "Your" : "Guide's";
	const item = sources && stoppingItem(types, side, sources);
	if (item)
		return `${who} main skill deals no ${list} damage because of ${side === "user" ? "your" : "the guide's"} ${item.slot}, ${item.name} ("${item.mod}"): item mods and runes that add ${list} damage measure 0 % ${side === "user" ? "until you change it" : "for it"}.`;
	return `${who} main skill deals no ${list} damage (by the skill itself or a support such as Pure Brutality), so item mods and runes that add ${list} damage measure 0 % for it.`;
}

/**
 * R-37 warning line for the report header, JSON warnings, HTML attention banner, and MCP summary.
 * User side takes precedence; if only the guide has a non-empty `dealsNo` list, emits a matching
 * "Guide's main skill..." line. Returns `undefined` when neither side has any `DealNo*` flag.
 * With `sources`, an item that stops the damage is named.
 */
export function dealsNoWarning(
	mainSkill: {
		guide?: Pick<MainSkill, "dealsNo">;
		user?: Pick<MainSkill, "dealsNo">;
	},
	sources?: Sources,
): string | undefined {
	for (const side of ["user", "guide"] as const) {
		const types = mainSkill[side]?.dealsNo;
		if (types && types.length > 0) return buildLine(side, types, sources);
	}
	return undefined;
}
