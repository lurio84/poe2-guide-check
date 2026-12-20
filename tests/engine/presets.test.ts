import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { presetMutation } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-10a: expected numbers come from the 2026-12-02 engine probe (spec/R-10.md), except where marked assumed.
// Probed at 868135a (2026-12-13, same steps through the host, 1.0 data): the preset values are the tool's
// output. Each build's as-saved base before the preset equals the maintainer's GUI dump at 868135a.
const KEYS = ["CombinedDPS", "TotalEHP"];
type Out = Record<string, number>;
const rel = (a: number, b: number) =>
	b === 0 ? Math.abs(a) : Math.abs(a - b) / Math.abs(b);
const file = (f: string, side: string) => `tests/fixtures/${f}/${side}.txt`;

describe.skipIf(!["F1", "F2"].every((f) => existsSync(file(f, "user"))))(
	"scenario presets (R-10)",
	() => {
		let host: EngineHost;
		beforeAll(() => {
			host = new EngineHost();
		});
		afterAll(async () => {
			await host.shutdown();
		});
		async function under(
			f: string,
			side: string,
			preset: "pinnacle-boss" | "mapping",
		) {
			await host.call("load", {
				xml: decodeShareCode(readFileSync(file(f, side), "utf8")),
			});
			const base = (await host.call<{ output: Out }>("calc", { keys: KEYS }))
				.output;
			const m = await host.call<{ token: number }>(
				"mutate",
				presetMutation(preset),
			);
			const out = (await host.call<{ output: Out }>("calc", { keys: KEYS }))
				.output;
			await host.call("restore", { token: m.token });
			const after = (await host.call<{ output: Out }>("calc", { keys: KEYS }))
				.output;
			for (const k of KEYS)
				expect(
					rel(after[k] ?? Number.NaN, base[k] ?? Number.NaN),
					`${f}/${side} ${k} restored`,
				).toBeLessThanOrEqual(1e-6);
			return { base, out };
		}

		test("[R-10] mapping numbers on F2 guide and user (user flasks already on)", async () => {
			const g = await under("F2", "guide", "mapping");
			// F2 guide flasks/charms are off when loaded. At 868135a turning them on moved no DPS/EHP; at 3d6df1a its
			// "Also grants 113 Guard" charm counts (PoB2 #2739), so the mapping EHP below includes it.
			expect(g.out.CombinedDPS).toBeCloseTo(24841008.35, 1); // fe64d19 (#2932 DPS + #2951 quests): was 27249630.22; 601768b: 30645083.34
			expect(g.out.TotalEHP).toBeCloseTo(133389.09, 1); // fe64d19 (#2932 DPS + #2951 quests): was 160247.98; probed at 3d6df1a (868135a: 160207.93, PoB2 #2739); 601768b: 144591.45
			const u = await under("F2", "user", "mapping");
			expect(u.out.CombinedDPS).toBeCloseTo(761968.46, 1); // fe64d19 (#2932 DPS + #2951 quests): was 837823.87; 601768b: 1252680.78
			expect(u.out.TotalEHP).toBeCloseTo(67734.99, 1); // fe64d19 (#2932 DPS + #2951 quests): was 95567.57; 601768b: 86707.1
		}, 600_000);

		test("[R-10] pinnacle turns on F1 guide flasks/charms and restores them", async () => {
			const g = await under("F1", "guide", "pinnacle-boss");
			// assumed: pinnacle keys alone leave F1 guide unchanged (probe), so only the flask/charm toggle moves EHP.
			expect(g.out.TotalEHP).toBeCloseTo(38447.41, 1); // fe64d19 (#2951): was 52147.6; probed at 3d6df1a (868135a: 51833.5; PoB2 #2739, Charm 3 "Also grants 46 Guard"); 601768b: 57626.66
			const u = await under("F1", "user", "pinnacle-boss");
			expect(u.out.CombinedDPS).toBeCloseTo(3317.79, 1); // fe64d19 (#2951): was 3540.68; 601768b: 2570.96
			expect(u.out.TotalEHP).toBeCloseTo(19095.1, 1); // fe64d19 (#2951): was 29391.8; 601768b: 32021.42
		}, 600_000);
	},
);
