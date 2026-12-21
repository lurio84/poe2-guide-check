import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-06: mutate -> calc -> restore N times per kind on each fixture's user build (the side R-08 mutates).
// 10 cycles day to day (a broken undo fails on the first); `npm run flip` and the weekly CI run
// set 100, which is what SPEC R-06 asks before the ID counts as passing.
const CYCLES = Number(process.env.POE2GC_R06_CYCLES ?? 10);
if (!Number.isInteger(CYCLES) || CYCLES < 1)
	throw new Error(
		`POE2GC_R06_CYCLES must be a positive integer, got "${process.env.POE2GC_R06_CYCLES}"`,
	);
// F5 and F6 are left out: the node/gem targets this test picks are no-op mutations on them, so `changed` would not test a restore.
const FIXTURES = ["F4", "F7"].map((f) => `tests/fixtures/${f}/user.txt`);
const KINDS = ["gem", "config", "node", "item"] as const;
type Output = Record<string, number>;

function worstDrift(
	base: Output,
	after: Output,
): { key: string; drift: number } {
	let worst = { key: "", drift: 0 };
	for (const key of new Set([...Object.keys(base), ...Object.keys(after)])) {
		const a = after[key];
		const b = base[key];
		if (a === undefined || b === undefined)
			return { key, drift: Number.POSITIVE_INFINITY };
		const drift = b === 0 ? Math.abs(a) : Math.abs(a - b) / Math.abs(b);
		if (drift > worst.drift) worst = { key, drift };
	}
	return worst;
}

describe.skipIf(!FIXTURES.every((f) => existsSync(f)))(
	"restore integrity (R-06)",
	() => {
		let host: EngineHost;
		const recalcMs: number[] = [];
		beforeAll(() => {
			host = new EngineHost();
		});
		afterAll(async () => {
			recalcMs.sort((a, b) => a - b);
			console.error(
				`[R-06] median recalc ${recalcMs[recalcMs.length >> 1]} ms over ${recalcMs.length} recalcs`,
			);
			await host.shutdown();
		});

		for (const file of FIXTURES) {
			test(`[R-06] ${file}: ${CYCLES}x mutate/calc/restore per kind keeps every output within 1e-6`, async () => {
				await host.call("load", {
					xml: decodeShareCode(readFileSync(file, "utf8")),
				});
				const base = (
					await host.call<{ output: Output }>("calc", { nested: true })
				).output;
				const targets =
					await host.call<Record<string, Record<string, unknown>>>("targets");
				for (const kind of KINDS) {
					const target = targets[kind];
					expect(target, `${file} has a ${kind} target`).toBeDefined();
					let changed = false;
					for (let i = 0; i < CYCLES; i++) {
						const m = await host.call<{ token: number; recalcMs: number }>(
							"mutate",
							{ kind, ...target },
						);
						const mutated = (
							await host.call<{ output: Output }>("calc", { nested: true })
						).output;
						if (i === 0) changed = worstDrift(base, mutated).drift > 1e-6;
						const r = await host.call<{ recalcMs: number }>("restore", {
							token: m.token,
						});
						recalcMs.push(m.recalcMs, r.recalcMs);
					}
					const after = (
						await host.call<{ output: Output }>("calc", { nested: true })
					).output;
					const w = worstDrift(base, after);
					expect(
						w.drift,
						`${file} ${kind}: ${w.key} drifted`,
					).toBeLessThanOrEqual(1e-6);
					expect(
						changed,
						`${file} ${kind}: mutation changed no output, so the check proves nothing`,
					).toBe(true);
				}
			}, 900_000);
		}
	},
);
