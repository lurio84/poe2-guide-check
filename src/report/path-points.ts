/** R-11-path-points: two paths can share travel nodes, and a passive is paid for once. */
import { sharedSetPoints } from "../diff/tree.ts";

type NodeSets = Record<"guide" | "user", Record<string, 1 | 2 | 3>>;

type PathLike = { build: "guide" | "user"; points: number; nodeIds: number[] };

/** Per path, in the order given, the points no path of the same build above it already takes. */
export function newPathPoints(paths: readonly PathLike[]): number[] {
	const taken = { guide: new Set<number>(), user: new Set<number>() };
	return paths.map(({ build, nodeIds }) => {
		const before = taken[build].size;
		for (const id of nodeIds) taken[build].add(id);
		return taken[build].size - before;
	});
}

/** The Points cell: the path's own points and, when some are shared, how many are new. */
export const pointsCell = (
	points: number,
	fresh: number | undefined,
): string =>
	fresh === undefined || fresh === points
		? String(points)
		: `${points} (${fresh} new)`;

/** The total under the table, as PoB2 counts points; undefined when it is the sum of the Points column. */
export function pathPointsNote(
	paths: readonly PathLike[],
	nodeSets?: NodeSets,
): string | undefined {
	let twoSets = false;
	const parts = (["guide", "user"] as const).flatMap((build) => {
		const rows = paths.filter((p) => p.build === build);
		const listed = rows.reduce((n, p) => n + p.points, 0);
		const passives = new Set(rows.flatMap((p) => p.nodeIds));
		const inSet = [0, 0, 0];
		for (const id of passives) {
			const set = nodeSets?.[build][String(id)];
			if (set) inSet[set - 1] = (inSet[set - 1] ?? 0) + 1;
		}
		const shared = sharedSetPoints(inSet);
		if (shared > 0) twoSets = true;
		const total = passives.size - shared;
		return total === listed
			? []
			: [
					`all ${build === "guide" ? "guide paths" : "your own paths"} together take ${total} points, not ${listed}`,
				];
	});
	if (parts.length === 0) return undefined;
	const why = twoSets
		? " One point pays for a passive in each weapon set."
		: "";
	return `Paths share points: ${parts.join("; ")}. "New" counts the passives the paths above do not already take.${why}`;
}
