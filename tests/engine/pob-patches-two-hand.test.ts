import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { EngineHost } from "../../src/engine/host.ts";
import { runtimePaths } from "../../src/engine/paths.ts";

// R-17r, R-08-weapon-pair (spec/R-04a.md "R-04a-patch"): the off-hand patch needs exactly one match of the
// upstream line. What it does to the numbers is in weapon-set-measure.test.ts and weapon-pair.test.ts.
const NAME = "pob2-off-hand-pair";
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
		`local ok, res = pcall(M.patchCalcSetupOffHand, io.read("*a"))
io.write(ok and "OK\\n" or "ERR\\n", tostring(res))`,
		src,
	);

const LINE =
	"\t\t\tlocal overrideTwoHand = override.repItem and override.repItem.base.type and not (env.data.weaponTypeInfo[override.repItem.base.type] or {}).oneHand";
const PATCHED =
	"\t\t\tif not poe2gcOffHandFits(build, override, slot, weaponFlagState) then goto continue end local overrideTwoHand = false";
/** The condition after the line, which PoB2 v0.28.0 rewrote. */
const CONDITIONS: Record<string, string> = {
	"v0.27.0":
		'\t\t\tif overrideTwoHand and override.repSlotName and override.repSlotName:match("^Weapon 1") and slotName:match("^Weapon 2") then',
	"v0.28.0":
		'\t\t\tif overrideTwoHand and override.repSlotName == defaultAttackSlots[env.weaponSet][1] and slotName:match("^Weapon 2") then',
};

describe("PoB2 off-hand patch guard (R-17r, R-08-weapon-pair)", () => {
	test("[R-17r] fails loudly naming the patch when the upstream line is absent or repeated", () => {
		const none = patch("local x = 1\n");
		expect(none).toMatch(/^ERR\n/);
		expect(none).toContain(NAME);
		expect(none).toContain("found 0");
		const twice = patch(`a\n${LINE}\n${LINE}\n`);
		expect(twice).toMatch(/^ERR\n/);
		expect(twice).toContain(NAME);
		expect(twice).toContain("found 2");
	});

	for (const [version, condition] of Object.entries(CONDITIONS)) {
		test(`[R-17r] replaces that line and nothing else (${version})`, () => {
			expect(patch(`a\n${LINE}\n${condition}\nb\n`)).toBe(
				`OK\na\n${PATCHED}\n${condition}\nb\n`,
			);
		});
	}

	test("[R-17r] matches the pinned PoB2 Modules/CalcSetup.lua exactly once", () => {
		// Read in Lua ("rb"): piping the 128 KB file through Windows text-mode stdin is lossy.
		const file = join(runtimePaths().cwd, "Modules", "CalcSetup.lua");
		const added = run(`local f = assert(io.open(${lua(file)}, "rb"))
local src = f:read("*a"); f:close()
io.write(#M.patchCalcSetupOffHand(src) - #src)`);
		expect(Number(added)).toBe(PATCHED.length - LINE.length);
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
