-- poe2-guide-check: the lines of an item, passive or gem that Path of Building marks as not counted (spec R-11m).
-- An item or passive line PoB could not read whole has a non-empty `extra`, and then PoB adds none of it (Item.lua,
-- PassiveTree.lua ProcessStats); a gem line is one whose stat is in no stat map (GemTooltip.lua). Own code.

local M = {}

local function asArray(t)
	return setmetatable(t, { __jsontype = "array" })
end

-- The game breaks a long sentence in two lines, and PoB reads each on its own. `before` and `line` are
-- { text, whether PoB leaves it out }. A line PoB reads whole is a sentence, so the next one does not go on from it: a
-- saved code can hold the second half of a mod under another mod. In v0.28.1 one mod is read whole up to its "until".
local JOINS = {}
for word in ("a an and as by for from if in of on or per that the to when while with"):gmatch("%a+") do JOINS[word] = true end

local function continues(before, line)
	local text = line[1]:gsub("^Bonded: ", "")
	if not before[2] then return text:match("^until ") ~= nil end
	return text:match("^%l") ~= nil or (line[2] and JOINS[before[1]:match("(%a+)$") or ""] == true)
end

-- `lines`: { text, whether PoB leaves it out } in their order. The sentences left out in part or whole, or nil.
local function sentences(lines)
	local all = {}
	for _, line in ipairs(lines) do
		local text = StripEscapes(line[1]):gsub("%s+", " "):gsub("^ ", ""):gsub(" $", "")
		if text:match("^===") then text = "" end -- a note its author wrote among the mods, "=== ... ==="
		local last = all[#all]
		if last and text ~= "" and continues(last, { text, line[2] }) then
			last[1] = last[1] .. " " .. text:gsub("^Bonded: ", "")
			last[2] = last[2] or line[2]
		elseif text ~= "" then
			all[#all + 1] = { text, line[2] }
		end
	end
	local out = {}
	for _, line in ipairs(all) do
		if line[2] then out[#out + 1] = line[1] end
	end
	return out[1] and asArray(out) or nil
end

local function unread(extra)
	return type(extra) == "string" and extra:match("%a") ~= nil
end

-- `linesOf(list)` gives the lines of one of the item's lists as the report shows them.
function M.ofItem(item, linesOf)
	local lines = {}
	for _, list in ipairs({ "enchantModLines", "runeModLines", "implicitModLines", "explicitModLines" }) do
		-- A charm's or flask's own lines are what using it does, which PoB shows apart.
		if not (list == "implicitModLines" and (item.type == "Charm" or item.type == "Flask")) then
			for _, shown in ipairs(linesOf(item[list])) do lines[#lines + 1] = { shown.line, unread(shown.modLine.extra) } end
		end
	end
	return sentences(lines)
end

function M.ofNode(node)
	local lines = {}
	for i, line in ipairs(node.sd or {}) do
		local mod = (node.mods or {})[i]
		if mod then lines[#lines + 1] = { line, not mod.combined and (not mod.list or unread(mod.extra)) } end
	end
	return sentences(lines)
end

-- As the gem's tooltip reads it. A stat set PoB cannot describe has no lines.
function M.ofGem(build, gem)
	local data = gem.gemData
	local effects = { data and data.grantedEffect or gem.grantedEffect }
	for _, effect in ipairs(data and data.additionalGrantedEffects or {}) do effects[#effects + 1] = effect end
	local env = build.calcsTab and build.calcsTab.mainEnv
	local altQuality = env and env.modDB:Flag(nil, "GemlingQuality")
	local out, seen = {}, {}
	for _, effect in ipairs(effects) do
		for _, set in ipairs(effect.statSets or {}) do
			local ok, stats, lines, statOf = pcall(function()
				local stats = calcLib.buildSkillInstanceStats(gem.displayEffect or gem, effect, set, altQuality)
				return stats, build.data.describeStats(stats, set.statDescriptionScope)
			end)
			for _, line in ipairs(ok and lines or {}) do
				local stat = statOf[line]
				if stat and stats[stat] ~= 0 and not (set.statMap[stat] or build.data.skillStatMap[stat]) and not seen[line] then
					seen[line] = true
					out[#out + 1] = { line, true }
				end
			end
		end
	end
	local texts = {}
	for i, line in ipairs(out) do texts[i] = (StripEscapes(line[1]):gsub("%s+", " ")) end
	return texts[1] and asArray(texts) or nil
end

return M
