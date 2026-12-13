-- R-36 (temporary): adapted from Path of Building PoE2, open PR #2761 ("Fix equipment and character
-- import issues following the 1.0 data export", src/Modules/ItemTools.lua itemLib.getDefaultSkills:
-- `skills[offType] or skills.Any`) (https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2).
-- At the pinned 868135a, CalcSetup.lua:1915-1916 looks up data.characterMeleeSkills[mainClass][offClass]
-- with no "Any" fallback, while Data/CharacterMeleeSkills.lua keys most main hands by off-hand "Any"
-- (Bow and Warstaff only have "Any"), so those weapons get no Default Attack and a spear with an
-- off-hand that has no own key gets no Spear Throw. Its getCharacterMeleeSkillClass (CalcSetup.lua:708-717)
-- also classes every shield but a buckler as "Unarmed", so a spear or one-hand sword with a targe, crest
-- or tower shield gets the empty-off-hand attack. Changes: the PR's main-hand rule, as an __index fallback
-- on each main-hand table, and the PR's shield classification (ItemTools.lua getCharacterMeleeSkillClass),
-- swapped in as that local of calcs.initEnv. The PR's off-hand shield skills are not added.
-- Remove when PoB2 merges #2761 and the pin moves past it (spec/R-36.md).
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

local function anyFallback(t, key)
	if key == "Any" then return nil end
	return rawget(t, "Any")
end

-- From PR #2761 ItemTools.lua: each shield class has its own key in Data/CharacterMeleeSkills.lua.
local function getCharacterMeleeSkillClass(item)
	local base = item and item.base
	if base and base.type == "Shield" then
		return base.tags.buckler and "Buckler" or base.tags.targe and "Targe" or base.tags.crest and "CrestShield" or "TowerShield"
	elseif base and base.weapon then
		return base.subType or base.type
	end
	return "Unarmed"
end

-- Replaces calcs.initEnv's getCharacterMeleeSkillClass upvalue; false when the pinned PoB2 has no such
-- local (an older pin, or one past #2761, which moved it to itemLib.getDefaultSkills).
local function installClassifier()
	local calcs = package.loaded["Modules.CalcBase"]
	if type(calcs) ~= "table" or type(calcs.initEnv) ~= "function" then
		if not pcall(require, "Modules.CalcSetup") then return false end
		calcs = package.loaded["Modules.CalcBase"]
	end
	if type(debug) ~= "table" or not debug.getupvalue or not debug.setupvalue then return false end
	local initEnv = type(calcs) == "table" and calcs.initEnv
	if type(initEnv) ~= "function" then return false end
	for i = 1, math.huge do
		local name, value = debug.getupvalue(initEnv, i)
		if name == nil then return false end
		if name == "getCharacterMeleeSkillClass" then
			if value ~= getCharacterMeleeSkillClass then
				debug.setupvalue(initEnv, i, getCharacterMeleeSkillClass)
			end
			return true
		end
	end
end

-- Installs both changes once; returns the number of main-hand tables given the fallback (0 when the
-- pinned PoB2 has no characterMeleeSkills table, e.g. an older pin) and whether the classifier was swapped.
function M.install()
	local melee = data and data.characterMeleeSkills
	if type(melee) ~= "table" then return 0, false end
	local n = 0
	for _, offHandSkills in pairs(melee) do
		if type(offHandSkills) == "table" and rawget(offHandSkills, "Any") ~= nil and getmetatable(offHandSkills) == nil then
			setmetatable(offHandSkills, { __index = anyFallback })
			n = n + 1
		end
	end
	return n, installClassifier()
end

return M
