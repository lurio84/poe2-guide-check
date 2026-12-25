/** R-07 diff engine entry point: facts from the engine, units computed in Node. */
import type { EngineHost } from "../engine/host.ts";
import { type AnointUnit, diffAnoints } from "./anoints.ts";
import { type ConfigDiffUnit, diffConfig } from "./config.ts";
import { diffItems, type ItemDiffUnit } from "./items.ts";
import {
	type GuidePlacement,
	placedItems,
	withGuidePlaces,
} from "./placement.ts";
import { diffSkills, type SkillDiffUnit } from "./skills.ts";
import { diffTree, type TreeDiffUnit } from "./tree.ts";
import type { BuildFacts } from "./types.ts";
import {
	diffWeaponSets,
	isThreeSetComparison,
	userFlagsFor,
	type WeaponSetDiffUnit,
	type WeaponSetMapping,
	weaponSetMapping,
} from "./weaponsets.ts";

export { diffWeaponSets, weaponSetMapping };

export type DiffUnit =
	| TreeDiffUnit
	| ItemDiffUnit
	| AnointUnit
	| SkillDiffUnit
	| ConfigDiffUnit
	| WeaponSetDiffUnit;

export type BuildDiff = {
	guide: BuildFacts;
	user: BuildFacts;
	/** How the user's weapon sets map to the guide's ("swapped": the other way round; R-33 adds three-set ones). */
	weaponSetMapping: WeaponSetMapping;
	units: DiffUnit[];
};

/** Reads one open build's facts (the host switches builds as needed). */
export function readFacts(
	host: EngineHost,
	buildId: number,
): Promise<BuildFacts> {
	return host.call<BuildFacts>("facts", { buildId });
}

/**
 * Pure: every R-07 unit between two builds, in the order the contracts fix. `mapping` is the one the
 * caller already chose (R-07b reads more than the facts); by default it is computed from the facts.
 * `placement` (`placeGuideItems`) says where each guide charm and jewel is compared; without it they
 * are compared slot by slot. The report always passes it: it needs the charms PoB counts when measuring.
 */
export function diffFacts(
	guide: BuildFacts,
	user: BuildFacts,
	mapping?: WeaponSetMapping,
	placement?: GuidePlacement,
): DiffUnit[] {
	return diffFactsWithMapping(guide, user, mapping, placement).units;
}

function diffFactsWithMapping(
	guide: BuildFacts,
	user: BuildFacts,
	mapping: WeaponSetMapping = weaponSetMapping(guide, user),
	placement: GuidePlacement = { slots: [], sockets: [] },
): { weaponSetMapping: WeaponSetMapping; units: DiffUnit[] } {
	const threeSets = isThreeSetComparison(guide, user);
	return {
		weaponSetMapping: mapping,
		units: [
			...diffTree(guide.tree, user.tree, mapping),
			...withGuidePlaces(
				diffItems(
					placedItems(guide.items, placement),
					user.items,
					mapping,
					threeSets,
				),
				guide.items,
				placement,
			),
			...diffAnoints(guide.items, user.items, user.tree, mapping, threeSets),
			...diffSkills(
				guide.skills,
				user.skills,
				userFlagsFor(mapping, threeSets),
			),
			...diffConfig(guide.config, user.config),
			...diffWeaponSets(guide, user, mapping),
		],
	};
}

export async function diffBuilds(
	host: EngineHost,
	guideBuildId: number,
	userBuildId: number,
): Promise<BuildDiff> {
	const guide = await readFacts(host, guideBuildId);
	const user = await readFacts(host, userBuildId);
	return { guide, user, ...diffFactsWithMapping(guide, user) };
}
