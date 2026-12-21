import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { presetMutation } from "../../src/config/presets.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-10a: expected numbers come from the 2026-12-02 engine probe (spec/R-10.md), except where marked assumed.
// Probed at 868135a (2026-12-13, same steps through the host, 1.0 data): the preset values are the tool's
// output. Each build's as-saved base before the preset equals the maintainer's GUI dump at 868135a.
// Moved off the 0.5 fixtures F1/F2 on 2026-12-21; values from the engine probe at the current pin. No 1.0
// fixture moves DPS or EHP when pinnacle turns its flasks/charms on, so that case gives the F7 guide's
// first charm (saved off) an "Also grants 46 Guard" line in memory, the line that moved the F1 guide.
const KEYS = ["CombinedDPS", "TotalEHP"];
type Out = Record<string, number>;
const rel = (a: number, b: number) =>
	b === 0 ? Math.abs(a) : Math.abs(a - b) / Math.abs(b);
const file = (f: string, side: string) => `tests/fixtures/${f}/${side}.txt`;

// In-memory copy of the build with one line appended to the item saved in `slot` (fixture untouched).
function withSlotItemLine(xml: string, slot: string, line: string): string {
	const id = new RegExp(
		`<Slot\\b[^>]*\\bitemId="(\\d+)"[^>]*\\bname="${slot}"|<Slot\\b[^>]*\\bname="${slot}"[^>]*\\bitemId="(\\d+)"`,
	).exec(xml);
	const itemId = id?.[1] ?? id?.[2];
	const open = new RegExp(`<Item\\b[^>]*\\bid="${itemId}"[^>]*>`).exec(xml);
	if (!itemId || itemId === "0" || !open) throw new Error(`no ${slot} item`);
	const at = xml.indexOf("<", open.index + open[0].length);
	return `${xml.slice(0, at).replace(/\s*$/, "")}\n${line}\n${xml.slice(at)}`;
}

describe.skipIf(!["F6", "F7"].every((f) => existsSync(file(f, "user"))))(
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
			edit: (xml: string) => string = (xml) => xml,
		) {
			await host.call("load", {
				xml: edit(decodeShareCode(readFileSync(file(f, side), "utf8"))),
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

		test("[R-10] mapping numbers on F6 guide and user (user flasks already on)", async () => {
			const g = await under("F6", "guide", "mapping");
			// F6 guide flasks/charms are off when loaded; mapping turns them on.
			expect(g.out.CombinedDPS).toBeCloseTo(4481.68, 1);
			expect(g.out.TotalEHP).toBeCloseTo(16370.76, 1);
			const u = await under("F6", "user", "mapping");
			expect(u.out.CombinedDPS).toBeCloseTo(7603.08, 1);
			expect(u.out.TotalEHP).toBeCloseTo(43345.2, 1);
		}, 600_000);

		test("[R-10] pinnacle turns on F7 guide flasks/charms and restores them", async () => {
			const guard = (xml: string) => {
				const out = withSlotItemLine(xml, "Charm 1", "Also grants 46 Guard");
				expect(out).not.toBe(xml);
				return out;
			};
			const g = await under("F7", "guide", "pinnacle-boss", guard);
			// probed: pinnacle keys alone leave the F7 guide unchanged (37254.57), so only the charm toggle moves EHP.
			expect(g.base.TotalEHP).toBeCloseTo(37254.57, 1);
			expect(g.out.TotalEHP).toBeCloseTo(37260.72, 1);
			const u = await under("F7", "user", "pinnacle-boss");
			expect(u.out.CombinedDPS).toBeCloseTo(52.91, 1);
			expect(u.out.TotalEHP).toBeCloseTo(48495.26, 1);
		}, 600_000);
	},
);
