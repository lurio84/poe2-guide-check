-- R-16: PoB2's ComparePowerBuilder read in one stat or two. The builder works in one stat and calculates every change for
-- it, so a second stat costs all of them again. Here it calculates once: what each calculation gives in the second stat is
-- written down, and a second run of the same builder gets those numbers, in the same order, instead of calculating.
local OUT_OF_STEP = "ComparePowerBuilder's second reading asks for other changes than its first"

local M = {}

local function changeOf(override)
	local item = override.repItem
	return { slot = override.repSlotName, item = item, raw = item and item.raw, node = next(override.addNodes or {}) }
end

-- Rows of the compared build `entry` for `stat` and, if given, for `also` (nil without it). `start(calcFunc, base)` gets
-- the builder's calculator and returns the one to use. Both lists name an item by the object the first run made of it.
function M.read(b, entry, categories, stat, also, start)
	local tab, calcsTab = b.compareTab, b.calcsTab
	local calcs = tab.calcs
	local calculator = calcs.getMiscCalculator
	local base
	local calls, builds = {}, {} -- the calculator's answers; the build calculated with a group, support or config line added

	local function calculateBuild(...)
		local ok, fn, out = pcall(calculator, ...)
		builds[#builds + 1] = { ok = ok, err = not ok and fn, impact = ok and calcsTab:CalculatePowerStat(also, out, base) }
		if not ok then error(fn, 0) end
		return fn, out
	end

	local function calculate(...)
		calcs.getMiscCalculator = calculator
		local fn
		fn, base = calculator(...)
		fn = start(fn, base)
		if not also then return fn, base end
		calcs.getMiscCalculator = calculateBuild
		return function(override, ...)
			local call = changeOf(override) -- before it: a calculation writes into its override
			calcs.getMiscCalculator = calculator -- an item equipped for real (R-08-granted) calculates the build too
			local out = fn(override, ...)
			calcs.getMiscCalculator = calculateBuild
			call.impact = calcsTab:CalculatePowerStat(also, out, base)
			calls[#calls + 1] = call
			return out
		end, base
	end

	local function readAgain()
		coroutine.running = function() end -- the app counts the builder's changes by it (browser/lua/prelude.lua)
		local nCalls, nBuilds, firstItem = 0, 0, {}
		calcs.getMiscCalculator = function()
			calcs.getMiscCalculator = function()
				nBuilds = nBuilds + 1
				local build = assert(builds[nBuilds], OUT_OF_STEP)
				if not build.ok then error(build.err, 0) end
				return nil, build
			end
			return function(override)
				nCalls = nCalls + 1
				local call, asked = calls[nCalls], changeOf(override)
				assert(call and call.slot == asked.slot and call.raw == asked.raw and call.node == asked.node, OUT_OF_STEP)
				if asked.item then firstItem[asked.item] = call.item end
				return call
			end, base
		end
		calcsTab.CalculatePowerStat = function(_, _, answer) return answer.impact end
		tab:ComparePowerBuilder(entry, also, categories)
		assert(nCalls == #calls and nBuilds == #builds, OUT_OF_STEP)
		for _, r in ipairs(tab.comparePowerResults) do r.itemObj = firstItem[r.itemObj] end
		return tab.comparePowerResults
	end

	local rows, alsoRows
	local running = coroutine.running
	calcs.getMiscCalculator = calculate
	local ok, err = pcall(function()
		tab:ComparePowerBuilder(entry, stat, categories)
		rows = tab.comparePowerResults
		if also then alsoRows = readAgain() end
	end)
	coroutine.running = running
	calcs.getMiscCalculator = calculator
	calcsTab.CalculatePowerStat = nil -- the class's own again
	if not ok then error(err, 0) end
	return rows, alsoRows
end

return M
