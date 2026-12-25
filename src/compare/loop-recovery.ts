/**
 * R-08-recover (spec/R-08-recover.md): when the engine fails on one change, only that change is lost. The bridge
 * says which one it was and marks the build as unusable, so the host loads it again before its next call; the
 * changes that were open on it are made again here and the loop goes on with the changes left.
 */
import { EngineError, type EngineHost } from "../engine/host.ts";
import type {
	ClassifiedUnit,
	FailedChange,
	LoopRequest,
	LoopResult,
	Row,
} from "./types.ts";

type Mutation = { kind: string } & Record<string, unknown>;

/** What the report says about a change that failed. */
export const FAILED_NOTE = "Path of Building failed on this change";

export type OpenMutations = {
	/** Runs `fn` with `mutation` made on the build, then undoes it. When `fn` fails, its error is the one thrown. */
	during: <T>(mutation: Mutation, fn: () => Promise<T>) => Promise<T>;
	/** Makes every open change again, oldest first, on the build as loaded. */
	redo: () => Promise<void>;
};

export function openMutations(
	engine: Pick<EngineHost, "call">,
	buildId: number,
): OpenMutations {
	const open: { mutation: Mutation; token: number }[] = [];
	const make = async (mutation: Mutation) =>
		(await engine.call<{ token: number }>("mutate", { buildId, ...mutation }))
			.token;
	const undo = (token: number) => engine.call("restore", { buildId, token });
	return {
		during: async (mutation, fn) => {
			const entry = { mutation, token: await make(mutation) };
			open.push(entry);
			let result: Awaited<ReturnType<typeof fn>>;
			try {
				result = await fn();
			} catch (err) {
				await undo(entry.token).catch(() => {});
				throw err;
			} finally {
				open.pop();
			}
			await undo(entry.token);
			return result;
		},
		redo: async () => {
			for (const entry of open) entry.token = await make(entry.mutation);
		},
	};
}

/** The numbers the loop starts from; after a reload they must be the same. */
export type LoopBaseline = { dps?: number; ehp: number; also?: number };

type UnitFailure<R> = {
	unit: string;
	units: R[];
	baseline: LoopBaseline;
};

/** The bridge's word that one unit failed; undefined for any other error (a time-out names no unit). */
function unitFailure<R>(err: unknown): UnitFailure<R> | undefined {
	const data = (err as { data?: Partial<UnitFailure<R>> } | null)?.data;
	return typeof data?.unit === "string" && data.baseline !== undefined
		? {
				unit: data.unit,
				units: data.units ?? [],
				baseline: data.baseline,
			}
		: undefined;
}

/** The engine's own words: the first line, without the folders of the Lua file it names. */
export const engineMessage = (err: unknown): string =>
	(err instanceof Error ? err.message : String(err))
		.replace(/\n[\s\S]*$/, "")
		.replace(/^.*[\\/](?=[^\\/]+\.lua:\d+: )/, "");

type Change = { id: string };

/** Runs the loop over `requests`; a change the engine fails on is left out and the rest go on. */
export async function measureLoop<
	Q extends Change = LoopRequest,
	R extends Change = LoopResult,
>(
	mutations: OpenMutations,
	requests: readonly Q[],
	call: (
		units: readonly Q[],
		baseline: LoopBaseline | undefined,
	) => Promise<{ units: R[] }>,
): Promise<{ results: R[]; failed: FailedChange[] }> {
	const results: R[] = [];
	const failed: FailedChange[] = [];
	let left = requests;
	let baseline: LoopBaseline | undefined;
	for (;;) {
		try {
			results.push(...(await call(left, baseline)).units);
			return { results, failed };
		} catch (err) {
			const lost = unitFailure<R>(err);
			const at = left.findIndex((u) => u.id === lost?.unit);
			if (lost === undefined || at === -1) throw err;
			results.push(...lost.units);
			failed.push({ id: lost.unit, error: engineMessage(err) });
			baseline ??= lost.baseline;
			left = left.slice(at + 1);
			// Also when nothing is left: the call checks the baseline of the build that goes on.
			await mutations.redo();
		}
	}
}

/** `changes` without the ones that failed. */
export function withoutFailed<T extends Change>(
	changes: readonly T[],
	failed: readonly FailedChange[],
): T[] {
	const lost = new Set(failed.map((f) => f.id));
	return changes.filter((c) => !lost.has(c.id));
}

export type RunChanges = ReturnType<typeof changeRunner>;

/**
 * Every engine call of the report that answers per change goes through this: it asks for the changes that have not
 * failed yet, and the ones that fail now join `failed`.
 */
export function changeRunner(mutations: OpenMutations, failed: FailedChange[]) {
	return async <Q extends Change, R extends Change>(
		requests: readonly Q[],
		call: Parameters<typeof measureLoop<Q, R>>[2],
	): Promise<R[]> => {
		const run = await measureLoop<Q, R>(
			mutations,
			withoutFailed(requests, failed),
			call,
		);
		failed.push(...run.failed);
		return run.results;
	};
}

/**
 * The Compare rows without those whose number is not the change's: a slot or socket whose own measurement failed,
 * the rows in `failedRows` (one the engine failed on, a group with a support change that failed: `failedGroupRows` of
 * `classifyUnits`), and a socket the loop measured on its own (R-08-kept-passives).
 */
export function withoutReplacedRows(
	rows: Row[],
	units: readonly ClassifiedUnit[],
	failedRows: readonly string[] = [],
): Row[] {
	const keys = new Set(failedRows);
	for (const u of units) {
		if (u.kind !== "item" && u.kind !== "jewel") continue;
		const failed =
			u.measuredBy === "none" && u.reason === "other" && u.note === FAILED_NOTE;
		// The slot of an unplaced charm is the guide's: the row of that name is another charm's.
		if (u.kind === "item" && failed && !u.unplaced) keys.add(`slot:${u.slot}`);
		if (
			u.kind === "jewel" &&
			(failed || (u.measuredBy === "loop" && !u.setKey))
		)
			keys.add(`jewel:${u.nodeId}`);
	}
	return keys.size === 0 ? rows : rows.filter((r) => !keys.has(r.key));
}

/**
 * Runs an engine reading the report can do without: undefined when Path of Building failed on it, with the open
 * changes made again if the build has to be loaded again. A time-out, a lost engine and a build that comes back
 * different still stop the report.
 */
export async function orLost<T>(
	mutations: Pick<OpenMutations, "redo">,
	fn: () => Promise<T>,
): Promise<T | undefined> {
	try {
		return await fn();
	} catch (err) {
		if (
			!(err instanceof EngineError) ||
			err.code !== -32000 ||
			err.message.includes("after loading the build again")
		)
			throw err;
		const data = err.data as { rollbackFailed?: unknown } | undefined;
		if (data?.rollbackFailed === true) await mutations.redo();
		return undefined;
	}
}
