/**
 * R-06: which undo tokens belong to each build's latest load. When the engine loses that load, undoing one of them
 * asks for nothing: the next load is the build before any change. A token of an earlier load was lost before that,
 * and its owner must hear `unknown token`.
 */
export class UndoTokens {
	private readonly byBuild = new Map<number, Set<unknown>>();

	/** The engine has just loaded the build: every token given out for it before is gone. */
	loaded(buildId: number): void {
		this.byBuild.set(buildId, new Set());
	}

	forget(buildId: number): void {
		this.byBuild.delete(buildId);
	}

	/** Follows an answered call: `mutate` gives a token out, `restore` uses it up. */
	answered(method: string, params: unknown, result: unknown): void {
		const { buildId, token } = (params ?? {}) as Record<string, unknown>;
		const open = this.byBuild.get(buildId as number);
		if (method === "mutate")
			open?.add((result as { token?: unknown } | null)?.token);
		if (method === "restore") open?.delete(token);
	}

	/** Uses up the token `restore` was called with; false when the build's latest load did not give it out. */
	take(params: unknown): boolean {
		const { buildId, token } = (params ?? {}) as Record<string, unknown>;
		return this.byBuild.get(buildId as number)?.delete(token) ?? false;
	}
}
