/**
 * R-08-charm-place: a guide charm the user has no slot left for, measured in place of each charm of the user's
 * that counts. Its number is that of the best place, chosen as a jewel's is (R-08-jewel-place).
 */
import type { PresetConfig } from "../config/presets.ts";
import type { ConfigValue } from "../diff/config-types.ts";
import type { DiffUnit } from "../diff/index.ts";
import type { ItemUnit } from "../diff/items.ts";
import { type ItemFact, rawItemText } from "../diff/types.ts";
import { cleanText } from "../util/text.ts";
import { bestPlace } from "./jewel-places.ts";
import { type OpenMutations, orLost } from "./loop-recovery.ts";
import { isUnique } from "./partial-guide.ts";
import type {
	CharmPlace,
	ClassifiedUnit,
	DpsStat,
	FailedChange,
	LoopItemRequest,
	LoopResult,
	Row,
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

/** The conditions the profile has ticked for the user only because of the charm in a slot, by slot. */
export type TickedByCharm = ReadonlyMap<string, string[]>;

/**
 * Reads `ticked` (config key -> value, by the rules of R-09) again with a guide charm in place of each unique one a
 * left-over charm is tried in: what is no longer there came from the charm alone. Only uniques give one.
 */
export async function tickedByCharm(
	units: readonly DiffUnit[],
	worn: (slot: string) => ItemFact | null,
	ticked: PresetConfig,
	read: () => Promise<PresetConfig>,
	mutations: OpenMutations,
): Promise<TickedByCharm> {
	const out = new Map<string, string[]>();
	// Every left-over charm is tried in the same slots, and none gives what a charm it is not paired with gives.
	const left = units.find((u): u is ItemUnit => u.kind === "item" && !!u.tryIn);
	if (!left?.guide) return out;
	const text = rawItemText(left.guide);
	for (const slot of left.tryIn ?? []) {
		if (!isUnique(worn(slot))) continue;
		const without = await orLost(mutations, () =>
			mutations.during({ kind: "itemEquip", slot, text }, read),
		);
		const lost = Object.keys(ticked).filter((k) => without && !(k in without));
		// A charm the engine failed to read the build without may be one of them: another goes first.
		if (!without || lost.length > 0) out.set(slot, lost);
	}
	return out;
}

/** True when `row` measures the player without the condition, and both figures read 0.0 %. */
const isWorthNothing = (
	row: Row | undefined,
	guideValue: ConfigValue | undefined,
	dpsStat: DpsStat,
): boolean =>
	row !== undefined &&
	dpsStat !== "none" &&
	!row.ambiguous &&
	// With another value in the guide the row measures that value, not the player without the condition.
	(guideValue === undefined || guideValue === false) &&
	[row.dpsPercent, row.ehpPercent].every((n) => Number(n.toFixed(1)) === 0);

/**
 * `ticked` without the charms whose conditions do nothing for the player by the report's own `config:` rows: they
 * are places like the others. A charm that could not be checked (no condition listed) stays.
 */
export function withoutWorthless(
	ticked: TickedByCharm,
	rows: readonly Row[],
	guideConfig: PresetConfig,
	dpsStat: DpsStat,
): TickedByCharm {
	const byKey = new Map(rows.map((r) => [r.key, r]));
	return new Map(
		[...ticked].filter(
			([, keys]) =>
				keys.length === 0 ||
				!keys.every((k) =>
					isWorthNothing(byKey.get(`config:${k}`), guideConfig[k], dpsStat),
				),
		),
	);
}

/**
 * The charm where it does best, in place of `worn(slot)`; undefined when no try has a number. A slot in `ticked` is
 * left for when there is no other: its number leaves out what the player loses there.
 */
export function placeCharm(
	unit: ItemUnit,
	results: ReadonlyMap<string, LoopResult>,
	worn: (slot: string) => ItemFact | null,
	ticked: TickedByCharm = new Map(),
): { unit: ItemUnit & { place: CharmPlace }; result: LoopResult } | undefined {
	const tried = charmTries(unit).flatMap(({ id, slot }) => {
		const result = results.get(id);
		const user = worn(slot);
		return result && user ? [{ ...result, slot, user, result }] : [];
	});
	const whole = tried.filter((t) => !ticked.has(t.slot));
	const best = bestPlace(whole.length > 0 ? whole : tried);
	if (!best) return undefined;
	const { slot: guideSlot, unplaced: _, tryIn: __, ...rest } = unit;
	const { slot, user, result } = best;
	const loses = ticked.get(slot);
	return {
		unit: {
			...rest,
			slot,
			...(guideSlot === slot ? {} : { guideSlot }),
			user,
			sameName: user.name === unit.guide?.name,
			place: {
				slot,
				replaces: cleanText(user.name),
				...(loses?.length ? { loses } : {}),
			},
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
