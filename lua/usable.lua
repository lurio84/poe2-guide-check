-- R-08-jewel-place (spec/R-08-usable.md): a guide jewel measured in the sockets the user has or can reach.
-- Nothing here writes to stdout; every temporary change to the build is undone.

local M = {}

local function array(t) return setmetatable(t, { __jsontype = "array" }) end

function M.new(deps)
	local currentBuild, loopPct = deps.currentBuild, deps.loopPct

	local function label(item) return item.title or item.name end

	local function newItem(text)
		local item = new("Item"):Item(text)
		item:NormaliseQuality()
		return item
	end

	-- Runs `fn` with the guide's jewels (`inside`) in the sockets another jewel grants; undone afterwards.
	local function withInside(b, inside, fn)
		local saved = {}
		local ok, res = pcall(function()
			for k, e in ipairs(inside or {}) do
				local slot = assert(b.itemsTab.sockets[e.nodeId], "no jewel socket " .. tostring(e.nodeId))
				local item, id = newItem(e.text), -1000 - k
				saved[k] = { slot = slot, sel = slot.selItemId, jewel = b.spec.jewels[e.nodeId], id = id }
				item.id = id
				b.itemsTab.items[id] = item
				slot.selItemId, b.spec.jewels[e.nodeId] = id, id
			end
			return fn()
		end)
		for _, v in ipairs(saved) do
			v.slot.selItemId, b.spec.jewels[v.slot.nodeId] = v.sel, v.jewel
			b.itemsTab.items[v.id] = nil
		end
		if not ok then error(res, 0) end
		return res
	end

	local methods = {}

	-- The jewel sockets to try: the user's allocated ones, or the unallocated ones the fewest points away.
	local function socketsFor(b, item, reach)
		local out, best = {}, math.huge
		for _, slot in ipairs(b.itemsTab.orderedSlots) do
			local node = slot.nodeId and b.spec.nodes[slot.nodeId]
			if node and b.itemsTab:IsItemValidForSlot(item, slot.slotName) then
				local alloc = b.spec.allocNodes[slot.nodeId] ~= nil
				if alloc and not reach then
					out[#out + 1] = { slot = slot, points = 0 }
				elseif reach and not alloc and not node.ascendancyName and node.path and #node.path > 0 and node.pathDist < 1000 then
					if node.pathDist < best then out, best = {}, node.pathDist end
					if node.pathDist == best then out[#out + 1] = { slot = slot, points = node.pathDist, path = node.path } end
				end
			end
		end
		table.sort(out, function(x, y) return x.slot.nodeId < y.slot.nodeId end)
		return out
	end

	-- R-08-jewel-place. `jewels`: { id, text, reach?, inside? = { { nodeId, text }, ... } } (`inside`: the guide's
	-- jewels in the sockets this one grants). Each is measured in every candidate socket, one at a time.
	function methods.jewelPlaces(p)
		local b = currentBuild()
		local dpsStat
		if p.stat and p.stat ~= "none" then
			for _, s in ipairs(data.powerStatList) do if s.stat == p.stat then dpsStat = s break end end
			assert(dpsStat, "unknown power stat " .. tostring(p.stat))
		end
		local ehpStat = { stat = "TotalEHP" }
		local calcFunc, base = b.compareTab.calcs.getMiscCalculator(b)
		local function impact(stat, out)
			local v = b.calcsTab:CalculatePowerStat(stat, out, base)
			return v, loopPct(v, data.powerStatList.GetFromOutput(base, stat))
		end
		local results = {}
		for i, j in ipairs(p.jewels or {}) do
			local item, places = newItem(j.text), {}
			for _, s in ipairs(socketsFor(b, item, j.reach == true)) do
				local addNodes = {}
				for _, node in ipairs(s.path or {}) do addNodes[node] = true end
				local override = { repSlotName = s.slot.slotName, repItem = item, addNodes = next(addNodes) and addNodes or nil }
				local out = withInside(b, j.inside, function()
					return calcFunc(override, dpsStat ~= nil and dpsStat.stat == "FullDPS")
				end)
				local worn = b.spec.allocNodes[s.slot.nodeId] and b.itemsTab.items[s.slot.selItemId]
				local path = {}
				for k, node in ipairs(s.path or {}) do path[k] = node.id end
				local place = { nodeId = s.slot.nodeId, points = s.points, path = array(path), replaces = worn and label(worn) or nil }
				if dpsStat then place.dps, place.dpsPct = impact(dpsStat, out) end
				place.ehp, place.ehpPct = impact(ehpStat, out)
				places[#places + 1] = place
			end
			results[i] = { id = j.id, places = array(places) }
		end
		return { jewels = array(results) }
	end

	return methods
end

return M
