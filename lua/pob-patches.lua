-- PoB2 source patches applied at load (spec/R-04a.md "R-04a-patch"). Each patch requires exactly one match
-- of the upstream text and fails loudly otherwise; a PoB2 pin bump that fixes the bug upstream removes it.
-- Loaded by path from lua/bridge.lua (native LuaJIT and the browser Lua 5.2 build); cwd is <pob2>/src.

local M = {}

local load_ = loadstring or load

-- PoB2 issue #2991 (Modules/CalcSetup.lua ~221-224 at fe64d19, still there at 60e8e7c4): after
-- refreshJewelStatCache(env) the local `cache` is not re-read, so the first Normal/Notable node visited in a
-- radius jewel's radius gets none of its mods (the visit order comes from pairs(), so LuaJIT and Lua 5.2 differ).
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

-- Two-handed main hand in Compare/loop swaps (Modules/CalcSetup.lua ~1298 at 60e8e7c4): with a two-handed
-- `repItem` in the active set's "Weapon 1" slot every "Weapon 2" slot is skipped, the off-hands of the other
-- weapon sets included, and in another set's "Weapon 1" slot none is (PoB2 #2987, v0.28.0; before it, all were
-- skipped in both cases). Only the off-hand of the replaced slot's own set must go (R-17r).
-- `slot.weaponSet` is 1 for the normal slots, 2 for Swap and 3 for Set 3, their jewel sockets included.
M.CALCSETUP_TWOHAND_NAME = "pob2-two-hand-off-hand-set"
local UPSTREAM_TWOHAND = "(\n\t\t\tif overrideTwoHand and )override%.repSlotName == defaultAttackSlots%[env%.weaponSet%]%[1%]"
	.. "( and slotName:match%(\"%^Weapon 2\"%))( then)"
local MAIN_TWOHAND = "override.repSlotName and override.repSlotName:match(\"^Weapon 1\")"
local INSERT_TWOHAND = " and slot.weaponSet == build.itemsTab.slots[override.repSlotName].weaponSet"

--- Returns the patched CalcSetup.lua source; raises an error naming the patch unless the upstream line matches once.
function M.patchCalcSetupTwoHand(src)
	assert(type(src) == "string", "pob-patches: CalcSetup source must be a string")
	local out, n = src:gsub(UPSTREAM_TWOHAND, function(head, cond, tail)
		return head .. MAIN_TWOHAND .. cond .. INSERT_TWOHAND .. tail
	end)
	if n ~= 1 then
		error("pob-patches: PoB2 two-handed off-hand patch (" .. M.CALCSETUP_TWOHAND_NAME .. ") expected exactly one match "
			.. "of the overrideTwoHand condition in Modules/CalcSetup.lua, found " .. n
			.. "; check whether the PoB2 pin fixed it upstream and drop or update the patch", 0)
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
	local patched = M.patchCalcSetupTwoHand(M.patchCalcSetup2991(readFile("Modules/CalcSetup.lua")))
	local chunk, err = load_(patched, "@Modules/CalcSetup.lua")
	if not chunk then
		error("pob-patches: patched Modules/CalcSetup.lua failed to compile: " .. tostring(err), 0)
	end
	package.preload["Modules.CalcSetup"] = chunk
	return { M.CALCSETUP_2991_NAME, M.CALCSETUP_TWOHAND_NAME }
end

return M
