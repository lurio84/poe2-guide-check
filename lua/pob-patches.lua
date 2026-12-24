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

-- Off-hand next to a replaced main hand in Compare/loop swaps (Modules/CalcSetup.lua ~1265 at fe64d19, ~1297 at
-- v0.28.0): PoB2 drops the off-hand of every weapon set, and only for a main hand its weaponTypeInfo does not call
-- one-handed, so a quiver stays next to a wand while a sceptre (no weaponTypeInfo entry) or a Giant's Blood that
-- comes from an item loses a legal off-hand. PoB2's own ItemsTab:IsItemValidForSlot decides instead
-- (R-17r, R-08-weapon-pair).
M.CALCSETUP_OFFHAND_NAME = "pob2-off-hand-pair"
local UPSTREAM_OFFHAND = "(\n\t\t\t)local overrideTwoHand = [^\n]*%.oneHand%f[\r\n]"

-- The keystones that let PoB2 accept a pair it otherwise refuses: IsItemValidForSlot's flag, the modDB flag, the name.
M.PAIR_KEYSTONES = {
	{ key = "giantsBlood", flag = "GiantsBlood", name = "Giant's Blood" },
	{ key = "instrumentsOfPower", flag = "InstrumentsOfPower", name = "Instruments of Power" },
	{ key = "lordOfTheWilds", flag = "LordOfTheWilds", name = "Lord of the Wilds" },
	{ key = "arcaneArchery", flag = "ArcaneArchery", name = "Arcane Archery" },
}

--- The pair keystones the loaded build has after its last full calc, from the tree, the ascendancy or an item.
function M.pairFlags(build)
	local env = build.calcsTab and build.calcsTab.mainEnv
	local flags = {}
	for _, k in ipairs(M.PAIR_KEYSTONES) do
		flags[k.key] = env and env.modDB:Flag(nil, k.flag) and true or false
	end
	return flags
end

--- Whether `item` itself gives one of the pair keystones (Treefingers: Giant's Blood).
function M.givesPairKeystone(item)
	for _, name in ipairs(item and item.baseModList and item.baseModList:List(nil, "Keystone") or {}) do
		for _, k in ipairs(M.PAIR_KEYSTONES) do
			if k.name == name then return true end
		end
	end
	return false
end

--- Whether PoB2 lets `offItem` sit in `offSlot` next to `mainItem` (nil = empty hand) in `mainSlot`.
function M.pairFits(itemsTab, mainSlot, mainItem, offSlot, offItem, flags)
	local TMP = -1 -- IsItemValidForSlot takes the main hand by item id
	assert(itemsTab.items[TMP] == nil, "pob-patches: temporary item id in use")
	itemsTab.items[TMP] = mainItem
	local ok, fits = pcall(itemsTab.IsItemValidForSlot, itemsTab, offItem, offSlot,
		{ [mainSlot] = { selItemId = mainItem and TMP or 0 } }, flags)
	itemsTab.items[TMP] = nil
	if not ok then error(fits, 0) end
	return fits and true or false
end

--- False when `slot` is the off-hand (or a jewel socket of it) of the weapon set whose main hand `override`
--- replaces, and PoB2 refuses that pair. `treeFlags` are the calc pass's own keystones, which know passives this
--- pass adds; the loaded build's add those that come from items.
function M.offHandFits(build, override, slot, treeFlags)
	local tab = build.itemsTab
	local rep = override.repSlotName and tab.slots[override.repSlotName]
	local off = slot.parentSlot or slot
	if not rep or baseWeaponSlotName(rep.slotName) ~= "Weapon 1" or baseWeaponSlotName(off.slotName) ~= "Weapon 2"
			or rep.weaponSet ~= off.weaponSet then
		return true
	end
	local offItem = tab.items[off.selItemId]
	if not offItem then return true end
	local flags = M.pairFlags(build)
	for _, k in ipairs(M.PAIR_KEYSTONES) do
		flags[k.key] = flags[k.key] or treeFlags[k.key] or false
	end
	return M.pairFits(tab, rep.slotName, override.repItem, off.slotName, offItem, flags)
end

--- Returns the patched CalcSetup.lua source; raises an error naming the patch unless the upstream line matches once.
function M.patchCalcSetupOffHand(src)
	assert(type(src) == "string", "pob-patches: CalcSetup source must be a string")
	local out, n = src:gsub(UPSTREAM_OFFHAND, function(indent)
		return indent .. "if not poe2gcOffHandFits(build, override, slot, weaponFlagState) then goto continue end"
			.. " local overrideTwoHand = false"
	end)
	if n ~= 1 then
		error("pob-patches: PoB2 off-hand patch (" .. M.CALCSETUP_OFFHAND_NAME .. ") expected exactly one match "
			.. "of the overrideTwoHand line in Modules/CalcSetup.lua, found " .. n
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
	poe2gcOffHandFits = M.offHandFits -- a global: the patched chunk cannot see this module
	local patched = M.patchCalcSetupOffHand(M.patchCalcSetup2991(readFile("Modules/CalcSetup.lua")))
	local chunk, err = load_(patched, "@Modules/CalcSetup.lua")
	if not chunk then
		error("pob-patches: patched Modules/CalcSetup.lua failed to compile: " .. tostring(err), 0)
	end
	package.preload["Modules.CalcSetup"] = chunk
	return { M.CALCSETUP_2991_NAME, M.CALCSETUP_OFFHAND_NAME }
end

return M
