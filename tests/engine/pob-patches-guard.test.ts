import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { runtimePaths } from "../../src/engine/paths.ts";

// R-04a-patch (spec/R-04a.md): the #2991 guard needs exactly one match of the upstream lines.
const modPath = resolve(
	dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
	"lua",
	"pob-patches.lua",
).replace(/\\/g, "/");

function patch(src: string): { ok: boolean; out: string } {
	const code = `local M = dofile(${JSON.stringify(modPath)})
local ok, res = pcall(M.patchCalcSetup2991, io.read("*a"))
io.write(ok and "OK\\n" or "ERR\\n", tostring(res))`;
	const r = spawnSync(runtimePaths().luajit, ["-e", code], {
		input: src,
		encoding: "utf8",
		timeout: 30_000,
	});
	expect(r.status).toBe(0);
	// Windows text-mode stdout writes CRLF.
	const [head, ...rest] = r.stdout.replace(/\r\n/g, "\n").split("\n");
	return { ok: head === "OK", out: rest.join("\n") };
}

const UPSTREAM =
	"\t\t\t\tif not cache or (cache.hash ~= rad.jewelHash) then\n\t\t\t\t\trefreshJewelStatCache(env)\n\t\t\t\tend\n";
const FIX =
	"\t\t\t\t\tcache = GlobalCache.cachedData[env.mode].radiusJewelData[rad.nodeId]\n";

describe("PoB2 #2991 patch guard (R-04a-patch)", () => {
	test("[R-04a] fails loudly naming #2991 when the upstream lines are absent", () => {
		const r = patch("local x = 1\nrefreshJewelStatCache(env)\n");
		expect(r.ok).toBe(false);
		expect(r.out).toContain("#2991");
		expect(r.out).toContain("found 0");
	});

	test("[R-04a] fails loudly when the upstream lines match more than once", () => {
		const r = patch(UPSTREAM + UPSTREAM);
		expect(r.ok).toBe(false);
		expect(r.out).toContain("#2991");
		expect(r.out).toContain("found 2");
	});

	test("[R-04a] re-reads the cache right after refreshJewelStatCache(env)", () => {
		const r = patch(`a\n${UPSTREAM}b\n`);
		expect(r.ok).toBe(true);
		expect(r.out).toBe(
			`a\n\t\t\t\tif not cache or (cache.hash ~= rad.jewelHash) then\n\t\t\t\t\trefreshJewelStatCache(env)\n${FIX}\t\t\t\tend\nb\n`,
		);
	});

	test("[R-04a] matches the pinned PoB2 Modules/CalcSetup.lua exactly once", () => {
		// Read in Lua ("rb"): piping the 128 KB file through Windows text-mode stdin is lossy.
		const file = join(runtimePaths().cwd, "Modules", "CalcSetup.lua").replace(
			/\\/g,
			"/",
		);
		const code = `local M = dofile(${JSON.stringify(modPath)})
local f = assert(io.open(${JSON.stringify(file)}, "rb")); local src = f:read("*a"); f:close()
local out = M.patchCalcSetup2991(src)
local _, n = out:gsub("refreshJewelStatCache%(env%)\\r?\\n\\t+cache = GlobalCache", "")
io.write(#out - #src, " ", n, " ", src:find("\\r\\n") and "crlf" or "lf")`;
		const r = spawnSync(runtimePaths().luajit, ["-e", code], {
			encoding: "utf8",
			timeout: 30_000,
		});
		expect(r.status, r.stderr).toBe(0);
		// The checkout may be CRLF; the inserted line keeps the file's line ending.
		const [delta, n, eol] = r.stdout.split(" ");
		expect(Number(n)).toBe(1);
		expect(Number(delta)).toBe(FIX.length + (eol === "crlf" ? 1 : 0));
	});
});
