/**
 * Second look at the report's own cards (R-10d, R-11i): what their number rests on. The cards are the ones the
 * report shows, so they are picked from the finished report with the renderer's own rule, and measured again
 * the way they were measured the first time, only them.
 */
import { PRESETS, type PresetName } from "../config/presets.ts";
import { RULES } from "../config/rules.ts";
import type { GuidePlacement } from "../diff/placement.ts";
import type { EngineHost } from "../engine/host.ts";
import {
	buildRankedDifferences,
	type RankedDifference,
	selectHeadlines,
} from "../report/render.ts";
import type { EhpContext } from "./rows.ts";
import type {
	CardCheck,
	CompareReport,
	ConditionCheck,
	LoopGemOp,
	LoopRequest,
	LoopResult,
	RealisticConfigResult,
	Row,
} from "./types.ts";
import type { WeaponSetNodes } from "./weapon-set-nodes.ts";

/** How the report's rows and loop units were measured. */
export type CardCheckContext = {
	userId: number;
	guideXml: string;
	preset: PresetName;
	realisticConfig: {
		guide: RealisticConfigResult;
		user: RealisticConfigResult;
	};
	ehpContext: EhpContext | undefined;
	nodeSets: WeaponSetNodes["nodeSets"];
	place: GuidePlacement;
	/** Compare's rows with the builder's own names (the report renames some). */
	rows: readonly Row[];
	loopRequests: readonly LoopRequest[];
	loopResults: readonly LoopResult[];
};

type Metric = "dps" | "ehp";
type Card = {
	entry: RankedDifference;
	/** The bigger of the two changes, the one the verdict follows. */
	metric: Metric;
	/** Loop cards: the requests that gave their figures. */
	requests: LoopRequest[];
};

/** One thing a change gives or takes away (lua/condition-check.lua reads the conditions its modifiers need). */
type ChangePart =
	| { kind: "skill"; id: string }
	| { kind: "slot"; slot: string }
	| { kind: "text"; text: string }
	| { kind: "jewel"; nodeId: number }
	| { kind: "node"; nodeId: number }
	| { kind: "group"; group: number }
	| { kind: "support"; group: number; name: string };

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

const changeOf = (card: Card): Change =>
	card.entry.source === "loop"
		? card.requests[0]
			? requestChange(card.requests[0])
			: { gains: [], losses: [] }
		: rowChange(card.entry.key);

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
	ctx: CardCheckContext,
): LoopRequest[] {
	if (e.source !== "loop") return [];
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
	return ctx.loopRequests.filter((r) => ids.has(r.id));
}

type Reading = {
	/** Percent change per card, in its own metric; no entry when it could not be told apart. */
	percent: Map<Card, number>;
	/** The same change in the stat's own unit; Compare rows only. */
	amount: Map<Card, number>;
};

type PowerRow = {
	category: string;
	name: string;
	impact: number;
	impactPercent: number;
	nodeId?: number;
	slotName?: string;
};

/** PoB2's builder drops a row that changes nothing, so no row reads 0; two rows of one name cannot be told apart. */
function rowReading(row: Row, results: readonly PowerRow[]) {
	const found = results.filter((r) =>
		row.key.startsWith("node:")
			? `node:${r.nodeId}` === row.key
			: row.key.startsWith("slot:")
				? `slot:${r.slotName}` === row.key
				: r.category === row.category && r.name === row.name,
	);
	if (found.length > 1) return undefined;
	return found[0] ?? { impact: 0, impactPercent: 0 };
}

/** The Compare rows of `cards`, by the report's own call narrowed to them. */
async function readRowsAgain(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	stat: string,
	out: Reading,
): Promise<void> {
	const { results } = await engine.call<{ results: unknown }>("comparePower", {
		buildId: ctx.userId,
		xml: ctx.guideXml,
		stat,
		guideConfig: ctx.realisticConfig.guide.values,
		nodeSets: ctx.nodeSets,
		place: ctx.place,
		only: cards.map((c) => c.entry.key),
	});
	// An empty Lua table may arrive as {}.
	const found = Array.isArray(results) ? (results as PowerRow[]) : [];
	for (const card of cards) {
		const row = ctx.rows.find((r) => r.key === card.entry.key);
		const read = row && rowReading(row, found);
		if (!read) continue;
		out.percent.set(card, read.impactPercent);
		out.amount.set(card, read.impact);
	}
}

/** The loop units of `cards`, with the report's own requests. */
async function readUnitsAgain(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	metric: Metric,
	stat: string,
	out: Reading,
): Promise<void> {
	const { units } = await engine.call<{ units: LoopResult[] }>("loopMeasure", {
		buildId: ctx.userId,
		xml: ctx.guideXml,
		stat: metric === "dps" ? stat : "none",
		units: [...new Set(cards.flatMap((c) => c.requests))],
		guideConfig: ctx.realisticConfig.guide.values,
	});
	const byId = new Map(units.map((u) => [u.id, pctOf(u, metric)]));
	for (const card of cards) {
		const values = new Set(card.requests.map((r) => byId.get(r.id)));
		const [value] = values;
		if (values.size === 1 && value !== undefined) out.percent.set(card, value);
	}
}

/** Measures `cards` again as the build stands now, in `stat` (EHP: in the report's EHP weapon set). */
async function measureCards(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	metric: Metric,
	stat: string,
): Promise<Reading> {
	const out: Reading = { percent: new Map(), amount: new Map() };
	const rows = cards.filter((c) => c.entry.source === "compare");
	const units = cards.filter((c) => c.requests.length > 0);
	const run = async () => {
		if (rows.length > 0) await readRowsAgain(engine, ctx, rows, stat, out);
		if (units.length > 0)
			await readUnitsAgain(engine, ctx, units, metric, stat, out);
	};
	await (metric === "ehp" && ctx.ehpContext ? ctx.ehpContext(run) : run());
	return out;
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

/** The cards to measure again under each condition, in the conditions' own order. */
async function cardsByCondition(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
): Promise<{ named: NamedCondition; cards: Card[] }[]> {
	const read = await engine.call<{ changes: NamedCondition[][] }>(
		"changeConditions",
		{
			buildId: ctx.userId,
			xml: ctx.guideXml,
			place: ctx.place,
			changes: cards.map(changeOf),
		},
	);
	const out = new Map<string, { named: NamedCondition; cards: Card[] }>();
	for (const [i, card] of cards.entries()) {
		for (const named of unmetLosses(read.changes[i] ?? [], ctx)) {
			const at = out.get(named.key) ?? { named, cards: [] };
			at.cards.push(card);
			out.set(named.key, at);
		}
	}
	return [...out.values()].sort((a, b) => (a.named.key < b.named.key ? -1 : 1));
}

async function checkConditions(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	dpsStat: string,
): Promise<Map<Card, ConditionCheck[]>> {
	const out = new Map<Card, ConditionCheck[]>();
	for (const { named, cards: touched } of await cardsByCondition(
		engine,
		ctx,
		cards,
	)) {
		const { key: option, label } = named;
		const on = !named.on;
		const { token } = await engine.call<{ token: number }>("mutate", {
			buildId: ctx.userId,
			kind: "configBatch",
			values: { [option]: on },
		});
		try {
			for (const [metric, field, stat] of [
				["dps", "dpsPercent", dpsStat],
				["ehp", "ehpPercent", "TotalEHP"],
			] as const) {
				const group = touched.filter((c) => c.metric === metric);
				if (group.length === 0) continue;
				const again = await measureCards(engine, ctx, group, metric, stat);
				for (const [card, value] of again.percent)
					out.set(card, [
						...(out.get(card) ?? []),
						{ option, label, on, [field]: value },
					]);
			}
		} finally {
			await engine.call("restore", { buildId: ctx.userId, token });
		}
	}
	return out;
}

/**
 * The DPS stats PoB2 multiplies by its cull multiplier, and the bridge's name for the part that adds
 * (CalcOffence.lua, end of calcs.offence; Calcs.lua, end of calcFullDPS).
 */
const CULLING_PART: Partial<Record<CompareReport["dpsStat"], string>> = {
	CombinedDPS: "CullingDPS",
	FullDPS: "FullCullingDPS",
};

/**
 * R-11i: the DPS change without the Culling Strike part, for the cards where that part is half of it or more.
 * The stat minus that part is the damage itself, before and after the change.
 */
async function withoutCulling(
	engine: EngineHost,
	ctx: CardCheckContext,
	cards: readonly Card[],
	dpsStat: string,
	part: string,
): Promise<Map<Card, number>> {
	const out = new Map<Card, number>();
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
	if ((output.ReservationDpsMultiplier ?? 1) !== 1 || total <= culling)
		return out;
	// The loop gives percentages only, which say nothing on a base of 0.
	const known =
		culling > 0 ? cards : cards.filter((c) => c.entry.source === "compare");
	const { percent, amount } = await measureCards(
		engine,
		ctx,
		known,
		"dps",
		part,
	);
	const own = total - culling;
	for (const card of known) {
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

/** The report's top cards with what their number rests on; only the cards with something to say. */
export async function checkCards(
	engine: EngineHost,
	report: CompareReport,
	ctx: CardCheckContext,
): Promise<CardCheck[]> {
	const { top, keepYours } = selectHeadlines(buildRankedDifferences(report));
	const card = (entry: RankedDifference): Card => {
		const metric = metricOf(entry);
		return { entry, metric, requests: requestsOf(entry, metric, ctx) };
	};
	const adopt = top.map(card);
	const inDps = [...adopt, ...keepYours.map(card)].filter(
		(c) => c.metric === "dps",
	);
	const cullingPart = CULLING_PART[report.dpsStat];
	const cullable = cullingPart ? inDps : [];
	const takesSomething = adopt.some((c) => changeOf(c).losses.length > 0);
	if (!takesSomething && cullable.length === 0) return [];

	const { token } = await engine.call<{ token: number }>("mutate", {
		buildId: ctx.userId,
		kind: "configBatch",
		reset: true,
		values: ctx.realisticConfig.user.values,
		questNodes: true,
		customMods: [],
		flasksAndCharms: "all",
	});
	try {
		const conditions = takesSomething
			? await checkConditions(engine, ctx, adopt, report.dpsStat)
			: new Map<Card, ConditionCheck[]>();
		const culling =
			cullingPart && cullable.length > 0
				? await withoutCulling(
						engine,
						ctx,
						cullable,
						report.dpsStat,
						cullingPart,
					)
				: new Map<Card, number>();
		return [...new Set([...adopt, ...inDps])].flatMap((c) => {
			const found = conditions.get(c);
			const free = culling.get(c);
			if (!found && free === undefined) return [];
			return [
				{
					source: c.entry.source,
					key: c.entry.key,
					...(found ? { conditions: found } : {}),
					...(free !== undefined ? { dpsWithoutCulling: free } : {}),
				},
			];
		});
	} finally {
		await engine.call("restore", { buildId: ctx.userId, token });
	}
}
