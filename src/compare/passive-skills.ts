/**
 * R-08-usable item 8 (spec/R-08-usable.md): the skills that only a passive of the guide grants. PoB2 names the passive
 * in the group's `source` (`Tree:<node id>`, CalcSetup.lua) and Compare ranks the group like a gem anyone can socket,
 * but the player gets it only with that passive. A passive can also grant an ordinary gem (`Target: Cadigan's Forge`:
 * Leylines...): that one is no concern of this file.
 */
import type { DiffUnit } from "../diff/index.ts";
import { indexGroups } from "../diff/skills.ts";
import type { SkillGroupFact } from "../diff/skills-types.ts";
import type { Locked } from "../diff/tree-connection.ts";
import type { BuildFacts } from "../diff/types.ts";
import type { Row, Usable } from "./types.ts";

export type PassiveSkill = {
	grantedBy: NonNullable<Usable["grantedBy"]>;
	/** Set when the player lacks the passive, or its option, and their build has the skill from nowhere else. */
	locked?: Locked;
};

/** The two jewels with which PoB2 gives a passive of another ascendancy (`GrantedAscendancyNode`, ModParser.lua). */
const FORBIDDEN_JEWEL = /matching modifiers? on Forbidden /i;

/** The skills of the pinned data that come from a passive and also from an item (spec: a wand base, The Covenant). */
const ALSO_FROM_ITEM: ReadonlySet<string> = new Set([
	"ExsanguinatePlayer",
	"LifeRemnantsPlayer",
]);

/** `only`, when the player's ascendancy is known and is not the passive's. */
function outOfReach(
	ascendancy: string | null,
	user: BuildFacts,
): Pick<Locked, "only"> {
	const own = user.tree.ascendClassName;
	return ascendancy === null ||
		["", "None", ascendancy].includes(own) ||
		user.items.jewels.some((j) => FORBIDDEN_JEWEL.test(j.item.text))
		? {}
		: { only: ascendancy };
}

/** The passives both builds have with another option: each is a unit with the number of the change (R-08-choice). */
const choiceNodes = (units: readonly DiffUnit[]): Set<number> =>
	new Set(units.flatMap((u) => (u.kind === "passive-choice" ? u.nodeId : [])));

/**
 * By `group:` row key, the guide's groups that a passive grants. A passive that is not in the guide's own tree (an item
 * allocates it) has no name here, and its group stays as it is.
 */
export function passiveSkills(
	guide: BuildFacts,
	user: BuildFacts,
	units: readonly DiffUnit[],
): Map<string, PassiveSkill> {
	const passives = new Map(guide.tree.nodes.map((n) => [n.id, n]));
	const owned = new Set(
		user.skills.groups.flatMap((g) =>
			g.gems.filter((x) => !x.support).map((x) => x.skillId),
		),
	);
	const allocated = new Set(user.tree.nodes.map((n) => n.id));
	const choices = choiceNodes(units);
	const out = new Map<string, PassiveSkill>();
	guide.skills.groups.forEach((group, i) => {
		const id = Number(/^Tree:(\d+)$/.exec(group.source ?? "")?.[1]);
		const passive = passives.get(id);
		const granted = group.gems[0];
		if (!passive?.name || !granted?.grantedOnly) return;
		const has =
			owned.has(granted.skillId) || (allocated.has(id) && !choices.has(id));
		out.set(`group:${i + 1}`, {
			grantedBy: {
				item: passive.name,
				slot: passive.ascendancy ?? "",
				passive: id,
			},
			...(has
				? {}
				: {
						locked: {
							until: [passive.name],
							...outOfReach(passive.ascendancy, user),
							...(ALSO_FROM_ITEM.has(granted.skillId ?? "")
								? { orItem: true as const }
								: {}),
						},
					}),
		});
	});
	return out;
}

/** The rows of those groups with `grantedBy`, and `locked` when the player cannot have the skill as they are. */
export const markPassiveSkills = (
	rows: readonly Row[],
	skills: ReadonlyMap<string, PassiveSkill>,
): Row[] => rows.map((r) => ({ ...r, ...skills.get(r.key) }));

/** The kinds that `diffFacts` lists after the skill groups. */
const AFTER_GROUPS: ReadonlySet<DiffUnit["kind"]> = new Set([
	"support",
	"gem-level",
	"config",
	"custom-mods",
	"weapon-set-node",
	"weapon-set-group",
]);

/**
 * R-07 gives no unit to a group that comes with a passive. A locked one gets it here, after the other skill groups, so
 * that the Checklist says why it has no number; not when the player has the passive with another option, whose unit is
 * there already.
 */
export function withLockedSkills(
	units: readonly DiffUnit[],
	guideGroups: SkillGroupFact[],
	skills: ReadonlyMap<string, PassiveSkill>,
): DiffUnit[] {
	const choices = choiceNodes(units);
	const locked = indexGroups(guideGroups).flatMap((g): DiffUnit[] => {
		const skill = skills.get(`group:${g.index + 1}`);
		const lock = skill?.locked;
		return lock && !choices.has(skill.grantedBy.passive as number)
			? [
					{
						kind: "skill-group",
						op: "add",
						key: g.key,
						name: g.name,
						occurrence: g.occurrence,
						guide: g.group,
						user: null,
						locked: lock,
					},
				]
			: [];
	});
	const at = units.findIndex((u) => AFTER_GROUPS.has(u.kind));
	return at === -1
		? [...units, ...locked]
		: [...units.slice(0, at), ...locked, ...units.slice(at)];
}
