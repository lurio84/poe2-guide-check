/**
 * R-08-jewel-place: a guide jewel whose socket the user has not allocated, measured where the user could
 * put it. PoB2's Compare tab tries every socket of the tree and allocates it for free ("best socket").
 */
import type { ItemFact, ItemsFacts, JewelFact } from "../diff/types.ts";
import { rawItemText } from "../diff/types.ts";
import type { EngineHost } from "../engine/host.ts";
import { cleanText } from "../util/text.ts";
import {
	measureLoop,
	type OpenMutations,
	type RunChanges,
} from "./loop-recovery.ts";
import { INFINITE_DPS, swapFlags } from "./rows.ts";
import type {
	CharmPlace,
	ClassifiedUnit,
	DpsStat,
	JewelPlace,
	KeyedRow,
	ResistLoss,
	Row,
} from "./types.ts";

type InsideJewel = { nodeId: number; text: string };

/** One socket as measured by the engine; `points` is 0 for a socket the user has. */
type PlaceResult = {
	nodeId: number;
	points: number;
	path: number[];
	replaces?: string;
	/** R-08-kept-passives: how many of the user's passives go with the jewel in the socket. */
	lostPassives?: number;
	/** R-08-weapon-pair, R-08-granted: what else the swap in this socket does. */
	offHandNeeds?: string;
	mainSkillChange?: KeyedRow["mainSkillChange"];
	/** Null: infinite in this socket (R-17t; the bridge's JSON has no infinity). */
	dps?: number | null;
	dpsPct?: number | null;
	ehp: number;
	ehpPct: number;
	resist?: ResistLoss;
};

/** What the requirement check needs to put the jewel in the same place. */
export type JewelPlacement = JewelPlace & {
	path: number[];
	inside: InsideJewel[];
	/** The user's jewel there takes passives with it, so the change is more than another item in the socket. */
	takesPassives?: true;
	resist?: ResistLoss;
};

/** R-08-kept-passives: From Nothing's and Split Personality's lines. */
const KEEPS_PASSIVES_RE =
	/without\s+being\s+connected\s+to\s+your\s+tree|can\s+allocate\s+passives?(?:\s+skills)?\s+from\s+the\s+\w+'s\s+starting\s+point/i;

/** The jewel may keep passives allocated that no path reaches. */
export const keepsPassives = (item: ItemFact): boolean =>
	KEEPS_PASSIVES_RE.test(rawItemText(item));

/** The user's sockets whose jewel may keep passives allocated. */
const keeperSockets = (userItems: ItemsFacts): number[] =>
	userItems.jewels.filter((j) => keepsPassives(j.item)).map((j) => j.nodeId);

const BEST_SOCKET = " (best socket)";
const asArray = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** The larger change decides, as in R-11-verdict. */
const isGain = (p: PlaceResult): boolean => {
	const dps = p.dpsPct ?? 0;
	return (Math.abs(dps) > Math.abs(p.ehpPct) ? dps : p.ehpPct) > 0;
};

/** Highest DPS % + EHP %, then the first (the engine lists sockets by id). An infinite DPS counts as 0. */
export function bestPlace<P extends { dpsPct?: number | null; ehpPct: number }>(
	places: readonly P[],
): P | undefined {
	const score = (p: P) => (p.dpsPct || 0) + p.ehpPct;
	return places.reduce<P | undefined>(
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

/** Where the jewel or charm goes, in the row's own words. */
export function placeText(place: JewelPlace | CharmPlace): string {
	if ("points" in place && place.points > 0)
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
	/** Asks the engine per jewel (R-08-recover): one it fails on is left out of the answer. */
	run: RunChanges;
	/** Runs the EHP reading in the weapon set the EHP rows use. */
	ehpContext: (<T>(fn: () => Promise<T>) => Promise<T>) | undefined;
};

type Ask = { id: string; text: string; inside: InsideJewel[] };

async function measurePlaces(
	{ engine, userId, dpsStat, ehpContext, run, userItems }: PlaceInput,
	asks: readonly Ask[],
	reach: boolean,
): Promise<Map<string, PlaceResult[]>> {
	if (asks.length === 0) return new Map();
	const keepers = keeperSockets(userItems);
	// R-11l: the resistances are read with the EHP.
	const read = async (stat: string, resist: boolean) => {
		const jewels = await run(asks, async (left, baseline) => {
			const r = await engine.call<{ jewels: unknown }>("jewelPlaces", {
				buildId: userId,
				stat,
				jewels: left.map((a) => ({ ...a, reach })),
				...(resist ? { resist } : {}),
				...(keepers.length > 0 ? { keepers } : {}),
				...(baseline ? { baseline } : {}),
			});
			return {
				units: asArray<{ id: string; places: unknown }>(r.jewels),
			};
		});
		return new Map(jewels.map((j) => [j.id, asArray<PlaceResult>(j.places)]));
	};
	const saved = await read(dpsStat, !ehpContext);
	if (!ehpContext) return saved;
	const ehp = await ehpContext(() => read("none", true));
	return new Map(
		[...saved].flatMap(([id, places]) => {
			const inSet = ehp.get(id);
			if (!inSet) return [];
			const both = places.flatMap((p) => {
				const e = inSet.find((x) => x.nodeId === p.nodeId);
				return e
					? [
							{
								...p,
								ehp: e.ehp,
								ehpPct: e.ehpPct,
								...(e.resist ? { resist: e.resist } : {}),
							},
						]
					: [];
			});
			return [[id, both] as const];
		}),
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
	// The flags of a best-socket row are about that socket.
	const { ambiguous: _, flags: __, ...rest } = row;
	const lost =
		p.lostPassives && place.replaces
			? `${plural(p.lostPassives, "passive")} ${p.lostPassives === 1 ? "depends" : "depend"} on ${place.replaces}`
			: undefined;
	const infinite = p.dps === null;
	const flags = [
		...(infinite ? [INFINITE_DPS] : []),
		...swapFlags(p),
		...(lost ? [lost] : []),
	];
	return {
		...rest,
		...(flags.length > 0 ? { flags } : {}),
		name: `${row.name.replace(BEST_SOCKET, "")}${withJewels} (${placeText(place)})`,
		dps: p.dps ?? 0,
		dpsPercent: p.dpsPct ?? 0,
		ehp: p.ehp,
		ehpPercent: p.ehpPct,
		zero: !infinite && (p.dps ?? 0) === 0 && p.ehp === 0,
		place,
	};
}

/**
 * The rows with every "best socket" jewel measured where the user could put it, and where that is. A jewel
 * that does nothing in any socket keeps its zero row, unless it holds other jewels (Voices).
 */
export async function placeJewelRows(input: PlaceInput): Promise<{
	rows: Row[];
	places: Map<string, JewelPlacement>;
	/** Row keys of the jewels the engine failed on; their rows still have Compare's number, which is not theirs. */
	failed: Set<string>;
}> {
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
	const elsewhere = asks.filter((a) => {
		const places = own.get(a.id);
		const here = bestPlace(places ?? []);
		return places !== undefined && (!here || !isGain(here));
	});
	const reach = await measurePlaces(input, elsewhere, true);
	const failed = new Set(
		[
			...asks.filter((a) => !own.has(a.id)),
			...elsewhere.filter((a) => !reach.has(a.id)),
		].map((a) => a.id),
	);
	const placed = new Map<string, Row>();
	for (const a of asks) {
		if (failed.has(a.id)) continue;
		const p = choosePlace(own.get(a.id) ?? [], reach.get(a.id) ?? []);
		const row = rows.find((r) => r.key === a.id);
		if (!p || !row) continue;
		placed.set(a.id, placedRow(row, p, a.inside.length));
		places.set(a.id, {
			...jewelPlaceOf(p),
			path: asArray<number>(p.path),
			inside: a.inside,
			...(p.lostPassives ? { takesPassives: true as const } : {}),
			...(p.resist ? { resist: p.resist } : {}),
		});
	}
	return {
		rows: rows
			// Compare could not tell same-named jewels apart: each now has its own number.
			.filter(
				(r) => !r.ambiguousKeys?.every((k) => placed.has(k) || failed.has(k)),
			)
			.map((r) => placed.get(r.key) ?? r),
		places,
		failed,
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

/** R-10d, R-11i: the placed jewels of `keys` measured again in their own sockets; one the engine fails on is left out. */
export async function measurePlacedAgain(
	{
		engine,
		userId,
		mutations,
		guideItems,
		userItems,
	}: Pick<PlaceInput, "engine" | "userId" | "guideItems" | "userItems"> & {
		mutations: OpenMutations;
	},
	places: ReadonlyMap<string, JewelPlacement>,
	keys: readonly string[],
	stat: string,
): Promise<Map<string, PlaceResult>> {
	const asks = keys.flatMap((id) => {
		const place = places.get(id);
		const jewel = guideItems.jewels.find((j) => `jewel:${j.nodeId}` === id);
		return place && jewel
			? [
					{
						id,
						text: rawItemText(jewel.item),
						inside: place.inside,
						reach: place.points > 0,
					},
				]
			: [];
	});
	const { results } = await measureLoop(
		mutations,
		asks,
		async (jewels, baseline) => {
			const r = await engine.call<{ jewels: unknown }>("jewelPlaces", {
				buildId: userId,
				stat,
				jewels,
				keepers: keeperSockets(userItems),
				...(baseline ? { baseline } : {}),
			});
			return { units: asArray<{ id: string; places: unknown }>(r.jewels) };
		},
	);
	return new Map(
		results.flatMap(({ id, places: tried }) => {
			const at = asArray<PlaceResult>(tried).find(
				(p) => p.nodeId === places.get(id)?.nodeId,
			);
			return at ? [[id, at] as const] : [];
		}),
	);
}

/** The row keys of the guide jewels whose Compare number placeJewelRows replaces. */
export const replacedJewelKeys = (
	guideItems: ItemsFacts,
	userItems: ItemsFacts,
): string[] => {
	const allocated = new Set((userItems.sockets ?? []).map((s) => s.nodeId));
	return guideItems.jewels
		.filter((j) => !allocated.has(j.nodeId))
		.map((j) => `jewel:${j.nodeId}`);
};

/** One of these jewels has a row that still is Compare's, and not because the engine failed on it. */
export const hasUnplacedRow = (
	keys: readonly string[],
	{ rows, places, failed }: Awaited<ReturnType<typeof placeJewelRows>>,
): boolean =>
	rows.some(
		(r) =>
			!r.zero &&
			(r.ambiguousKeys ?? [r.key]).some(
				(k) => keys.includes(k) && !places.has(k) && !failed.has(k),
			),
	);
