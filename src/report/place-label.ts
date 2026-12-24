import { placeText } from "../compare/jewel-places.ts";
import type { JewelPlace } from "../compare/types.ts";

/** R-07: a charm's slot or a jewel's socket, naming the guide's own when it is another one. */

/** The user's slot; `guide <slot>` for a guide charm that has no place on the user's build. */
export function itemPlace(u: {
	slot: string;
	guideSlot?: string;
	unplaced?: string;
}): string {
	if (u.unplaced) return `guide ${u.slot}`;
	return u.guideSlot ? `${u.slot} / guide ${u.guideSlot}` : u.slot;
}

/** The socket's node id, without the word "socket" before it. */
export function jewelPlace(u: {
	nodeId: number;
	guideNodeId?: number;
}): string {
	return u.guideNodeId === undefined
		? String(u.nodeId)
		: `${u.nodeId} / guide socket ${u.guideNodeId}`;
}

/** R-08-jewel-place: the card of a jewel measured in another socket than the guide's names that place. */
export function placedJewel(
	place: JewelPlace | undefined,
): { label: string; user: string[] } | undefined {
	if (!place) return undefined;
	return {
		label: `Jewel (${placeText(place)})`,
		user: place.replaces ? [place.replaces] : [],
	};
}

/** The Checklist line's ending: where the jewel was measured. */
export const placeNote = (unit: { place?: JewelPlace }): string =>
	unit.place ? `; ${placeText(unit.place)}` : "";
