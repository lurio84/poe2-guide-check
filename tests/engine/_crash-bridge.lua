-- The real bridge, except that PoB's own calculation throws when a change puts on an item whose text holds
-- "Test Crash" (tests/engine/item-swap-crash.test.ts).
local here = arg[0]:match("^(.*)[/\\]")
arg[0] = here .. "/../../lua/bridge.lua"

local origDofile = dofile
function dofile(path, ...)
	local res = origDofile(path, ...)
	if not path:find("mutate.lua", 1, true) then return res end
	local origNew = res.new
	res.new = function(deps)
		local recalc, crash = deps.recalc, false
		deps.recalc = function()
			if not crash then return recalc() end
			crash = false
			local calcs = deps.currentBuild().calcsTab
			calcs.BuildOutput = function() error("injected crash\nin the calculation") end
			local ok, err = pcall(recalc)
			calcs.BuildOutput = nil -- the class's own again
			if not ok then error(err, 0) end
			return err
		end
		local engine = origNew(deps)
		local mutate = engine.mutate
		engine.mutate = function(p)
			crash = type(p.text) == "string" and p.text:find("Test Crash", 1, true) ~= nil
			return mutate(p)
		end
		return engine
	end
	return res
end

return origDofile(arg[0])
