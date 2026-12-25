import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { compareRows } from "../../src/compare/rows.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-08-jewel-place item 6: Compare tries a jewel in every socket of the tree; one that gets its number in a single
// socket is only tried until it is known to do something.

const xml = (f: string, side: "guide" | "user") =>
	decodeShareCode(readFileSync(`tests/fixtures/${f}/${side}.txt`, "utf8"));

describe("jewels that get another number are not tried in every socket (R-08-jewel-place)", () => {
	let host: EngineHost;
	beforeAll(() => {
		host = new EngineHost();
	});
	afterAll(async () => {
		await host.shutdown();
	});

	// F4's user has no socket, F7's has one. "shown": the EHP rows read on their own, as in another weapon set.
	test.each([
		["F4", false],
		["F7", false],
		["F7", true],
	])(
		"[R-08-jewel-place] %s: the same jewels do something, and every other row is the same (EHP on its own: %s)",
		async (f, ehpAlone) => {
			const guide = xml(f, "guide");
			await host.call("load", { xml: xml(f, "user") });
			const { items } = await host.call<{
				items: { sockets?: { nodeId: number }[] };
			}>("facts", {});
			const rows = async (placed: string[]) =>
				(
					await compareRows(
						host,
						guide,
						undefined,
						ehpAlone ? (fn) => fn() : undefined,
						undefined,
						undefined,
						undefined,
						undefined,
						placed,
					)
				).rows;
			const full = await rows([]);
			const own = new Set(
				(items.sockets ?? []).map((j) => `jewel:${j.nodeId}`),
			);
			const swept = full
				.map((r) => r.key)
				.filter((k) => k.startsWith("jewel:") && !own.has(k));
			expect(swept.length).toBeGreaterThan(0);
			const cut = await rows(swept);
			const others = (all: typeof full) =>
				all.filter((r) => !swept.includes(r.key));
			const zero = (all: typeof full) =>
				all.filter((r) => swept.includes(r.key)).map((r) => [r.key, r.zero]);
			expect(others(cut)).toEqual(others(full));
			expect(zero(cut)).toEqual(zero(full));
			expect(zero(full).some(([, z]) => !z)).toBe(true);
		},
		300_000,
	);

	test("[R-08-jewel-place] F4: a jewel that finds no place keeps PoB2's own best socket number", async () => {
		const [guide, user] = [xml("F4", "guide"), xml("F4", "user")];
		const call = host.call.bind(host);
		const asked: [unknown, boolean][] = [];
		const answers: { results: { name: string; impact: number }[] }[] = [];
		host.call = (async (method: string, params: Record<string, unknown>) => {
			const answer = await call(method, params);
			if (method === "jewelPlaces")
				return {
					jewels: (params.jewels as { id: string }[]).map(({ id }) => ({
						id,
						places: [],
					})),
				};
			if (method === "comparePower" && !params.only) {
				asked.push([params.stat, Array.isArray(params.placed)]);
				answers.push(answer as (typeof answers)[number]);
			}
			return answer;
		}) as typeof host.call;
		const report = await compareReport(host, guide, user).finally(() => {
			host.call = call;
		});
		// F4's EHP is read in the player's other weapon set, so on its own.
		expect(asked).toEqual([
			["CombinedDPS", true],
			["TotalEHP", true],
			["CombinedDPS", false],
			["TotalEHP", false],
		]);
		const best = report.rows.filter((r) => r.name.endsWith("(best socket)"));
		expect(best.length).toBeGreaterThan(0);
		for (const [i, stat] of [
			[2, "dps"],
			[3, "ehp"],
		] as const)
			expect(best.map((r) => [r.name, r[stat]])).toEqual(
				best.map((r) => [
					r.name,
					answers[i]?.results.find((x) => x.name === r.name)?.impact ?? 0,
				]),
			);
	}, 300_000);
});
