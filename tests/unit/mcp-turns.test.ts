import { expect, test } from "vitest";
import { inTurn } from "../../src/mcp/turns.ts";

test("[R-12] a call waits for the one before it, also when that one fails", async () => {
	const log: string[] = [];
	const work =
		(name: string, fails = false) =>
		async () => {
			log.push(`${name} starts`);
			await new Promise((r) => setTimeout(r, 5));
			log.push(`${name} ends`);
			if (fails) throw new Error(name);
			return name;
		};
	const calls = [inTurn(work("a")), inTurn(work("b", true)), inTurn(work("c"))];
	const ends = await Promise.allSettled(calls);
	expect(ends.map((e) => e.status)).toEqual([
		"fulfilled",
		"rejected",
		"fulfilled",
	]);
	expect(log).toEqual(
		["a", "b", "c"].flatMap((n) => [`${n} starts`, `${n} ends`]),
	);
});
