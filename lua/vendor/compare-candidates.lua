-- Adapted from Path of Building PoE2 at 601768b (https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2):
-- src/Classes/CompareTab.lua (ComparePowerBuilder's per-category candidate guards and row names) and
-- src/Modules/Build.lua (buildMode:AddDisplayStatList's "is this sidebar line shown" guard).
-- Change: only the candidate list is mirrored; nothing is computed here. Every candidate the builder
-- would consider is returned with a stable key, `evaluated = false` when the builder skips it before
-- computing (empty modKey, same-name item, empty or already-present socket group, support already in
-- the primary's main group), and the row name the builder would give it (escapes left for the caller).
--
-- Copyright (c) 2016 David Gowor
--
-- Permission is hereby granted, free of charge, to any person obtaining a copy
-- of this software and associated documentation files (the "Software"), to deal
-- in the Software without restriction, including without limitation the rights
-- to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
-- copies of the Software, and to permit persons to whom the Software is
-- furnished to do so, subject to the following conditions:
--
-- The above copyright notice and this permission notice shall be included in all
-- copies or substantial portions of the Software.
--
-- THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
-- IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
-- FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
-- AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
-- LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
-- OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
-- SOFTWARE.

local M = {}

local CLUSTER_NODE_OFFSET = 65536 -- CompareTab.lua:20

local function add(list, category, key, evaluated, name)
	list[#list + 1] = { category = category, key = key, evaluated = evaluated and true or false, name = name }
end

local function stripColors(s) -- CompareTab.lua ComparePowerBuilder, config section
	return (s:gsub("%^%x", ""):gsub("%^x%x%x%x%x%x%x", ""))
end

local function treeNodes(list, tab, primary, entry)
	local compareNodes = entry.spec and entry.spec.allocNodes or {}
	local primaryNodes = primary.spec and primary.spec.allocNodes or {}
	local ids = {}
	for nodeId in pairs(compareNodes) do
		if type(nodeId) == "number" and nodeId < CLUSTER_NODE_OFFSET and not primaryNodes[nodeId] then
			local pNode = primary.spec.nodes[nodeId]
			if pNode and (pNode.type == "Normal" or pNode.type == "Notable" or pNode.type == "Keystone")
					and not pNode.ascendancyName then
				ids[#ids + 1] = nodeId
			end
		end
	end
	table.sort(ids)
	for _, nodeId in ipairs(ids) do
		local pNode = primary.spec.nodes[nodeId]
		add(list, "Tree", "node:" .. nodeId, pNode.modKey ~= "", pNode.dn)
	end
end

local function baseSlots(list, tab, primary, entry)
	local slots = { "Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt", "Flask 1", "Flask 2", "Charm 1", "Charm 2", "Charm 3", "Charm 4", "Charm 5", "Charm 6" }
	if tab:ShouldShowRing3(entry) then table.insert(slots, 10, "Ring 3") end
	for _, slotName in ipairs(slots) do
		local cSlot = entry.itemsTab and entry.itemsTab.slots[slotName]
		local cItem = cSlot and entry.itemsTab.items[cSlot.selItemId]
		local pSlot = primary.itemsTab and primary.itemsTab.slots[slotName]
		local pItem = pSlot and primary.itemsTab.items[pSlot.selItemId]
		if cItem then
			local evaluated = cItem.raw and not (pItem and pItem.name == cItem.name)
			add(list, "Item", "slot:" .. slotName, evaluated, (cItem.name or "Unknown") .. ", " .. slotName)
		end
	end
end

-- Unique key: `base` the first time, `base#2`, `base#3`, ... for later candidates with the same base
-- (a config var PoB lists twice, a support gem socketed twice), numbered in the builder's order.
local function uniqueKey(seen, base)
	local n = (seen[base] or 0) + 1
	seen[base] = n
	return n == 1 and base or (base .. "#" .. n)
end

local function jewels(list, tab, primary, entry)
	-- An unallocated socket's jewel is tried in every primary jewel socket; with none, nothing is
	-- computed (CompareTab.lua ComparePowerBuilder, jewel section: primaryJewelSockets).
	local primarySockets = 0
	for _, slot in ipairs(primary.itemsTab.orderedSlots) do
		if slot.nodeId and primary.spec.nodes[slot.nodeId] then primarySockets = primarySockets + 1 end
	end
	for _, j in ipairs(tab:GetJewelComparisonSlots(entry)) do
		if j.cItem then
			local evaluated = j.cItem.raw and not (j.pItem and j.pItem.name == j.cItem.name)
				and (j.pNodeAllocated or primarySockets > 0)
			local label = j.pNodeAllocated and j.label or (j.label .. " (best socket)")
			add(list, "Item", "jewel:" .. j.nodeId, evaluated, (j.cItem.name or "Unknown") .. ", " .. label)
		end
	end
end

local function skillGroups(list, tab, primary, entry)
	local cGroups = entry.skillsTab and entry.skillsTab.socketGroupList or {}
	local pGroups = primary.skillsTab and primary.skillsTab.socketGroupList or {}
	local pSignatures = {}
	for _, group in ipairs(pGroups) do pSignatures[tab:GetSocketGroupSignature(group)] = true end
	for i, cGroup in ipairs(cGroups) do
		local sig = tab:GetSocketGroupSignature(cGroup)
		add(list, "Skill gem", "group:" .. i, sig ~= "" and not pSignatures[sig], tab:GetSocketGroupLabel(cGroup))
	end
end

local function supportGems(list, tab, primary, entry)
	local cMainGroup = entry.skillsTab and entry.skillsTab.socketGroupList[entry.mainSocketGroup]
	local pMainGroup = primary.skillsTab and primary.skillsTab.socketGroupList[primary.mainSocketGroup]
	if not (cMainGroup and pMainGroup) then return end
	local pSupportNames = {}
	for _, gem in ipairs(pMainGroup.gemList or {}) do
		local ge = tab:GetGemGrantedEffect(gem)
		if ge and ge.support then
			local name = ge.name or gem.nameSpec
			if name then pSupportNames[name] = true end
		end
	end
	-- Every support entry is a candidate, duplicates included (the builder evaluates each one).
	local seen = {}
	for _, cGem in ipairs(cMainGroup.gemList or {}) do
		local ge = tab:GetGemGrantedEffect(cGem)
		if ge and ge.support then
			local name = ge.name or cGem.nameSpec
			if name then
				local key = uniqueKey(seen, "support:" .. entry.mainSocketGroup .. ":" .. name)
				-- PoB tries a disabled one too, but it changes nothing, so the builder drops it as zero.
				add(list, "Support gem", key, cGem.enabled and not pSupportNames[name], name)
			end
		end
	end
end

local function config(list, tab, primary, entry)
	local pInput = primary.configTab.input or {}
	local cInput = entry.configTab.input or {}
	-- Every configOptions entry is a candidate, like the builder's loop; a var listed twice
	-- (conditionEnemyExitedPresenceRecently at 601768b) gets `config:<var>` then `config:<var>#2`.
	local seen = {}
	for _, varData in ipairs(tab.configOptions) do
		if varData.var and varData.apply and varData.type ~= "text" then
			local pVal, cVal = pInput[varData.var], cInput[varData.var]
			local pNorm, cNorm = tab:NormalizeConfigVals(varData, pVal, cVal)
			if pNorm ~= cNorm then
				local displayName = (varData.label or varData.var):gsub(":$", "")
				local name = displayName .. "  (" .. stripColors(tab:FormatConfigValue(varData, pVal))
					.. " -> " .. stripColors(tab:FormatConfigValue(varData, cVal)) .. ")"
				add(list, "Config", uniqueKey(seen, "config:" .. varData.var), true, name)
			end
		end
	end
end

-- Every candidate ComparePowerBuilder considers for `compareEntry` against `primaryBuild`, in the
-- builder's own order (tree nodes ascending by id), as { category, key, evaluated, name }.
function M.candidates(primaryBuild, compareEntry, categories)
	local tab = primaryBuild.compareTab
	local list = {}
	if categories.treeNodes then treeNodes(list, tab, primaryBuild, compareEntry) end
	if categories.items then
		baseSlots(list, tab, primaryBuild, compareEntry)
		jewels(list, tab, primaryBuild, compareEntry)
	end
	if categories.skillGems then skillGroups(list, tab, primaryBuild, compareEntry) end
	if categories.supportGems then supportGems(list, tab, primaryBuild, compareEntry) end
	if categories.config then config(list, tab, primaryBuild, compareEntry) end
	return list
end

-- Stat keys among `keys` with a sidebar line shown for the minion or the player
-- (buildMode:RefreshStatList / AddDisplayStatList's guard: skill flag, then condFunc or nonzero, and
-- not hideStat). Compare's damage power stats add player and minion values, so either line counts.
local function shownStats(statList, actor, want, shown, out)
	if not (statList and actor and actor.output) then return end
	local ms = actor.mainSkill
	local flags = ms and ms.activeEffect and ms.activeEffect.statSet and ms.activeEffect.statSet.skillFlags or {}
	for _, sd in ipairs(statList) do
		if sd.stat and want[sd.stat] and not shown[sd.stat] and not sd.childStat and not sd.hideStat
				and (not sd.flag or flags[sd.flag]) then
			local v = actor.output[sd.stat]
			if v and ((sd.condFunc and sd.condFunc(v, actor.output)) or (not sd.condFunc and v ~= 0)) then
				shown[sd.stat] = true
				out[#out + 1] = sd.stat
			end
		end
	end
end

function M.sidebarStats(build, keys)
	local want = {}
	for _, k in ipairs(keys) do want[k] = true end
	local env = build.calcsTab.mainEnv
	local shown, out = {}, {}
	if env.minion then shownStats(build.minionDisplayStats, env.minion, want, shown, out) end
	shownStats(build.displayStats, env.player, want, shown, out)
	return out
end

return M
