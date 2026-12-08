import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { compareReport } from "../../src/compare/report.ts";
import { decodeShareCode } from "../../src/decode.ts";
import { EngineHost } from "../../src/engine/host.ts";

// R-17i + R-17j, local pair only (codes stay out of git): a public poe.ninja Unearth character
// (guide) vs another public poe.ninja character (user), both Gemling Legionnaire Unearth lvl 97,
// exported 2026-12-04.
// Expected values from the agy engine probe 2026-12-04 (local maintainer data, not in the repo):
// guide main skill Unearth (group 11) player CombinedDPS 14,575 and its Bone Crawler minion
// mainOutput.Minion.CombinedDPS 274,508 under the loaded config (CalcPerform.lua:1223-1228; the PoB2
// sidebar shows Minion stats, Build.lua:2572-2580; Compare's power stat sums player + Minion,
// Data.lua:204-209). Group overlap: Compare's group:14 row appends the guide's second Wolf Pack group
// (+11.38 % EHP) and the loop swaps the user's group-13 supports in place (+10.53 %); both together
// +11.85 %, so they are one difference. Written by Claude (calc ID: target test not by the implementer).
const localDir = process.env.POE2GC_LOCAL_DIR;
const DIR = localDir ? join(localDir, "unearth") : "";
const here = Boolean(localDir) && existsSync(join(DIR, "guide.txt"));

let engine: EngineHost | undefined;
let cached: Promise<Awaited<ReturnType<typeof compareReport>>> | undefined;
function runPair() {
	if (!cached) {
		engine = new EngineHost();
		cached = compareReport(
			engine,
			decodeShareCode(readFileSync(join(DIR, "guide.txt"), "utf8").trim()),
			decodeShareCode(readFileSync(join(DIR, "user.txt"), "utf8").trim()),
			{ preset: "pinnacle-boss" },
		);
	}
	return cached;
}
afterAll(async () => {
	await engine?.shutdown();
});

describe("[local] minion DPS and group-row claims on the Unearth pair", () => {
	test.skipIf(!here)(
		"[local] main skill carries its minion's DPS next to the player's (R-17i)",
		async () => {
			const c = (await runPair()) as unknown as {
				mainSkill: {
					guide: {
						CombinedDPS: number;
						minion: { name: string; CombinedDPS: number } | null;
					};
				};
			};
			expect(Math.round(c.mainSkill.guide.CombinedDPS)).toBe(14575);
			expect(c.mainSkill.guide.minion).not.toBeNull();
			expect(Math.round(c.mainSkill.guide.minion?.CombinedDPS ?? 0)).toBe(
				274508,
			);
		},
		600_000,
	);

	test.skipIf(!here)(
		"[local] a Compare group row for the same active skill as a loop support-set swap is claimed by that unit (R-17j)",
		async () => {
			const c = (await runPair()) as unknown as {
				unmappedRows: string[];
				units: { setKey?: string; rowKeys?: string[] }[];
			};
			const set = c.units.find((u) => u.setKey?.startsWith("gem-set-swap:13:"));
			expect(set, "Wolf Pack support-set unit").toBeDefined();
			expect(c.unmappedRows).not.toContain("group:14");
			expect(set?.rowKeys ?? [], "group:14 claimed by the set unit").toContain(
				"group:14",
			);
		},
		600_000,
	);
});
