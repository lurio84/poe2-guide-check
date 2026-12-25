/**
 * R-12-turns (spec/R-12.md): the engine holds one player's build at a time, and clients may call the tool again
 * before the first answer. A call waits for the ones before it, however they end.
 */
let last: Promise<unknown> = Promise.resolve();

export function inTurn<T>(work: () => Promise<T>): Promise<T> {
	const mine = last.then(work);
	last = mine.catch(() => undefined);
	return mine;
}
