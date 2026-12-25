import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

// R-17r (spec/R-17.md, spec/R-04a.md "R-04a-patch"): the two-handed off-hand patch needs exactly one match
// of the upstream line. What it does to the numbers is in weapon-set-measure.test.ts.
const NAME = "pob2-two-hand-off-hand-set";
const lua = (path: string) => JSON.stringify(path.replace(/\\/g, "/"));
const modPath = resolve(
	dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
	"lua",
	"pob-patches.lua",
);

function run(body: string, input = ""): string {
	const r = spawnSync(
		runtimePaths().luajit,
		["-e", `local M = dofile(${lua(modPath)})\n${body}`],
		{ input, encoding: "utf8", timeout: 30_000 },
	);
	expect(r.status, r.stderr).toBe(0);
	// Windows text-mode stdout writes CRLF.
	return r.stdout.replace(/\r\n/g, "\n");
}
const patch = (src: string) =>
	run(
		`local ok, res = pcall(M.patchCalcSetupTwoHand, io.read("*a"))
io.write(ok and "OK\\n" or "ERR\\n", tostring(res))`,
		src,
	);

// The upstream line since PoB2 #2987 (v0.28.0), and the main-hand test the patch puts in its place.
const UPSTREAM_MAIN =
	"override.repSlotName == defaultAttackSlots[env.weaponSet][1]";
const ANY_MAIN =
	'override.repSlotName and override.repSlotName:match("^Weapon 1")';
const cond = (main: string) =>
	`\t\t\tif overrideTwoHand and ${main} and slotName:match("^Weapon 2")`;
const COND = cond(UPSTREAM_MAIN);
const SAME_SET =
	" and slot.weaponSet == build.itemsTab.slots[override.repSlotName].weaponSet";

describe("PoB2 two-handed off-hand patch guard (R-17r)", () => {
	test("[R-17r] fails loudly naming the patch when the upstream line is absent or repeated", () => {
		const none = patch("local x = 1\n");
		expect(none).toMatch(/^ERR\n/);
		expect(none).toContain(NAME);
		expect(none).toContain("found 0");
		const twice = patch(`a\n${COND} then\n${COND} then\n`);
		expect(twice).toMatch(/^ERR\n/);
		expect(twice).toContain(NAME);
		expect(twice).toContain("found 2");
	});

	test("[R-17r] tests every main hand and the same set, and changes nothing else", () => {
		expect(patch(`a\n${COND} then\nb\n`)).toBe(
			`OK\na\n${cond(ANY_MAIN)}${SAME_SET} then\nb\n`,
		);
	});

	test("[R-17r] matches the pinned PoB2 Modules/CalcSetup.lua exactly once", () => {
		// Read in Lua ("rb"): piping the 128 KB file through Windows text-mode stdin is lossy.
		const file = join(runtimePaths().cwd, "Modules", "CalcSetup.lua");
		const added = run(`local f = assert(io.open(${lua(file)}, "rb"))
local src = f:read("*a"); f:close()
io.write(#M.patchCalcSetupTwoHand(src) - #src)`);
		expect(Number(added)).toBe(
			ANY_MAIN.length - UPSTREAM_MAIN.length + SAME_SET.length,
		);
	});

	test("[R-17r] stats lists every load patch", async () => {
		const host = new EngineHost();
		try {
			const s = await host.call<{ patches: string[] }>("stats");
			expect(s.patches).toEqual(["pob2-2991-radius-jewel-cache", NAME]);
		} finally {
			await host.shutdown();
		}
	}, 120_000);
});
