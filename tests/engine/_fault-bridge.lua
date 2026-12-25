-- The real bridge with faults (tests/engine/loop-recover.test.ts). POE2GC_FAULT is a comma-separated list of
-- "<mutate kind>:<n>:<how>": the n-th mutation of that kind in this process leaves the build without its helmet,
-- "undo" when it is undone, "measure" as soon as it is made (and then throws). "stuck" is "undo", and the helmet
-- also goes from every configuration made afterwards. "crash" makes PoB's own calculation throw when the mutation is
-- made. The second mutate engine is the one of lua/usable.lua: its kinds are "requirements/<kind>". "jewelPlaces:<n>:measure"
-- makes the n-th number of a jewel tried in a socket throw. "read/<function>:<n>:measure" makes the n-th call of that
-- function of lua/condition-check.lua or lua/facts.lua throw. "swap/<slot without spaces>/<word>:<n>:measure" makes the
-- n-th calculation throw that has an item with that word in its name in that slot (with a preset: the first mutation sets it up).
local here = arg[0]:match("^(.*)[/\\]")
arg[0] = here .. "/../../lua/bridge.lua"

local faults = {}
for kind, n, how in (os.getenv("POE2GC_FAULT") or ""):gmatch("([%w/]+):(%d+):(%w+)") do
	faults[kind .. ":" .. n] = how
end

local origDofile = dofile
function dofile(path, ...)
	local res = origDofile(path, ...)
	local origNew = type(res) == "table" and res.new
	local reads = { "read", "keepOnly", "missingQuestSpirit" }
	if path:find("condition-check.lua", 1, true) or path:find("facts.lua", 1, true) then
		for _, name in ipairs(reads) do
			local fn, n = res[name], 0
			if fn and (name == "missingQuestSpirit") == (path:find("facts.lua", 1, true) ~= nil) then
				res[name] = function(b, ...)
					n = n + 1
					if faults["read/" .. name .. ":" .. n] then error("injected failure\nin " .. name) end
					return fn(b, ...)
				end
			end
		end
	end
	if path:find("usable.lua", 1, true) then
		res.new = function(deps)
			local loopPct, n = deps.loopPct, 0
			deps.loopPct = function(...)
				n = n + 1
				if faults["jewelPlaces:" .. n] then error("injected failure\nin a socket") end
				return loopPct(...)
			end
			return origNew(deps)
		end
	end
	if not path:find("mutate.lua", 1, true) then return res end
	local engines, swaps, watched = 0, {}, nil
	-- Importing the guide puts PoB's own getMiscCalculator back, so the check goes in after it.
	local function watchSwaps(tab)
		if tab.watchedImport then return end
		tab.watchedImport = tab.ImportBuild
		tab.ImportBuild = function(self, ...)
			local ok = self:watchedImport(...)
			local orig = self.calcs.getMiscCalculator
			if orig == watched then return ok end
			watched = function(...)
				local calcFunc, base = orig(...)
				return function(override, ...)
					local item = override and override.repSlotName and override.repItem
					for word in (item and item.name or ""):gmatch("%w+") do
						local key = "swap/" .. override.repSlotName:gsub(" ", "") .. "/" .. word
						swaps[key] = (swaps[key] or 0) + 1
						if faults[key .. ":" .. swaps[key]] then error("injected failure\nin " .. key) end
					end
					return calcFunc(override, ...)
				end, base
			end
			self.calcs.getMiscCalculator = watched
			return ok
		end
	end
	res.new = function(deps)
		engines = engines + 1
		local prefix = engines == 2 and "requirements/" or ""
		local recalc, crash = deps.recalc, false
		deps.recalc = function()
			if not crash then return recalc() end
			crash = false
			local calcs = deps.currentBuild().calcsTab
			calcs.BuildOutput = function() error("injected crash\nin the calculation") end
			local ok, res = pcall(recalc)
			calcs.BuildOutput = nil -- the class's own again
			if not ok then error(res, 0) end
			return res
		end
		local engine = origNew(deps)
		local mutate, restore = engine.mutate, engine.restore
		local count, onUndo, stuck = {}, {}, false
		local function damage()
			deps.currentBuild().itemsTab.slots["Helmet"]:SetSelItemId(0)
			deps.recalc()
		end
		engine.mutate = function(p)
			count[p.kind] = (count[p.kind] or 0) + 1
			local how = faults[prefix .. p.kind .. ":" .. count[p.kind]]
			watchSwaps(deps.currentBuild().compareTab)
			crash = how == "crash"
			local t = mutate(p)
			if how == "measure" then
				damage()
				error("injected failure\nwhile measuring")
			end
			if how == "undo" or how == "stuck" then onUndo[t.token] = how end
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
