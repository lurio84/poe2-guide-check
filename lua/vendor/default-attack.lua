-- R-36 (temporary): adapted from Path of Building PoE2, open PR #2761 ("Fix equipment and character
-- import issues following the 1.0 data export", src/Modules/ItemTools.lua itemLib.getDefaultSkills:
-- `skills[offType] or skills.Any`) (https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2).
-- At the pinned 868135a, CalcSetup.lua:1915-1916 looks up data.characterMeleeSkills[mainClass][offClass]
-- with no "Any" fallback, while Data/CharacterMeleeSkills.lua keys most main hands by off-hand "Any"
-- (Bow and Warstaff only have "Any"), so those weapons get no Default Attack and a spear with an
-- off-hand that has no own key gets no Spear Throw. Change: only the main-hand rule of that PR, as an
-- __index fallback on each main-hand table; the PR's shield off-hand skills are not added.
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

-- Installs the fallback once; returns the number of main-hand tables it applies to (0 when the pinned
-- PoB2 has no characterMeleeSkills table, e.g. an older pin).
function M.install()
	local melee = data and data.characterMeleeSkills
	if type(melee) ~= "table" then return 0 end
	local n = 0
	for _, offHandSkills in pairs(melee) do
		if type(offHandSkills) == "table" and rawget(offHandSkills, "Any") ~= nil and getmetatable(offHandSkills) == nil then
			setmetatable(offHandSkills, { __index = anyFallback })
			n = n + 1
		end
	end
	return n
end

return M
