-- R-11l (spec/R-11.md): how much of an EHP loss is resistances. A change that loses EHP and leaves one of the four
-- resistances the sidebar shows lower is calculated once more with exactly the lost points back, added the way PoB2 adds a
-- line of its Custom Modifiers box ("+45% to Fire Resistance").
local ELEMENTS = { "Fire", "Cold", "Lightning", "Chaos" }
local LEAST = -0.95 -- prints as -1.0 %

local M = {}

function M.shown(out)
	local res = {}
	for i, element in ipairs(ELEMENTS) do res[i] = out[element .. "Resist"] or 0 end
	return res
end

-- `before`: M.shown of the build without the change; `out`: PoB2's output with it, `ehpPct` its EHP change. `again` calculates
-- the change once more and returns its output; `pctOf(output)` is an output's EHP change against the build as it is.
-- Returns { before, after, backPct }, without `backPct` when PoB2 fails on the second calculation; nil when no resistance is lost.
function M.read(b, before, out, ehpPct, again, pctOf)
	if ehpPct > LEAST then return nil end
	local after, lines = M.shown(out), {}
	for i, element in ipairs(ELEMENTS) do
		local lost = math.ceil(before[i] - after[i])
		if lost > 0 then lines[#lines + 1] = "+" .. lost .. "% to " .. element .. " Resistance" end
	end
	if #lines == 0 then return nil end
	local list = b.configTab.modList
	local own = #list
	for _, line in ipairs(lines) do
		local mods, extra = modLib.parseMod(line)
		assert(mods and not extra, "PoB2 does not read " .. line)
		for _, mod in ipairs(mods) do list:AddMod(modLib.setSource(mod, "Custom:Resistances back")) end
	end
	local ok, res = pcall(function() return pctOf(again()) end)
	for i = #list, own + 1, -1 do list[i] = nil end
	if not ok and type(res) == "table" then error(res, 0) end -- the change could not be rolled back
	return { before = before, after = after, backPct = ok and res or nil }
end

return M
