import { placeText } from "../compare/jewel-places.ts";
import type {
	ClassifiedUnit,
	CompareReport,
	JewelPlace,
} from "../compare/types.ts";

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

/** R-08-charm-place: the row of a charm measured in place of another says so as a placed jewel's row does. */
export function placedCharmName(u: ClassifiedUnit): string | undefined {
	if (u.kind !== "item" || !u.place || !u.guide) return undefined;
	const from = u.guideSlot ? ` (guide: ${u.guideSlot})` : "";
	return `${u.guide.name}, ${u.slot}${from} (${placeText(u.place)})`;
}

type JewelUnit = Extract<ClassifiedUnit, { kind: "jewel" }>;

/** R-11-placed-jewel: the player's jewel whose place the guide's takes, by name; undefined when it takes none. */
export const replacedJewel = (u: JewelUnit): string | undefined =>
	u.user?.name ?? u.place?.replaces;

/**
 * The Checklist line's ending: where the jewel or charm was measured. A jewel's line already names the one replaced;
 * the socket is named because the player can have the guide's own one, with a jewel in it that both builds have.
 */
export function placeNote(u: ClassifiedUnit): string {
	if ((u.kind !== "jewel" && u.kind !== "item") || !u.place) return "";
	return u.kind === "jewel" && u.place.replaces
		? `; you don't have the guide's socket ${u.nodeId}, so it was tried in place of that jewel`
		: `; ${placeText(u.place)}`;
}

const NAMES_SHOWN = 3;

/**
 * R-11-placed-jewel: for the first Checklist line of each of the player's jewels that several guide jewels would
 * replace, that only one of them can. Not "same socket", as the cards say: these lines are listed under other sockets.
 */
export function sameJewelNotes(
	units: readonly ClassifiedUnit[],
	rows: CompareReport["rows"],
): Map<ClassifiedUnit, string> {
	// A jewel that is also part of a swap of several has its place on its row only.
	const rowPlace = new Map(rows.map((r) => [r.key, r.place]));
	const placeOf = (u: JewelUnit) =>
		u.place ?? rowPlace.get(`jewel:${u.nodeId}`);
	const takers = new Map<number, { unit: JewelUnit; name: string }[]>();
	for (const unit of units) {
		if (unit.kind !== "jewel" || !unit.guide) continue;
		const place = placeOf(unit);
		if (!(unit.user?.name ?? place?.replaces)) continue;
		const at = place?.nodeId ?? unit.nodeId;
		const list = takers.get(at) ?? [];
		list.push({ unit, name: unit.guide.name });
		takers.set(at, list);
	}
	const out = new Map<ClassifiedUnit, string>();
	for (const all of takers.values()) {
		// The line of a swap of several has the figures of them together, where each has a socket: not the one to say it.
		const first = all.find(({ unit }) => !("setKey" in unit && unit.setKey));
		const others = all.filter((t) => t !== first);
		if (!first || others.length === 0) continue;
		const n = others.length + 1;
		const names = others.map((o) => o.name);
		const shown = names.slice(0, NAMES_SHOWN);
		const last =
			names.length > NAMES_SHOWN
				? `${names.length - NAMES_SHOWN} more`
				: (shown.pop() as string);
		const listed = shown.length > 0 ? `${shown.join(", ")} and ${last}` : last;
		out.set(
			first.unit,
			`; the ${n === 2 ? "line" : "lines"} of ${listed} ${n === 2 ? "was" : "were"} tried in place of ${first.unit.place ? "that same jewel" : replacedJewel(first.unit)} too, and only one of the ${n === 2 ? "two" : n} fits there`,
		);
	}
	return out;
}
