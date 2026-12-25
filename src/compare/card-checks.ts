/**
 * Second look at the report's own cards (R-10d, R-11i): what their number rests on. The cards are the ones the
 * report shows, so they are picked from the finished report with the renderer's own rule, and measured again
 * the way they were measured the first time, only them.
 */
import { PRESETS, type PresetName } from "../config/presets.ts";
import { RULES } from "../config/rules.ts";
import type { GuidePlacement } from "../diff/placement.ts";
import type { ItemsFacts } from "../diff/types.ts";
import { rawItemText } from "../diff/types.ts";
import type { EngineHost } from "../engine/host.ts";
import {
	buildRankedDifferences,
	type RankedDifference,
	selectHeadlines,
} from "../report/render.ts";
import { isCharmTry } from "./charm-places.ts";
import { type JewelPlacement, measurePlacedAgain } from "./jewel-places.ts";
import { measureLoop, type OpenMutations, orLost } from "./loop-recovery.ts";
import type { EhpContext } from "./rows.ts";
import type {
	CardCheck,
	CompareReport,
	ConditionCheck,
	FailedRow,
	LoopGemOp,
	LoopRequest,
	LoopResult,
	RealisticConfigResult,
	ResistCheck,
	ResistLoss,
	Row,
} from "./types.ts";
import type { WeaponSetNodes } from "./weapon-set-nodes.ts";

/** The preset, and the config of each build under it. */
export type CardProfile = {
	preset: PresetName;
	realisticConfig: {
		guide: RealisticConfigResult;
		user: RealisticConfigResult;
	};
};

/** How the report's rows and loop units were measured. */
export type CardContext = {
	userId: number;
	guideXml: string;
	ehpContext: EhpContext | undefined;
	nodeSets: WeaponSetNodes["nodeSets"];
	place: GuidePlacement;
	/** The guide group whose supports the `support:` rows try (R-17s). */
	supportGroup: number | undefined;
	/** Compare's rows with the builder's own names (the report renames some). */
	rows: readonly Row[];
	loopRequests: readonly LoopRequest[];
	loopResults: readonly LoopResult[];
	/** Every change on the build goes through it, so that a failure loses one card's check and not the report. */
	mutations: OpenMutations;
	/** Where each "best socket" jewel was measured, by row key. */
	places: ReadonlyMap<string, JewelPlacement>;
	guideItems: ItemsFacts;
	userItems: ItemsFacts;
	/** R-11l, by row key. */
	resist: ReadonlyMap<string, ResistLoss>;
};

type CardCheckContext = CardContext & CardProfile;

/**
 * The DPS stats PoB2 multiplies by its cull multiplier, and the bridge's name for the part that adds
 * (CalcOffence.lua, end of calcs.offence; Calcs.lua, end of calcFullDPS).
 */
const CULLING_PART: Partial<Record<CompareReport["dpsStat"], string>> = {
	CombinedDPS: "CullingDPS",
	FullDPS: "FullCullingDPS",
};

const CULLING_PARTS: ReadonlySet<string> = new Set(Object.values(CULLING_PART));

type Metric = "dps" | "ehp";
type Card = {
	entry: RankedDifference;
	/** The bigger of the two changes, the one the verdict follows. */
	metric: Metric;
	/** The loop requests that gave its figures; none when Compare or a jewel's place did. */
	requests: LoopRequest[];
	place?: JewelPlacement;
};

/** One thing a change gives or takes away (lua/condition-check.lua reads the conditions its modifiers need). */
type ChangePart =
	| { kind: "skill"; id: string }
	| { kind: "slot"; slot: string }
	| { kind: "text"; text: string }
	| { kind: "jewel"; nodeId: number }
	| { kind: "node"; nodeId: number }
	| { kind: "group"; group: number }
	| { kind: "support"; group: number; name: string }
	/** The user's own group, off until the change. */
	| { kind: "own-group"; group: number };

/** `gains` is read on the guide's build, `losses` on the user's. */
type Change = { gains: ChangePart[]; losses: ChangePart[] };

type NamedCondition = {
	key: string;
	label: string;
	on: boolean;
	losses?: { with?: true; without?: true };
};

const skill = (id: string | null): ChangePart[] =>
	id ? [{ kind: "skill", id }] : [];

function gemOpChange(op: LoopGemOp): Change {
	switch (op.kind) {
		case "gemAdd":
			return { gains: skill(op.guideSkillId), losses: [] };
		case "gemReplace":
			return { gains: skill(op.guideSkillId), losses: skill(op.userSkillId) };
		case "gemLevel":
			return { gains: skill(op.userSkillId), losses: [] };
		case "gemSupportSetSwap":
			return {
				gains: [
					...op.adds.flatMap((a) => skill(a.guideSkillId)),
					...(op.enables ?? []).flatMap((e) => skill(e.userSkillId)),
				],
				losses: op.removes.flatMap((r) => skill(r.userSkillId)),
			};
		case "groupEnable":
			return { gains: [{ kind: "own-group", group: op.group }], losses: [] };
	}
}

function requestChange(r: LoopRequest): Change {
	switch (r.kind) {
		case "item":
			return {
				gains: [{ kind: "text", text: r.guideText }],
				losses: [{ kind: "slot", slot: r.slot }],
			};
		case "slotset":
			return {
				gains: r.guideTexts
					.filter((t): t is string => typeof t === "string")
					.map((text) => ({ kind: "text", text })),
				losses: r.slots.map((slot) => ({ kind: "slot", slot })),
			};
		case "gem": {
			const ops = r.ops.map(gemOpChange);
			return {
				gains: ops.flatMap((o) => o.gains),
				losses: ops.flatMap((o) => o.losses),
			};
		}
		case "group-disable":
			return { gains: [], losses: [{ kind: "group", group: r.group }] };
		case "jewelset":
			return {
				gains: r.entries.flatMap((e) =>
					e.text === null ? [] : [{ kind: "text" as const, text: e.text }],
				),
				losses: r.entries.map((e) => ({ kind: "jewel", nodeId: e.nodeId })),
			};
		case "path":
			return {
				gains: r.nodes.map((n) => ({ kind: "node", nodeId: n.id })),
				losses: [],
			};
		case "choice":
			return {
				gains: [{ kind: "node", nodeId: r.nodeId }],
				losses: [{ kind: "node", nodeId: r.nodeId }],
			};
	}
}

/** A Compare row adds a guide passive, group or support, or swaps an item or jewel. */
function rowChange(key: string): Change {
	const at = key.indexOf(":");
	const kind = key.slice(0, at);
	const id = key.slice(at + 1);
	switch (kind) {
		case "node":
			return { gains: [{ kind, nodeId: Number(id) }], losses: [] };
		case "slot": {
			const part: ChangePart = { kind, slot: id };
			return { gains: [part], losses: [part] };
		}
		case "jewel": {
			const part: ChangePart = { kind, nodeId: Number(id) };
			return { gains: [part], losses: [part] };
		}
		case "group":
			return { gains: [{ kind, group: Number(id) }], losses: [] };
		case "support": {
			const m = /^(\d+):(.+?)(?:#\d+)?$/.exec(id);
			return m
				? {
						gains: [{ kind, group: Number(m[1]), name: m[2] as string }],
						losses: [],
					}
				: { gains: [], losses: [] };
		}
		default:
			return { gains: [], losses: [] };
	}
}

/** The guide's jewel, and the one it takes the place of, if any. */
function placedChange(
	key: string,
	place: JewelPlacement,
	guideItems: ItemsFacts,
): Change {
	const jewel = guideItems.jewels.find((j) => `jewel:${j.nodeId}` === key);
	const texts = [
		...(jewel ? [rawItemText(jewel.item)] : []),
		...place.inside.map((i) => i.text),
	];
	return {
		gains: texts.map((text) => ({ kind: "text", text })),
		losses: place.replaces ? [{ kind: "jewel", nodeId: place.nodeId }] : [],
	};
}

const changeOf = (card: Card, ctx: CardCheckContext): Change => {
	if (card.requests[0]) return requestChange(card.requests[0]);
	if (card.place)
		return placedChange(card.entry.key, card.place, ctx.guideItems);
	return card.entry.source === "loop"
		? { gains: [], losses: [] }
		: rowChange(card.entry.key);
};

const pctOf = (r: LoopResult, metric: Metric): number =>
	metric === "dps" ? r.dpsPct : r.ehpPct;

/** The dominant change of an entry, as `verdictOf` reads it. */
function metricOf(e: RankedDifference): Metric {
	const ehp =
		e.ehpNotMeasured && e.ehpNotMeasuredSet === undefined
			? 0
			: Math.abs(e.ehpPercent);
	return Math.abs(e.dpsPercent) > ehp ? "dps" : "ehp";
}

/** A loop entry carries its request's figures unrounded, so they identify it; equal figures give several requests. */
function requestsOf(
	e: RankedDifference,
	metric: Metric,
	ctx: CardContext,
): LoopRequest[] {
	const own =
		e.source === "loop"
			? ctx.loopRequests
			: // R-08-anoint: a slot's row may have the loop's number.
				ctx.loopRequests.filter(
					(r) =>
						r.kind === "item" && `slot:${r.slot}` === e.key && !isCharmTry(r),
				);
	const wanted = metric === "dps" ? e.dpsPercent : e.ehpPercent;
	const ids = new Set(
		ctx.loopResults
			.filter(
				(r) =>
					pctOf(r, metric) === wanted &&
					(metric === "ehp" || e.ehpNotMeasured || r.ehpPct === e.ehpPercent),
			)
			.map((r) => r.id),
	);
	return own.filter((r) => ids.has(r.id));
}

type Reading = {
	/** Percent change per card, in its own metric; no entry when it could not be told apart. */
	percent: Map<Card, number>;
	/** The same change in the stat's own unit; Compare rows only. */
	amount: Map<Card, number>;
	/** The cards Path of Building failed on. */
	failed: Set<Card>;
};

/** One reading per stat, two stats at most: the engine reads the second from the calculations of the first. */
type Readings = ReadonlyMap<string, Reading>;

const emptyReading = (failed: readonly Card[] = []): Reading => ({
	percent: new Map(),
	amount: new Map(),
	failed: new Set(failed),
});

const statsOf = (out: Readings): { stat?: string; also?: string } => {
	const [stat, also] = out.keys();
	return { ...(stat ? { stat } : {}), ...(also ? { also } : {}) };
};

type PowerRow = {
	category: string;
	name: string;
	impact: number;
	impactPercent: number;
	nodeId?: number;
	slotName?: string;
};

/** PoB2 numbers the jewel sockets ("Socket #1") once a change grants a passive: between two measurements of a card. */
const unnumbered = (name: string) => name.replace(/, Socket #\d+/, ", Socket");

/**
 * The row of a card in a second measurement; undefined when it is not there or cannot be told apart. PoB2's builder
 * drops a row that changes nothing, but a card did change something, so only the Culling Strike part of it is 0 then.
 */
export function rowReading(
	row: Row,
	results: readonly PowerRow[],
	stat: string,
): Pick<PowerRow, "impact" | "impactPercent"> | undefined {
	const named = (same: (a: string, b: string) => boolean) =>
		results.filter((r) =>
			row.key.startsWith("node:")
				? `node:${r.nodeId}` === row.key
				: row.key.startsWith("slot:")
					? `slot:${r.slotName}` === row.key
					: r.category === row.category && same(r.name, row.name),
		);
	let found = named((a, b) => a === b);
	if (found.length === 0 && row.key.startsWith("jewel:"))
		found = named((a, b) => unnumbered(a) === unnumbered(b));
	if (found.length === 0 && CULLING_PARTS.has(stat))
		return { impact: 0, impactPercent: 0 };
	return found.length === 1 ? found[0] : undefined;
}

/** The Compare rows of `cards`, by the report's own call narrowed to them. */
async function readRowsAgain(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	readings: Readings,
): Promise<void> {
	const { results, alsoResults, failed } = await engine.call<{
		results: unknown;
		alsoResults?: unknown;
		failed?: FailedRow[];
	}>("comparePower", {
		buildId: ctx.userId,
		xml: ctx.guideXml,
		...statsOf(readings),
		guideConfig: ctx.realisticConfig.guide.values,
		nodeSets: ctx.nodeSets,
		place: ctx.place,
		...(ctx.supportGroup !== undefined
			? { supportGroup: ctx.supportGroup }
			: {}),
		only: cards.map((c) => c.entry.key),
	});
	for (const [i, [stat, out]] of [...readings].entries()) {
		const list = i === 0 ? results : alsoResults;
		// An empty Lua table may arrive as {}.
		const found = Array.isArray(list) ? (list as PowerRow[]) : [];
		for (const card of cards) {
			if (failed?.some((f) => f.key === card.entry.key)) {
				out.failed.add(card);
				continue;
			}
			const row = ctx.rows.find((r) => r.key === card.entry.key);
			const read = row && rowReading(row, found, stat);
			// The bridge's JSON has no infinity: it arrives as null (R-17t).
			if (!read || read.impactPercent === null) {
				if (read || !CULLING_PARTS.has(stat)) out.failed.add(card);
				continue;
			}
			out.percent.set(card, read.impactPercent);
			out.amount.set(card, read.impact);
		}
	}
}

/** The loop units of `cards`, with the report's own requests. */
async function readUnitsAgain(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	metric: Metric,
	readings: Readings,
): Promise<void> {
	type Measured = LoopResult & { alsoPct?: number };
	const { results } = await measureLoop<LoopRequest, Measured>(
		ctx.mutations,
		[...new Set(cards.flatMap((c) => c.requests))],
		(units, baseline) =>
			engine.call<{ units: Measured[] }>("loopMeasure", {
				buildId: ctx.userId,
				xml: ctx.guideXml,
				...(metric === "dps" ? statsOf(readings) : { stat: "none" }),
				units,
				guideConfig: ctx.realisticConfig.guide.values,
				...(baseline ? { baseline } : {}),
			}),
	);
	for (const [i, out] of [...readings.values()].entries()) {
		const byId = new Map(
			results.map((u) => [u.id, i === 0 ? pctOf(u, metric) : u.alsoPct]),
		);
		for (const card of cards) {
			const values = card.requests.map((r) => byId.get(r.id));
			const [value] = values;
			if (values.some((v) => (v ?? undefined) === undefined))
				out.failed.add(card);
			else if (new Set(values).size === 1 && value !== undefined)
				out.percent.set(card, value);
		}
	}
}

/** The jewels of `cards`, each in the socket its row was measured in. */
async function readPlacesAgain(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	metric: Metric,
	stat: string,
	out: Reading,
): Promise<void> {
	const read = await measurePlacedAgain(
		{ engine, ...ctx },
		ctx.places,
		cards.map((c) => c.entry.key),
		metric === "dps" ? stat : "none",
	);
	for (const card of cards) {
		const at = read.get(card.entry.key);
		const pct = metric === "dps" ? at?.dpsPct : at?.ehpPct;
		if (!at || (pct ?? undefined) === undefined) {
			out.failed.add(card);
			continue;
		}
		out.percent.set(card, pct as number);
		out.amount.set(card, (metric === "dps" ? at.dps : at.ehp) ?? 0);
	}
}

/** `read` for all of `cards` in one call; when Path of Building fails on it, card by card. */
async function eachOrLost(
	ctx: CardCheckContext,
	cards: readonly Card[],
	out: readonly Reading[],
	read: (cards: readonly Card[]) => Promise<void>,
): Promise<void> {
	if (cards.length === 0) return;
	const done = await orLost(ctx.mutations, async () => {
		await read(cards);
		return true;
	});
	if (done) return;
	if (cards.length === 1)
		for (const { failed } of out) for (const card of cards) failed.add(card);
	else for (const card of cards) await eachOrLost(ctx, [card], out, read);
}

/** Measures `cards` again as the build stands now, in `stats` (EHP: in the report's EHP weapon set). */
async function measureCards(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	metric: Metric,
	stats: readonly string[],
): Promise<Readings> {
	const readings: Readings = new Map(stats.map((s) => [s, emptyReading()]));
	const all = [...readings.values()];
	const units = cards.filter((c) => c.requests.length > 0);
	const others = cards.filter((c) => c.requests.length === 0);
	const run = async () => {
		await eachOrLost(
			ctx,
			others.filter((c) => c.entry.source === "compare" && !c.place),
			all,
			(some) => readRowsAgain(engine, ctx, some, readings),
		);
		for (const [stat, out] of readings)
			await eachOrLost(
				ctx,
				others.filter((c) => c.place),
				[out],
				(some) => readPlacesAgain(engine, ctx, some, metric, stat, out),
			);
		await eachOrLost(ctx, units, all, (some) =>
			readUnitsAgain(engine, ctx, some, metric, readings),
		);
		return true;
	};
	const { ehpContext } = ctx;
	const done = await orLost(ctx.mutations, () =>
		metric === "ehp" && ehpContext ? ehpContext(run) : run(),
	);
	// The build could not be put in, or taken out of, the EHP weapon set.
	return done ? readings : new Map(stats.map((s) => [s, emptyReading(cards)]));
}

/** The profile has a rule for the condition, and it found nothing in the player's build that causes it (no row). */
const hasNoSource = (key: string, user: RealisticConfigResult): boolean =>
	RULES.some((r) => r.key === key) && !user.rows.some((r) => r.key === key);

/**
 * R-10d: the conditions that switch on a modifier the card takes from the player and that the profile counts as
 * not met. Left out: the preset's own keys (the scenario the player chose) and what the player has no source for.
 */
const unmetLosses = (
	named: readonly NamedCondition[],
	ctx: CardCheckContext,
): NamedCondition[] =>
	named.filter(
		(c) =>
			!Object.hasOwn(PRESETS[ctx.preset], c.key) &&
			((c.losses?.with &&
				!c.on &&
				!hasNoSource(c.key, ctx.realisticConfig.user)) ||
				(c.losses?.without && c.on)),
	);

type NamedByCard = Map<Card, NamedCondition[]>;

/** The conditions the changes of `cards` depend on; a card Path of Building failed on is not in it. */
async function readConditions(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
): Promise<NamedByCard> {
	const read = await orLost(ctx.mutations, () =>
		engine.call<{ changes: NamedCondition[][] }>("changeConditions", {
			buildId: ctx.userId,
			xml: ctx.guideXml,
			place: ctx.place,
			changes: cards.map((c) => changeOf(c, ctx)),
		}),
	);
	const out: NamedByCard = new Map();
	if (read)
		for (const [i, card] of cards.entries())
			out.set(card, unmetLosses(read.changes[i] ?? [], ctx));
	else if (cards.length > 1)
		for (const card of cards)
			for (const [c, named] of await readConditions(engine, ctx, [card]))
				out.set(c, named);
	return out;
}

/** The cards to measure again under each condition, in the conditions' own order. */
function cardsByCondition(
	read: NamedByCard,
): { named: NamedCondition; cards: Card[] }[] {
	const out = new Map<string, { named: NamedCondition; cards: Card[] }>();
	for (const [card, conditions] of read) {
		for (const named of conditions) {
			const at = out.get(named.key) ?? { named, cards: [] };
			at.cards.push(card);
			out.set(named.key, at);
		}
	}
	return [...out.values()].sort((a, b) => (a.named.key < b.named.key ? -1 : 1));
}

/** Null for a card whose conditions could not be read. */
async function checkConditions(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	dpsStat: string,
): Promise<Map<Card, ConditionCheck[] | null>> {
	const read = await readConditions(engine, ctx, cards);
	const out = new Map<Card, ConditionCheck[] | null>(
		cards.filter((c) => !read.has(c)).map((c) => [c, null]),
	);
	for (const { named, cards: touched } of cardsByCondition(read)) {
		const { key: option, label } = named;
		const on = !named.on;
		const figures = new Map<Card, Partial<ConditionCheck>>();
		await orLost(ctx.mutations, () =>
			ctx.mutations.during(
				{ kind: "configBatch", values: { [option]: on } },
				async () => {
					for (const [metric, field, stat] of [
						["dps", "dpsPercent", dpsStat],
						["ehp", "ehpPercent", "TotalEHP"],
					] as const) {
						const group = touched.filter((c) => c.metric === metric);
						if (group.length === 0) continue;
						const again = await measureCards(engine, ctx, group, metric, [
							stat,
						]);
						for (const [card, value] of again.get(stat)?.percent ?? [])
							figures.set(card, { [field]: value });
					}
				},
			),
		);
		// A gain nobody could measure in that state is not one to adopt.
		for (const card of touched)
			out.set(card, [
				...(out.get(card) ?? []),
				{ option, label, on, ...(figures.get(card) ?? { notMeasured: true }) },
			]);
	}
	return out;
}

/** The player's DPS and the Culling Strike part of it; undefined when that part cannot be told apart exactly. */
type CullingBase = { total: number; culling: number };

/** The loop gives percentages only, which say nothing on a base of 0. */
const hasCullingChange = ({ culling }: CullingBase, card: Card): boolean =>
	culling > 0 || card.requests.length === 0;

async function readCullingBase(
	engine: EngineHost,
	ctx: CardCheckContext,
	dpsStat: string,
	part: string,
): Promise<{ base?: CullingBase }> {
	const { output, sidebar } = await engine.call<{
		output: Record<string, number | null>;
		sidebar: Record<string, number>;
	}>("calc", {
		buildId: ctx.userId,
		keys: ["ReservationDpsMultiplier"],
		sidebar: [dpsStat, part],
	});
	const total = sidebar[dpsStat] ?? 0;
	const culling = sidebar[part] ?? 0;
	// The reservation multiplier is not in the culling part, so the subtraction is only exact without one.
	return (output.ReservationDpsMultiplier ?? 1) !== 1 || total <= culling
		? {}
		: { base: { total, culling } };
}

/**
 * R-11i: the DPS change without the Culling Strike part, for the cards where that part is half of it or more.
 * The stat minus that part is the damage itself, before and after the change. Null for a card Path of Building
 * failed on.
 */
function withoutCulling(
	{ total, culling }: CullingBase,
	cards: readonly Card[],
	{ percent, amount, failed }: Reading,
): Map<Card, number | null> {
	const out = new Map<Card, number | null>();
	const own = total - culling;
	for (const card of cards) {
		if (failed.has(card)) out.set(card, null);
		const pct = percent.get(card);
		if (pct === undefined) continue;
		const change = amount.get(card) ?? (culling * pct) / 100;
		const after =
			total * (1 + card.entry.dpsPercent / 100) - (culling + change);
		const free = (after / own - 1) * 100;
		const points = Math.abs(card.entry.dpsPercent - free);
		if (points >= 1 && points >= Math.abs(card.entry.dpsPercent) / 2)
			out.set(card, free);
	}
	return out;
}

/**
 * R-11i: the DPS change without PoB2's multiplier for the Life enemies have reserved, for the cards where it moves
 * the number by a point or more. Null for a card Path of Building failed on.
 */
const withoutReservation = ({
	percent,
	failed,
}: Reading): Map<Card, number | null> =>
	new Map<Card, number | null>([
		...[...failed].map((card) => [card, null] as const),
		...[...percent].filter(
			([card, pct]) => Math.abs(card.entry.dpsPercent - pct) >= 1,
		),
	]);

const UNRESERVED = "UnreservedDPS";

type SecondLook = {
	/** Null: Path of Building failed when the card's conditions were read. */
	conditions: Map<Card, ConditionCheck[] | null>;
	/** Null: it failed when the culling part was measured. */
	culling: Map<Card, number | null>;
	/** Null: it failed when the Life reservation part was measured. */
	reservation: Map<Card, number | null>;
};

/** R-10d on the cards to adopt, R-11i on the ones whose number is DPS. */
async function measureAgain(
	engine: EngineHost,
	ctx: CardCheckContext,
	dpsStat: CompareReport["dpsStat"],
	adopt: readonly Card[],
	keepYours: readonly Card[],
): Promise<SecondLook> {
	const cullingPart = CULLING_PART[dpsStat];
	const inDps = [...adopt, ...keepYours].filter((c) => c.metric === "dps");
	const cullable = cullingPart ? inDps : [];
	const reservable = dpsStat === "CombinedDPS" ? inDps : [];
	const taking = adopt.filter((c) => changeOf(c, ctx).losses.length > 0);
	// Filled as they are measured: what is left null is what Path of Building failed on.
	const conditions = new Map<Card, ConditionCheck[] | null>(
		taking.map((c) => [c, null]),
	);
	const culling = new Map<Card, number | null>(cullable.map((c) => [c, null]));
	const reservation = new Map<Card, number | null>(
		reservable.map((c) => [c, null]),
	);
	if (taking.length === 0 && cullable.length === 0)
		return { conditions, culling, reservation };
	await orLost(ctx.mutations, () =>
		ctx.mutations.during(
			{
				kind: "configBatch",
				reset: true,
				values: ctx.realisticConfig.user.values,
				questNodes: true,
				customMods: [],
				flasksAndCharms: "all",
			},
			async () => {
				if (taking.length > 0) {
					const found = await checkConditions(engine, ctx, taking, dpsStat);
					conditions.clear();
					for (const [c, checks] of found) conditions.set(c, checks);
				}
				if (!cullingPart || cullable.length === 0) return;
				const read = await orLost(ctx.mutations, () =>
					readCullingBase(engine, ctx, dpsStat, cullingPart),
				);
				const base = read?.base;
				if (read) culling.clear();
				const known = cullable.filter((c) => base && hasCullingChange(base, c));
				const cards = reservable.length > 0 ? reservable : known;
				const again = await measureCards(engine, ctx, cards, "dps", [
					...(known.length > 0 ? [cullingPart] : []),
					...(reservable.length > 0 ? [UNRESERVED] : []),
				]);
				const part = again.get(cullingPart);
				const unreserved = again.get(UNRESERVED);
				if (base && part)
					for (const [c, pct] of withoutCulling(base, known, part))
						culling.set(c, pct);
				if (unreserved) {
					reservation.clear();
					for (const [c, pct] of withoutReservation(unreserved))
						reservation.set(c, pct);
				}
			},
		),
	);
	return { conditions, culling, reservation };
}

/** R-11l: read with the card's own number; nothing when the lost points bring back under a tenth of the EHP lost. */
function resistCheckOf(
	{ entry, requests: [request], place }: Card,
	ctx: CardContext,
): ResistCheck | undefined {
	if (entry.ehpNotMeasured) return undefined;
	const lost = request
		? ctx.loopResults.find((r) => r.id === request.id)?.resist
		: place
			? place.resist
			: ctx.resist.get(entry.key);
	if (lost?.backPct === undefined) return undefined;
	const { before, after, backPct: back } = lost;
	return back - entry.ehpPercent >= -entry.ehpPercent / 10
		? { before, after, back }
		: undefined;
}

/**
 * The report's top cards with what their number rests on; only the cards with something to say. Without a preset
 * (`profile`) only what the first measurement already read.
 */
export async function checkCards(
	engine: EngineHost,
	report: CompareReport,
	ctx: CardContext,
	profile: CardProfile | undefined,
): Promise<CardCheck[]> {
	const { top, keepYours, noVerdict } = selectHeadlines(
		buildRankedDifferences(report),
	);
	const card = (entry: RankedDifference): Card => {
		const metric = metricOf(entry);
		const place =
			entry.source === "compare" ? ctx.places.get(entry.key) : undefined;
		return {
			entry,
			metric,
			requests: requestsOf(entry, metric, ctx),
			...(place ? { place } : {}),
		};
	};
	const adopt = top.map(card);
	const keep = [...keepYours, ...noVerdict].map(card);
	const again =
		profile &&
		(await measureAgain(
			engine,
			{ ...ctx, ...profile },
			report.dpsStat,
			adopt,
			keep,
		));
	return [...adopt, ...keep].flatMap((c) => {
		const checked = again?.conditions.get(c);
		const unreserved = again?.reservation.get(c);
		const culled = again?.culling.get(c);
		// The subtraction behind it is not exact when the change moves the reservation multiplier.
		const free =
			typeof unreserved === "number" && culled !== null ? undefined : culled;
		const resist = resistCheckOf(c, ctx);
		if ([checked, free, unreserved, resist].every((v) => v === undefined))
			return [];
		return [
			{
				source: c.entry.source,
				key: c.entry.key,
				...(checked ? { conditions: checked } : {}),
				...(checked === null ? { conditionsNotRead: true as const } : {}),
				...(typeof free === "number" ? { dpsWithoutCulling: free } : {}),
				...(free === null ? { cullingNotMeasured: true as const } : {}),
				...(typeof unreserved === "number"
					? { dpsWithoutReservation: unreserved }
					: {}),
				...(unreserved === null && free !== null
					? { reservationNotMeasured: true as const }
					: {}),
				...(resist ? { resist } : {}),
			},
		];
	});
}
