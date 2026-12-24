/** R-11-path-points: two paths can share travel nodes, and a passive is paid for once. */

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

/** The total under the table; undefined when no path shares a passive. */
export function pathPointsNote(
	paths: readonly (PathLike & { newPoints?: number })[],
): string | undefined {
	const parts = (["guide", "user"] as const).flatMap((build) => {
		const rows = paths.filter((p) => p.build === build);
		const listed = rows.reduce((n, p) => n + p.points, 0);
		const fresh = rows.reduce((n, p) => n + (p.newPoints ?? p.points), 0);
		return fresh === listed
			? []
			: [`all ${build} paths together take ${fresh} points, not ${listed}`];
	});
	return parts.length === 0
		? undefined
		: `Paths share passives: ${parts.join("; ")}. "New" counts what the paths above do not already take.`;
}
