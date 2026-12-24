/**
 * R-08-jewel-place: a guide jewel whose socket the user has not allocated, measured where the user could
 * put it. PoB2's Compare tab tries every socket of the tree and allocates it for free ("best socket").
 */
import type { ItemsFacts, JewelFact } from "../diff/types.ts";
import { rawItemText } from "../diff/types.ts";
import type { EngineHost } from "../engine/host.ts";
import { cleanText } from "../util/text.ts";
import type { ClassifiedUnit, DpsStat, JewelPlace, Row } from "./types.ts";

type InsideJewel = { nodeId: number; text: string };

/** One socket as measured by the engine; `points` is 0 for a socket the user has. */
type PlaceResult = {
	nodeId: number;
	points: number;
	path: number[];
	replaces?: string;
	dps?: number;
	dpsPct?: number;
	ehp: number;
	ehpPct: number;
};

/** What the requirement check needs to put the jewel in the same place. */
export type JewelPlacement = JewelPlace & {
	path: number[];
	inside: InsideJewel[];
};

const BEST_SOCKET = " (best socket)";
const asArray = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** The larger change decides, as in R-11-verdict. */
const isGain = (p: PlaceResult): boolean => {
	const dps = p.dpsPct ?? 0;
	return (Math.abs(dps) > Math.abs(p.ehpPct) ? dps : p.ehpPct) > 0;
};

/** Highest DPS % + EHP %, then the lowest socket id (the engine lists them by id). */
export function bestPlace(
	places: readonly PlaceResult[],
): PlaceResult | undefined {
	const score = (p: PlaceResult) => (p.dpsPct ?? 0) + p.ehpPct;
	return places.reduce<PlaceResult | undefined>(
		(best, p) => (best === undefined || score(p) > score(best) ? p : best),
		undefined,
	);
}

/** A socket the user has, unless that is no gain and the nearest new one is. */
export function choosePlace(
	own: readonly PlaceResult[],
	reach: readonly PlaceResult[],
): PlaceResult | undefined {
	const here = bestPlace(own);
	if (here && isGain(here)) return here;
	const there = bestPlace(reach);
	return there && (isGain(there) || !here) ? there : here;
}

const plural = (n: number, one: string): string =>
	`${n} ${n === 1 ? one : `${one}s`}`;

/** Where the jewel goes, in the row's own words. */
export function placeText(place: JewelPlace): string {
	if (place.points > 0)
		return `${plural(place.points, "point")} to a new socket`;
	return place.replaces ? `replaces ${place.replaces}` : "in your empty socket";
}

export type PlaceInput = {
	engine: EngineHost;
	userId: number;
	dpsStat: DpsStat;
	rows: Row[];
	/** The guide's items where they are compared on the user's build. */
	guideItems: ItemsFacts;
	userItems: ItemsFacts;
	/** Runs the EHP reading in the weapon set the EHP rows use. */
	ehpContext: (<T>(fn: () => Promise<T>) => Promise<T>) | undefined;
};

type Ask = { id: string; text: string; inside: InsideJewel[] };

async function measurePlaces(
	{ engine, userId, dpsStat, ehpContext }: PlaceInput,
	asks: readonly Ask[],
	reach: boolean,
): Promise<Map<string, PlaceResult[]>> {
	if (asks.length === 0) return new Map();
	const read = async (stat: string) => {
		const r = await engine.call<{ jewels: unknown }>("jewelPlaces", {
			buildId: userId,
			stat,
			jewels: asks.map((a) => ({ ...a, reach })),
		});
		return new Map(
			asArray<{ id: string; places: unknown }>(r.jewels).map((j) => [
				j.id,
				asArray<PlaceResult>(j.places),
			]),
		);
	};
	const saved = await read(dpsStat);
	if (!ehpContext) return saved;
	const ehp = await ehpContext(() => read("none"));
	return new Map(
		[...saved].map(([id, places]) => [
			id,
			places.flatMap((p) => {
				const e = ehp.get(id)?.find((x) => x.nodeId === p.nodeId);
				return e ? [{ ...p, ehp: e.ehp, ehpPct: e.ehpPct }] : [];
			}),
		]),
	);
}

const insideOf = (jewel: JewelFact, guideItems: ItemsFacts): InsideJewel[] =>
	(jewel.grantedSockets ?? []).flatMap((nodeId) => {
		const item = guideItems.jewels.find((j) => j.nodeId === nodeId)?.item;
		return item ? [{ nodeId, text: rawItemText(item) }] : [];
	});

const jewelPlaceOf = ({
	nodeId,
	points,
	replaces,
}: PlaceResult): JewelPlace => ({
	nodeId,
	points,
	...(replaces ? { replaces: cleanText(replaces) } : {}),
});

function placedRow(row: Row, p: PlaceResult, inside: number): Row {
	const place = jewelPlaceOf(p);
	const withJewels =
		inside > 0 ? ` with ${plural(inside, "jewel")} in its sockets` : "";
	const { ambiguous: _, ...rest } = row;
	return {
		...rest,
		name: `${row.name.replace(BEST_SOCKET, "")}${withJewels} (${placeText(place)})`,
		dps: p.dps ?? 0,
		dpsPercent: p.dpsPct ?? 0,
		ehp: p.ehp,
		ehpPercent: p.ehpPct,
		zero: (p.dps ?? 0) === 0 && p.ehp === 0,
		place,
	};
}

/**
 * The rows with every "best socket" jewel measured where the user could put it, and where that is. A jewel
 * that does nothing in any socket keeps its zero row, unless it holds other jewels (Voices).
 */
export async function placeJewelRows(
	input: PlaceInput,
): Promise<{ rows: Row[]; places: Map<string, JewelPlacement> }> {
	const { rows, guideItems, userItems } = input;
	const places = new Map<string, JewelPlacement>();
	const allocated = new Set((userItems.sockets ?? []).map((s) => s.nodeId));
	const asks: Ask[] = [];
	for (const row of rows) {
		if (!row.key.startsWith("jewel:")) continue;
		const nodeId = Number(row.key.slice("jewel:".length));
		const jewel = guideItems.jewels.find((j) => j.nodeId === nodeId);
		if (!jewel || allocated.has(nodeId)) continue;
		const inside = insideOf(jewel, guideItems);
		if (row.zero && inside.length === 0) continue;
		asks.push({ id: row.key, text: rawItemText(jewel.item), inside });
	}
	const own = await measurePlaces(input, asks, false);
	const reach = await measurePlaces(
		input,
		asks.filter((a) => {
			const here = bestPlace(own.get(a.id) ?? []);
			return !here || !isGain(here);
		}),
		true,
	);
	const placed = new Map<string, Row>();
	for (const a of asks) {
		const p = choosePlace(own.get(a.id) ?? [], reach.get(a.id) ?? []);
		const row = rows.find((r) => r.key === a.id);
		if (!p || !row) continue;
		placed.set(a.id, placedRow(row, p, a.inside.length));
		places.set(a.id, {
			...jewelPlaceOf(p),
			path: asArray<number>(p.path),
			inside: a.inside,
		});
	}
	return {
		rows: rows
			// Compare could not tell same-named jewels apart: each now has its own number.
			.filter((r) => !r.ambiguousKeys?.every((k) => placed.has(k)))
			.map((r) => placed.get(r.key) ?? r),
		places,
	};
}

/** Each jewel unit with the place its row was measured in. */
export function withPlaces(
	units: ClassifiedUnit[],
	rows: readonly Row[],
): ClassifiedUnit[] {
	const places = new Map(rows.map((r) => [r.key, r.place]));
	return units.map((u) => {
		if (u.kind !== "jewel" || u.measuredBy !== "compare") return u;
		const place = places.get(u.rowKeys[0] ?? "");
		return place ? { ...u, place } : u;
	});
}
