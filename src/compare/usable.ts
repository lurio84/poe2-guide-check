/**
 * R-08-usable: what each change would leave unmet on the user's build (level, attributes, Spirit). PoB2
 * calculates these requirements and ignores them, so the measured number stands and the change says
 * what is missing. A gem level the user cannot use yet is also measured at the highest one they can.
 */
import { indexGroups, pairGroups, type UserFlags } from "../diff/skills.ts";
import type { SkillGroupFact } from "../diff/skills-types.ts";
import type { ItemsFacts } from "../diff/types.ts";
import { rawItemText } from "../diff/types.ts";
import type { EngineHost } from "../engine/host.ts";
import { cleanText } from "../util/text.ts";
import type { JewelPlacement } from "./jewel-places.ts";
import type { RunChanges } from "./loop-recovery.ts";
import type { GroupLevel } from "./rows.ts";
import type {
	ClassifiedUnit,
	LoopRequest,
	LoopResult,
	Need,
	Row,
	Usable,
	UsableNow,
} from "./types.ts";

/** The key of a skill group's Compare row, with the guide's group (1-based). */
const GROUP_ROW = /^group:(\d+)$/;

type ChangeRequest =
	| LoopRequest
	| {
			id: string;
			kind: "item";
			slot: string;
			guideText: string;
			path?: number[];
			inside?: { nodeId: number; text: string }[];
	  }
	| { id: string; kind: "node"; nodeId: number }
	| { id: string; kind: "group"; guideGroup: number; replaces?: number }
	| { id: string; kind: "support"; guideGroup: number; name: string };

type ChangeResult = {
	id: string;
	needs: Need[];
	/** The highest level of the gem, or of a group's main gem, usable now, with the corruption of the user's own gem. */
	usable?: { level: number; corruptLevel: number };
	grantedBy?: Usable["grantedBy"];
};

const asArray = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

const inSet = (n: Need): string =>
	n.weaponSet === undefined ? "" : ` in weapon set ${n.weaponSet}`;

const short = (n: Need): number => n.need - n.have;

/** The plain sentence for a change's unmet requirements; undefined when it leaves none. */
export function needsText(
	needs: readonly Need[] | undefined,
): string | undefined {
	if (!needs || needs.length === 0) return undefined;
	const worst = (what: Need["what"]) => {
		const all = needs.filter((n) => n.what === what);
		const most = Math.max(...all.map(short));
		const tied = all.filter((n) => short(n) === most);
		// On a tie the calculated weapon set, which needs no name.
		return tied.find((n) => n.weaponSet === undefined) ?? tied[0];
	};
	const parts: string[] = [];
	const level = worst("level");
	if (level) {
		const several = needs.some(
			(n) => n.what === "level" && n.piece !== level.piece,
		);
		parts.push(
			`needs level ${level.need}, you are ${level.have}${several ? ` (${level.piece})` : ""}`,
		);
	}
	for (const attr of ["Str", "Dex", "Int"] as const) {
		const n = worst(attr);
		if (n)
			parts.push(
				`you would be ${short(n)} ${attr} short${inSet(n)} (${n.piece} ${n.piece === "support gems" ? "need" : "needs"} ${n.need})`,
			);
	}
	const spirit = worst("Spirit");
	if (spirit)
		parts.push(
			`you would reserve ${spirit.need} Spirit but have ${spirit.have}${inSet(spirit)} (${short(spirit)} over)`,
		);
	return parts.join("; ");
}

/** The change a nonzero Compare row stands for, or null when it cannot leave a requirement unmet. */
function rowRequest(
	row: Row,
	guideItems: ItemsFacts,
	jewels: ReadonlyMap<string, JewelPlacement>,
	groupPartners: ReadonlyMap<string, number>,
): ChangeRequest | null {
	const { key: id } = row;
	if (id.startsWith("slot:")) {
		const slot = id.slice("slot:".length);
		const item = guideItems.slots.find((s) => s.slot === slot)?.item;
		return item
			? { id, kind: "item", slot, guideText: rawItemText(item) }
			: null;
	}
	if (id.startsWith("jewel:")) {
		const placed = jewels.get(id);
		const nodeId = placed?.nodeId ?? Number(id.slice("jewel:".length));
		const jewel = guideItems.jewels.find((j) => `jewel:${j.nodeId}` === id);
		if (jewel && placed?.takesPassives)
			return {
				id,
				kind: "jewelset",
				entries: [{ nodeId, text: rawItemText(jewel.item) }, ...placed.inside],
			};
		return jewel
			? {
					id,
					kind: "item",
					slot: `Jewel ${nodeId}`,
					guideText: rawItemText(jewel.item),
					...(placed ? { path: placed.path, inside: placed.inside } : {}),
				}
			: null;
	}
	if (id.startsWith("node:"))
		return { id, kind: "node", nodeId: Number(id.slice("node:".length)) };
	const group = GROUP_ROW.exec(id);
	if (group) {
		const replaces = groupPartners.get(id);
		return {
			id,
			kind: "group",
			guideGroup: Number(group[1]),
			...(replaces ? { replaces } : {}),
		};
	}
	const support = /^support:(\d+):(.+?)(?:#\d+)?$/.exec(id);
	return support
		? {
				id,
				kind: "support",
				guideGroup: Number(support[1]),
				name: support[2] as string,
			}
		: null;
}

/** `group:<guide group>` -> the user's paired group, both 1-based: the guide's version takes its place. */
export function groupPartners(
	guideGroups: SkillGroupFact[],
	userGroups: SkillGroupFact[],
	userFlags: UserFlags,
): Map<string, number> {
	const user = indexGroups(userGroups);
	const { guideForUser } = pairGroups(
		indexGroups(guideGroups),
		user,
		userFlags,
	);
	return new Map(
		user.flatMap((u) => {
			const guide = guideForUser.get(u.index);
			return guide ? [[`group:${guide.index + 1}`, u.index + 1] as const] : [];
		}),
	);
}

export type UsableInput = {
	engine: EngineHost;
	userId: number;
	guideXml: string;
	rows: Row[];
	units: ClassifiedUnit[];
	/** The loop request that measured each unit, by position in `units`. */
	unitRequests: readonly (string | undefined)[];
	loopRequests: readonly LoopRequest[];
	/** The guide's items where they are compared on the user's build. */
	guideItems: ItemsFacts;
	jewels: ReadonlyMap<string, JewelPlacement>;
	/** The user's group (1-based) each `group:` row stands against. */
	groupPartners: ReadonlyMap<string, number>;
	/** Asks the engine per change (R-08-recover): one it fails on is left out of the answer. */
	run: RunChanges;
	/** Measures loop requests as the ranked ones are (both stats, the same profile). */
	loop: (requests: LoopRequest[]) => Promise<LoopResult[]>;
	/** Measures `group:` rows as the ranked ones are, each with its main gem at another level. */
	groups: (
		levels: GroupLevel[],
	) => Promise<ReadonlyMap<string, Pick<UsableNow, "dpsPct" | "ehpPct">>>;
};

type Finding = Pick<ChangeResult, "needs" | "grantedBy"> & {
	usableNow?: UsableNow;
};

/** Whether a level usable now shows a gain: the larger change is up, by a printed decimal at least. */
const isGain = ({ dpsPct, ehpPct }: UsableNow): boolean =>
	!Number.isNaN(dpsPct) &&
	(Math.abs(dpsPct) > Math.abs(ehpPct) ? dpsPct : ehpPct) >= 0.05;

/** A lone gem level as the loop measures it, at the level the user can use now; undefined for any other change. */
function levelRequest(
	{ loopRequests }: UsableInput,
	{ id, usable }: ChangeResult,
): LoopRequest | undefined {
	const request = loopRequests.find((q) => q.id === id);
	const op = request?.kind === "gem" ? request.ops[0] : undefined;
	return usable && op?.kind === "gemLevel"
		? { id, kind: "gem", ops: [{ ...op, ...usable }] }
		: undefined;
}

/** Measures each gem level the user cannot use yet, lone or a group's, at the highest level they can; one without a gain is left out. */
async function measureUsableLevels(
	input: UsableInput,
	results: readonly ChangeResult[],
): Promise<Map<string, UsableNow>> {
	const usable = new Map(
		results.flatMap((r) => (r.usable ? [[r.id, r.usable] as const] : [])),
	);
	const requests = results.flatMap((r) => levelRequest(input, r) ?? []);
	const groups = [...usable].flatMap(([id, at]) => {
		const group = GROUP_ROW.exec(id);
		return group ? [{ guideGroup: Number(group[1]), ...at }] : [];
	});
	const measured = [
		...(requests.length > 0 ? await input.loop(requests) : []),
		...(groups.length > 0
			? [...(await input.groups(groups))].map(([id, pct]) => ({ id, ...pct }))
			: []),
	];
	const found = new Map<string, UsableNow>();
	for (const { id, dpsPct, ehpPct } of measured) {
		const at = usable.get(id);
		if (!at) continue;
		const { level, corruptLevel } = at;
		const now = {
			level,
			...(corruptLevel ? { corruptLevel } : {}),
			dpsPct,
			ehpPct,
		};
		if (isGain(now)) found.set(id, now);
	}
	return found;
}

/** The keys to add to a row or unit whose change leaves something unmet or needs an item; none otherwise. */
function marks(
	flags: readonly string[] | undefined,
	found: Finding | undefined,
): Omit<Usable, "place"> & { flags?: string[] } {
	if (!found) return {};
	const { needs, usableNow, grantedBy } = found;
	const text = needsText(needs);
	return {
		...(usableNow ? { usableNow } : {}),
		...(grantedBy ? { grantedBy } : {}),
		...(text === undefined ? {} : { needs, flags: [...(flags ?? []), text] }),
	};
}

/** `rows` and `units` with `grantedBy`, `usableNow`, and `needs` with its sentence as a flag; nothing else changes. */
export async function markUsable(
	input: UsableInput,
): Promise<{ rows: Row[]; units: ClassifiedUnit[] }> {
	const { engine, userId, guideXml, rows, units, unitRequests } = input;
	const measured = new Set(
		units.flatMap((u, i) =>
			u.measuredBy === "loop" ? [unitRequests[i] ?? ""] : [],
		),
	);
	const changes: ChangeRequest[] = input.loopRequests.filter((r) =>
		measured.has(r.id),
	);
	const asked = new Set(changes.map((c) => c.id));
	for (const row of rows) {
		if (row.zero || row.locked || asked.has(row.key)) continue;
		const request = rowRequest(
			row,
			input.guideItems,
			input.jewels,
			input.groupPartners,
		);
		if (request) changes.push(request);
	}
	const answers = await input.run(changes, async (left, baseline) => {
		const res = await engine.call<{ changes: unknown }>("requirements", {
			buildId: userId,
			xml: guideXml,
			changes: left,
			...(baseline ? { baseline } : {}),
		});
		return { units: asArray<ChangeResult>(res.changes) };
	});
	const results = answers.map(({ grantedBy, ...r }) => ({
		...r,
		needs: asArray<Need>(r.needs).map((n) => ({
			...n,
			piece: cleanText(n.piece),
		})),
		...(grantedBy
			? { grantedBy: { ...grantedBy, item: cleanText(grantedBy.item) } }
			: {}),
	}));
	const now = await measureUsableLevels(input, results);
	const found = new Map<string, Finding>(
		results.map(({ id, needs, grantedBy }) => {
			const usableNow = now.get(id);
			return [
				id,
				{
					needs,
					...(usableNow ? { usableNow } : {}),
					...(grantedBy ? { grantedBy } : {}),
				},
			];
		}),
	);
	return {
		rows: rows.map((r) => ({ ...r, ...marks(r.flags, found.get(r.key)) })),
		units: units.map((u, i) => {
			if (u.measuredBy === "loop")
				return { ...u, ...marks(u.flags, found.get(unitRequests[i] ?? "")) };
			// A tree path's rows are its passives, one by one.
			if (u.measuredBy !== "compare" || u.kind === "tree") return u;
			return { ...u, ...marks(u.flags, found.get(u.rowKeys[0] ?? "")) };
		}),
	};
}
