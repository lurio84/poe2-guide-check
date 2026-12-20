-- PoB2 source patches applied at load (spec/R-04a.md "R-04a-patch"). Each patch requires exactly one match
-- of the upstream text and fails loudly otherwise; a PoB2 pin bump that fixes the bug upstream removes it.
-- Loaded by path from lua/bridge.lua (native LuaJIT and the browser Lua 5.2 build); cwd is <pob2>/src.

local M = {}

local load_ = loadstring or load

-- PoB2 issue #2991 (Modules/CalcSetup.lua ~221-224 at fe64d19): after refreshJewelStatCache(env) the local
-- `cache` is not re-read, so the first Normal/Notable node visited in a radius jewel's radius gets none of
-- its mods (the visit order comes from pairs(), so LuaJIT and Lua 5.2 differ).
M.CALCSETUP_2991_NAME = "pob2-2991-radius-jewel-cache"
local UPSTREAM_2991 = "(\t\t\t\tif not cache or %(cache%.hash ~= rad%.jewelHash%) then\r?\n"
	.. "\t\t\t\t\trefreshJewelStatCache%(env%)(\r?\n))"
local INSERT_2991 = "\t\t\t\t\tcache = GlobalCache.cachedData[env.mode].radiusJewelData[rad.nodeId]"

--- Returns the patched CalcSetup.lua source; raises an error naming #2991 unless the upstream lines match once.
function M.patchCalcSetup2991(src)
	assert(type(src) == "string", "pob-patches: CalcSetup source must be a string")
	local out, n = src:gsub(UPSTREAM_2991, function(block, eol)
		return block .. INSERT_2991 .. eol
	end)
	if n ~= 1 then
		error("pob-patches: PoB2 #2991 patch (" .. M.CALCSETUP_2991_NAME .. ") expected exactly one match of the "
			.. "refreshJewelStatCache block in Modules/CalcSetup.lua, found " .. n
			.. "; check whether the PoB2 pin fixed #2991 upstream and drop or update the patch", 0)
	end
	return out
end

local function readFile(path)
	local f, err = io.open(path, "rb")
	if not f then error("pob-patches: cannot read " .. path .. ": " .. tostring(err), 0) end
	local s = f:read("*a")
	f:close()
	return s
end

--- Reads, patches and compiles Modules/CalcSetup.lua now (so a mismatch is a startup error before PoB
--- launches), then registers it as package.preload["Modules.CalcSetup"] (Modules/Calcs.lua requires it).
--- Returns the list of applied patch names.
function M.install()
	local patched = M.patchCalcSetup2991(readFile("Modules/CalcSetup.lua"))
	local chunk, err = load_(patched, "@Modules/CalcSetup.lua")
	if not chunk then
		error("pob-patches: PoB2 #2991 patched Modules/CalcSetup.lua failed to compile: " .. tostring(err), 0)
	end
	package.preload["Modules.CalcSetup"] = chunk
	return { M.CALCSETUP_2991_NAME }
end

return M
