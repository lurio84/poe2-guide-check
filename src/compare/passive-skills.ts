/**
 * R-08-usable item 8 (spec/R-08-usable.md): the skills a passive of the guide grants. PoB2 names the passive in the
 * group's `source` (`Tree:<node id>`, CalcSetup.lua) and Compare ranks the group like a gem anyone can socket, but the
 * player gets it only with that passive.
 */
import type { DiffUnit } from "../diff/index.ts";
import { indexGroups } from "../diff/skills.ts";
import type { SkillGroupFact } from "../diff/skills-types.ts";
import type { Locked } from "../diff/tree-connection.ts";
import type { BuildFacts } from "../diff/types.ts";
import type { Row, Usable } from "./types.ts";

export type PassiveSkill = {
	grantedBy: NonNullable<Usable["grantedBy"]>;
	/** Set when the player lacks the passive and nothing else in their build grants the skill. */
	locked?: Locked;
};

/** The skill PoB2 generated in a granted group (`gems[0]`); null in any other group, or when PoB2 does not know it. */
const grantedSkill = (group: SkillGroupFact): string | null =>
	group.source === null ? null : (group.gems[0]?.skillId ?? null);

/**
 * By `group:` row key, the guide's groups that a passive grants. A passive that is not in the guide's own tree (an item
 * allocates it) has no name here, and its group stays as it is.
 */
export function passiveSkills(
	guide: BuildFacts,
	user: BuildFacts,
): Map<string, PassiveSkill> {
	const passives = new Map(guide.tree.nodes.map((n) => [n.id, n]));
	const owned = new Set(user.skills.groups.map(grantedSkill));
	// With another option too: that difference has its own unit, with the number of the change (R-08-choice).
	const allocated = new Set(user.tree.nodes.map((n) => n.id));
	const out = new Map<string, PassiveSkill>();
	guide.skills.groups.forEach((group, i) => {
		const id = Number(/^Tree:(\d+)$/.exec(group.source ?? "")?.[1]);
		const passive = passives.get(id);
		const skill = grantedSkill(group);
		if (!passive?.name || skill === null) return;
		out.set(`group:${i + 1}`, {
			grantedBy: {
				item: passive.name,
				slot: passive.ascendancy ?? "",
				passive: id,
			},
			...(owned.has(skill) || allocated.has(id)
				? {}
				: { locked: { until: [passive.name] } }),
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
 * that the Checklist says why it has no number.
 */
export function withLockedSkills(
	units: readonly DiffUnit[],
	guideGroups: SkillGroupFact[],
	skills: ReadonlyMap<string, PassiveSkill>,
): DiffUnit[] {
	const locked = indexGroups(guideGroups).flatMap((g): DiffUnit[] => {
		const lock = skills.get(`group:${g.index + 1}`)?.locked;
		return lock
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
