/** R-17w: the main skill the player picks, and the notice that the saved one is not the guide's. Pure; the skills come from the bridge (`weaponSetDps`). */

import { ParseError } from "../parse.ts";
import type { WeaponSetDps } from "./dps-stat.ts";
import type { MainSkill, MainSkillNotice, PlayerSkill } from "./types.ts";

/** One entry of PoB's skill dropdowns, once per group and name. */
export type SelectableSkill = {
	group: number;
	/** 1-based, PoB's `mainActiveSkill`. */
	skill: number;
	name: string;
	/** Combined DPS with the minion's; absent when PoB has no finite number for this very skill. */
	dps?: number;
	/** A basic attack of the weapon, Thorns or an on-kill explosion. */
	basic: boolean;
	/** Linked to a support, used by hand and not disabled. */
	usable: boolean;
};

/** The name fits no skill of the player's, or several; the message lists them. */
export class MainSkillNameError extends ParseError {
	/** The names that can be given instead. */
	readonly names: string[];
	constructor(message: string, names: string[] = []) {
		super(message);
		this.name = "MainSkillNameError";
		this.names = names;
	}
}

/**
 * Without a number, a usable skill is the one the code is saved on (the second of its name in the gem) or does infinite
 * damage: first. The rest are the basic attack of the other weapon set, which PoB leaves uncomputed, and effects of
 * supports it reads as infinite (Living Bolt before PoB2 v0.28.1): last.
 */
const dpsOf = (s: SelectableSkill) =>
	s.dps ?? (s.usable ? Number.POSITIVE_INFINITY : 0);

/** The build's skills, each with its DPS in the better weapon set, most first. */
export function selectableSkills(dps: WeaponSetDps): SelectableSkill[] {
	const best = new Map<string, SelectableSkill>();
	for (const s of dps.sets.flatMap((set) => set.skills ?? [])) {
		const key = `${s.group}:${s.skill}`;
		const seen = best.get(key);
		if (!seen || dpsOf(s) > dpsOf(seen)) best.set(key, s);
	}
	return [...best.values()].sort(
		(a, b) =>
			(dpsOf(a) === dpsOf(b) ? 0 : dpsOf(b) - dpsOf(a)) ||
			a.group - b.group ||
			a.skill - b.skill,
	);
}

/** Case, a typographic apostrophe and outer spaces do not count. */
const plain = (name: string) => name.trim().replaceAll("’", "'").toLowerCase();

/** The skill `wanted` names: a whole name first, else the only name that begins so. `skills` is in `selectableSkills` order, which decides between groups. */
export function resolveMainSkill(
	skills: readonly SelectableSkill[],
	wanted: string,
): SelectableSkill {
	const name = plain(wanted);
	const exact = skills.find((s) => plain(s.name) === name);
	if (exact) return exact;
	const all = [...new Set(skills.map((s) => s.name))];
	const begin = skills.filter((s) => plain(s.name).startsWith(name));
	const names = [...new Set(begin.map((s) => s.name))];
	if (names.length > 1)
		throw new MainSkillNameError(
			`"${wanted}" fits several of your skills: ${names.join(", ")}. Give the full name.`,
			all,
		);
	if (begin[0]) return begin[0];
	throw new MainSkillNameError(
		`Your build has no skill named "${wanted}". Its skills: ${all.join(", ") || "(none)"}.`,
		all,
	);
}

export function playerSkills(
	skills: readonly SelectableSkill[],
	main: Pick<MainSkill, "group" | "gem">,
): PlayerSkill[] {
	return skills.map(({ group, skill, name }) => ({
		group,
		skill,
		name,
		...(group === main.group && name === main.gem
			? { main: true as const }
			: {}),
	}));
}

type Side = { gem: string; skills: readonly SelectableSkill[] };

/** Rule 4: the skill the guide's code is saved with, unless a usable one has more DPS there; none for a basic attack or a build without damage. */
function guideMainSkill(guide: Side): string | undefined {
	const best = guide.skills.find((s) => s.usable && !s.basic);
	const saved = guide.skills.find((s) => s.name === guide.gem);
	const main = best && (!saved || dpsOf(best) > dpsOf(saved)) ? best : saved;
	return main && !main.basic && dpsOf(main) > 0 ? main.name : undefined;
}

export function mainSkillNotice(
	guide: Side,
	user: Side,
): MainSkillNotice | undefined {
	const name = guideMainSkill(guide);
	if (name === undefined || name === user.gem) return undefined;
	const own = user.skills.find(
		(s) => s.name === name && s.usable && !s.basic && dpsOf(s) > 0,
	);
	if (!own) return undefined;
	// The player's saved one does over twice as much: they hardly play the guide's. A basic attack, or no number, says nothing.
	const saved = user.skills.find((s) => s.name === user.gem);
	if (saved?.dps && !saved.basic && dpsOf(own) < saved.dps / 2)
		return undefined;
	return {
		saved: user.gem,
		guide: name,
		...(guide.gem !== name ? { guideSaved: guide.gem } : {}),
	};
}
