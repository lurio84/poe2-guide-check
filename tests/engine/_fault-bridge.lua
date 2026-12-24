-- The real bridge with faults (tests/engine/loop-recover.test.ts). POE2GC_FAULT is a comma-separated list of
-- "<mutate kind>:<n>:<how>": the n-th mutation of that kind in this process leaves the build without its helmet,
-- "undo" when it is undone, "measure" as soon as it is made (and then throws). "stuck" is "undo", and the helmet
-- also goes from every configuration made afterwards.
local here = arg[0]:match("^(.*)[/\\]")
arg[0] = here .. "/../../lua/bridge.lua"

local faults = {}
for kind, n, how in (os.getenv("POE2GC_FAULT") or ""):gmatch("(%w+):(%d+):(%w+)") do
	faults[kind .. ":" .. n] = how
end

local origDofile = dofile
function dofile(path, ...)
	local res = origDofile(path, ...)
	if not path:find("mutate.lua", 1, true) then return res end
	local origNew = res.new
	res.new = function(deps)
		local engine = origNew(deps)
		local mutate, restore = engine.mutate, engine.restore
		local count, onUndo, stuck = {}, {}, false
		local function damage()
			deps.currentBuild().itemsTab.slots["Helmet"]:SetSelItemId(0)
			deps.recalc()
		end
		engine.mutate = function(p)
			count[p.kind] = (count[p.kind] or 0) + 1
			local how = faults[p.kind .. ":" .. count[p.kind]]
			local t = mutate(p)
			if how == "measure" then
				damage()
				error("injected failure\nwhile measuring")
			end
			if how then onUndo[t.token] = how end
			if stuck and p.kind == "configBatch" then damage() end
			return t
		end
		engine.restore = function(p)
			local out = restore(p)
			if onUndo[p.token] then
				stuck = onUndo[p.token] == "stuck"
				damage()
			end
			return out
		end
		return engine
	end
	return res
end

return origDofile(arg[0])
