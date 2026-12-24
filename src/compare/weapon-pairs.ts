/**
 * R-08-weapon-pair (spec/R-08-weapon-pair.md): whether each weapon change of the measured set can be made
 * on its own, as PoB2 itself decides.
 */
import type { ItemsFacts } from "../diff/types.ts";
import { rawItemText } from "../diff/types.ts";
import {
	userSlotFor,
	type WeaponSetMapping,
	weaponSetSlots,
} from "../diff/weaponsets.ts";
import type { EngineHost } from "../engine/host.ts";
import { movesWeaponSet1 } from "./rows.ts";
import type { Row } from "./types.ts";

export type WeaponPairCheck = {
	/** The guide's main hand and off-hand slots of the measured set. */
	guideSlots: readonly [string, string];
	/** Both hands move together anyway (R-08-swap, R-33e): no weapon change of the set is on its own. */
	wholeSet: boolean;
	/** The guide's main hand fits next to the user's off-hand (or there is none). */
	mainAlone: boolean;
	/** The guide's off-hand fits next to the user's main hand (or there is none). */
	offAlone: boolean;
	/** The guide's own pair fits on the user's build. */
	pair: boolean;
	/** The keystones that would make a refused guide pair fit; empty when none would. */
	needs: readonly string[];
};

type PairsReply = { pairs: { fits: boolean; needs: string[] }[] };

/** The guide weapon set that is measured, or null when none is (R-33b, R-33e). */
function measuredGuideSet(
	mapping: WeaponSetMapping,
	mainSkillInSet3: boolean,
	guideActiveSet: 1 | 2,
): 1 | 2 | 3 | null {
	if (mainSkillInSet3)
		return mapping === "identity" || mapping === "swapped" ? 3 : null;
	if (mapping === "swapped") return guideActiveSet;
	return movesWeaponSet1(mapping) ? null : 1;
}

function weaponSetOf(slot: string): 1 | 2 | 3 {
	if (slot.endsWith(" Set 3")) return 3;
	return slot.endsWith(" Swap") ? 2 : 1;
}

export async function readWeaponPairs(
	engine: EngineHost,
	buildId: number,
	guide: ItemsFacts,
	user: ItemsFacts,
	mapping: WeaponSetMapping,
	mainSkillInSet3: boolean,
	guideActiveSet: 1 | 2,
): Promise<WeaponPairCheck | undefined> {
	const measured = measuredGuideSet(mapping, mainSkillInSet3, guideActiveSet);
	if (measured === null) return undefined;
	const [guideMain, guideOff] = weaponSetSlots(measured);
	const [userMain, userOff] = [guideMain, guideOff].map((s) =>
		userSlotFor(s, mapping),
	) as [string, string];
	const text = (items: ItemsFacts, slot: string): string | false => {
		const item = items.slots.find((s) => s.slot === slot)?.item;
		return item ? rawItemText(item) : false;
	};
	const set = weaponSetOf(userMain);
	const { pairs } = await engine.call<PairsReply>("weaponPairs", {
		buildId,
		pairs: [
			{ set, main: text(guide, guideMain), off: text(user, userOff) },
			{ set, main: text(user, userMain), off: text(guide, guideOff) },
			{ set, main: text(guide, guideMain), off: text(guide, guideOff) },
		],
	});
	const [mainAlone, offAlone, pair] = pairs;
	if (!mainAlone || !offAlone || !pair)
		throw new Error("weaponPairs did not answer the three pairs");
	return {
		guideSlots: [guideMain, guideOff],
		wholeSet: mainSkillInSet3 || mapping === "swapped",
		mainAlone: mainAlone.fits,
		offAlone: offAlone.fits,
		pair: pair.fits,
		needs: pair.needs,
	};
}

/** True when the guide weapon of `slot` cannot be put on alone: it is measured with its pair, or not at all. */
export function needsWeaponPair(slot: string, check: WeaponPairCheck): boolean {
	const [main, off] = check.guideSlots;
	if (slot !== main && slot !== off) return false;
	if (check.pair) return !check.mainAlone || !check.offAlone;
	return slot === main ? !check.mainAlone : !check.offAlone;
}

/**
 * The Compare rows of such weapons describe another change (half of the pair, or a pair PoB2 refuses). Under a
 * whole-set swap the rows stay: they are listed as `swap-slot`, never ranked (R-08-swap, R-33b).
 */
export function dropPairedWeaponRows(
	rows: readonly Row[],
	check: WeaponPairCheck | undefined,
): Row[] {
	if (!check || check.wholeSet) return [...rows];
	return rows.filter(
		(r) =>
			!r.key.startsWith("slot:") ||
			!needsWeaponPair(r.key.slice("slot:".length), check),
	);
}
