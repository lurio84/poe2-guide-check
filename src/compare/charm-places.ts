/**
 * R-08-charm-place: a guide charm the user has no slot left for, measured in place of each charm of the user's
 * that counts. Its number is that of the best place, chosen as a jewel's is (R-08-jewel-place).
 */
import type { ItemUnit } from "../diff/items.ts";
import { type ItemFact, rawItemText } from "../diff/types.ts";
import { cleanText } from "../util/text.ts";
import { bestPlace } from "./jewel-places.ts";
import type {
	CharmPlace,
	ClassifiedUnit,
	FailedChange,
	LoopItemRequest,
	LoopResult,
} from "./types.ts";

const tryId = (guideSlot: string, slot: string): string =>
	`charm:${guideSlot} in ${slot}`;

/** The guide's slot of the charm a loop request tries; undefined for any other request. */
const triedCharm = (id: string): string | undefined =>
	/^charm:(.+) in .+$/.exec(id)?.[1];

export const isCharmTry = ({ id }: { id: string }): boolean =>
	triedCharm(id) !== undefined;

/** One loop request per slot of `unit.tryIn`. */
export function charmTries({
	guide,
	slot,
	tryIn = [],
}: ItemUnit): LoopItemRequest[] {
	if (!guide) return [];
	return tryIn.map((at) => ({
		id: tryId(slot, at),
		kind: "item",
		slot: at,
		guideText: rawItemText(guide),
	}));
}

/** The charm where it does best, in place of `worn(slot)`; undefined when no try has a number. */
export function placeCharm(
	unit: ItemUnit,
	results: ReadonlyMap<string, LoopResult>,
	worn: (slot: string) => ItemFact | null,
): { unit: ItemUnit & { place: CharmPlace }; result: LoopResult } | undefined {
	const tried = charmTries(unit).flatMap(({ id, slot }) => {
		const result = results.get(id);
		const user = worn(slot);
		return result && user ? [{ ...result, slot, user, result }] : [];
	});
	const best = bestPlace(tried);
	if (!best) return undefined;
	const { slot: guideSlot, unplaced: _, tryIn: __, ...rest } = unit;
	const { slot, user, result } = best;
	return {
		unit: {
			...rest,
			slot,
			...(guideSlot === slot ? {} : { guideSlot }),
			user,
			sameName: user.name === unit.guide?.name,
			place: { slot, replaces: cleanText(user.name) },
		},
		result,
	};
}

/**
 * The failed changes as the report counts them: a charm is one change, whatever slots it was tried in, and it has
 * its number when one of the tries worked. The tries that are not one more change are marked, not left out.
 */
export function countCharmsOnce(
	failed: readonly FailedChange[],
	units: readonly ClassifiedUnit[],
): FailedChange[] {
	const counted = new Set(
		units.flatMap((u) =>
			u.kind === "item" && u.place ? [u.guideSlot ?? u.slot] : [],
		),
	);
	return failed.map((f) => {
		const charm = triedCharm(f.id);
		if (charm === undefined) return f;
		if (counted.has(charm)) return { ...f, oneTry: true };
		counted.add(charm);
		return f;
	});
}
