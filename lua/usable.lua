-- R-08-usable, R-08-jewel-place (spec/R-08-usable.md): what a change would leave unmet (level, attributes, Spirit),
-- which PoB2 calculates but never applies to its numbers, and a guide jewel measured in the sockets the user
-- has or can reach. Nothing here writes to stdout; every temporary change to the build is undone.

local socketable = dofile((arg[0]:match("^(.*)[/\\]") or ".") .. "/socketable.lua")

local M = {}

local ATTRS = { "Str", "Dex", "Int" }

local function array(t) return setmetatable(t, { __jsontype = "array" }) end

-- The gem a skill group is about, as R-07 names it: the first one that is on and is no support.
local function mainGem(group)
	for _, gem in ipairs(group.gemList) do
		local effect = gem.grantedEffect or gem.gemData and gem.gemData.grantedEffect
		if gem.enabled and effect and not effect.support then return gem, effect end
	end
	return nil
end

-- Puts the main gem of a guide group at another level, with the requirements PoB2 reads from it.
local function setMainLevel(entry, group, level, corruptLevel)
	local gem = assert(mainGem(group), "usable: a guide group without a main gem")
	gem.level, gem.corruptLevel = level, corruptLevel
	entry.skillsTab:ProcessSocketGroup(group)
end

-- R-08-usable item 5: `levels` = { guideGroup, level, corruptLevel }. The entry is thrown away afterwards.
function M.setGroupLevels(entry, levels)
	for _, l in ipairs(levels or {}) do
		setMainLevel(entry, assert(entry.skillsTab.socketGroupList[l.guideGroup], "usable: no guide group"), l.level, l.corruptLevel)
	end
end

function M.new(deps)
	local currentBuild, json, loopPct, recalc = deps.currentBuild, deps.json, deps.loopPct, deps.recalc
	-- Its own mutations skip the sidebar recalculation: `unmet` calculates what it reads, and withGuide
	-- recalculates once at the end.
	local mutateEngine = deps.newMutateEngine(function() end)

	-- R-08-recover: `fn(start, done)` calls `start(c)` before each change and `done()` after the last one. An error in
	-- between is that change's: the host loads the build again and the caller goes on with the changes after it.
	local function perChange(b, dpsStat, before, results, fn)
		local baseline, current = deps.sidebarBaseline(b, dpsStat, before), nil
		local ok, res = pcall(fn, function(c) current = c end, function() current = nil end)
		if ok then return res end
		if current then deps.unitFailed(current, res, results, baseline) end
		error(res, 0)
	end

	local function given(v) if v == json.null or v == "" then return nil end return v end

	local function label(item) return item.title or item.name end

	local function newItem(text)
		local item = new("Item"):Item(text)
		item:NormaliseQuality()
		return item
	end

	-- Runs `fn(entry)` with the guide imported as a compare entry, and always takes the entry away again.
	local function withGuide(b, xml, fn)
		local tab = b.compareTab
		assert(tab:ImportBuild(xml, "guide"), "compare import failed")
		local buildFlag = b.buildFlag
		local ok, res = pcall(fn, tab.compareEntries[#tab.compareEntries])
		b.buildFlag = buildFlag
		tab:RemoveBuild(#tab.compareEntries)
		recalc()
		if not ok then error(res, 0) end
		return res
	end

	-- Whether the build holds every quest reward that gives Spirit: without them PoB2's total is too low.
	local function knowsSpirit(b)
		for id, node in pairs(b.spec.nodes) do
			if node.isQuestReward and not node.isMultipleChoiceVariant and not b.spec.allocNodes[id] then
				for _, mod in ipairs(node.modList or {}) do
					if mod.name == "Spirit" then return false end
				end
			end
		end
		return true
	end

	-- PoB2 swaps the skills of the other weapon sets for those of the set they are in, and cannot calculate a main
	-- skill that went with them: any skill of the calculated set stands in, or the bare attack when it has none.
	local function ensureMainSkill(calcs, env)
		local player, first = env.player, nil
		for _, skill in ipairs(player.activeSkillList) do
			if skill == player.mainSkill then return end
			if not first and skill.actor == player then first = skill end
		end
		if not first then
			first = calcs.createActiveSkill({ grantedEffect = env.data.skills.MeleeUnarmedPlayer, level = 1, quality = 0,
				enabled = true, statSet = { index = 1 } }, {}, env, player)
			calcs.buildActiveSkillModList(env, first)
			table.insert(player.activeSkillList, first)
		end
		player.mainSkill = first
	end

	-- The build calculated with `override`, its weapon set as the one in use: a skill of every set counts in that
	-- one only (SkillsTab.lua, GetSocketGroupWeaponSet), its Spirit too.
	local function calculate(b, override)
		local calcs, itemSet = b.compareTab.calcs, b.itemsTab.activeItemSet
		local inUse = itemSet.weaponSet
		itemSet.weaponSet = override.weaponSet
		local ok, env = pcall(function()
			local e = calcs.initEnv(b, "CALCULATOR", override)
			ensureMainSkill(calcs, e)
			calcs.perform(e, true)
			return e
		end)
		itemSet.weaponSet = inUse
		if not ok then error(env, 0) end
		return env
	end

	-- The place of each skill group of the build, set before any change: an item that brings or takes a granted
	-- group moves the others in the list.
	local placeOf = {}

	-- Every unmet requirement of the build under `override`, by "<what>|<place>|<piece>". The attribute part is
	-- PoB2's own table and rules (CalcPerform.lua, "Process attribute requirements"), read per source. `added`:
	-- the guide's skill group the change puts in.
	local function unmet(b, override, added)
		local env = calculate(b, override)
		local out, modDB, found, pieces = env.player.output, env.modDB, {}, { ["supports|support gems"] = true }
		local function short(what, place, piece, need, have, extra)
			local key = what .. "|" .. place .. "|" .. piece
			local old = found[key]
			if old and old.need - old.have >= need - have then return end
			found[key] = { what = what, piece = piece, pieceKey = place .. "|" .. piece, need = need, have = have }
			for k, v in pairs(extra or {}) do found[key][k] = v end
		end

		local groupOf = {}
		for gi, group in ipairs(b.skillsTab.socketGroupList) do
			local place = placeOf[group] or "new group " .. gi
			for _, gem in ipairs(group.gemList) do
				groupOf[gem] = place
				if group.enabled and gem.enabled and gem.gemData and not (gem.fromItem or gem.fromTree or gem.fromNode) then
					pieces[place .. "|" .. gem.nameSpec] = gem.level
					if (gem.reqLevel or 0) > b.characterLevel then
						short("level", place, gem.nameSpec, gem.reqLevel, b.characterLevel, { gemLevel = gem.level })
					end
				end
			end
		end
		local slotName = {}
		for _, slot in ipairs(b.itemsTab.orderedSlots) do
			local item
			if slot.slotName == (override and override.repSlotName) then item = override.repItem
			else item = b.itemsTab.items[slot.selItemId] end
			if item and (not slot.nodeId or env.allocNodes[slot.nodeId]) then
				slotName[item] = slot.slotName
				pieces[slot.slotName .. "|" .. label(item)] = true
				local level = item.requirements and item.requirements.level or 0
				if level > b.characterLevel then
					short("level", slot.slotName, label(item), level, b.characterLevel, { slot = slot.slotName })
				end
			end
		end

		if not modDB:Flag(nil, "IgnoreAttributeRequirements") then
			local gemsUseHighest = modDB:Flag(nil, "GemAttributeRequirementsSatisfiedByHighestAttribute")
			local strForMelee = modDB:Flag(nil, "StrengthSatisfiesMeleeWeaponsAndSkills")
			local highest = 0
			for _, a in ipairs(ATTRS) do highest = math.max(highest, out[a] or 0) end
			for _, src in ipairs(env.requirementsTable) do
				local item, gem = src.sourceItem, src.sourceGem
				local weapon = item and item.base.weapon
				local mult = item and (weapon and out.GlobalWeaponAttributeRequirements or out.GlobalItemAttributeRequirements)
					or gem and out.GlobalGemAttributeRequirements or 1
				local melee = strForMelee and (weapon and env.data.weaponTypeInfo[item.base.type].melee
					or gem and gem.gemData.tags.melee)
				for _, a in ipairs(ATTRS) do
					local need = math.floor((src[a] or 0) * mult)
					local have = gem and gemsUseHighest and highest or out[a] or 0
					if melee and a ~= "Str" then have = math.max(have, out.Str or 0) end
					if need > have then
						if item then short(a, slotName[item] or src.sourceSlot, label(item), need, have, { slot = slotName[item] or src.sourceSlot })
						elseif gem then short(a, groupOf[gem] or "group", gem.nameSpec, need, have, { gemLevel = gem.level })
						else short(a, "supports", "support gems", need, have) end
					end
				end
			end
		end
		-- PoB2 keeps every reservation when they exceed the Spirit (CalcDefence.lua, doActorLifeManaSpiritReservation).
		local free = (out.SpiritUnreserved or 0) + deps.doubledSpirit(env, added)
		if free < 0 and knowsSpirit(b) then short("Spirit", "build", "Spirit", out.Spirit - free, out.Spirit) end
		return { found = found, pieces = pieces }
	end

	local function guideGroup(entry, index)
		return assert(entry.skillsTab.socketGroupList[index], "usable: no guide group " .. tostring(index))
	end

	-- The weapon sets a change must work in: the calculated one, the user's others that hold a weapon, and the
	-- one it changes itself.
	local function weaponSets(b, entry, c)
		local touched, used = {}, {}
		for _, slot in ipairs(c.slots or {}) do touched[slot] = true end
		local own = c.slot or c.kind == "group" and guideGroup(entry, c.guideGroup).slot
		if own then touched[own] = true end
		local active = b.calcsTab.mainEnv and b.calcsTab.mainEnv.weaponSet or 1
		for _, slot in ipairs(b.itemsTab.orderedSlots) do
			if slot.weaponSet and slot.weaponSet ~= active
				and (touched[slot.slotName] or b.itemsTab.items[slot.selItemId]) then used[slot.weaponSet] = true end
		end
		local sets = { active }
		for set = 1, 3 do if used[set] then sets[#sets + 1] = set end end
		return sets
	end

	local function withSet(override, set)
		local o = { weaponSet = set }
		for k, v in pairs(override or {}) do o[k] = v end
		return o
	end

	-- What the change leaves unmet and the build did not already leave as unmet, the change's own pieces first.
	-- Per piece and requirement it is the worst weapon set; the calculated one comes first and wins a tie. The game
	-- lets nobody reserve more Spirit than they have: a set already over before the change has no reliable total.
	local function newlyUnmet(b, sets, before, override, added)
		local worst, out = {}, {}
		for i, set in ipairs(sets) do
			local after = unmet(b, withSet(override, set), added)
			for key, v in pairs(after.found) do
				local function exceeds(other) return not other or v.need - v.have > other.need - other.have end
				local today = before[set].found[key]
				if exceeds(today) and exceeds(worst[key]) and not (today and v.what == "Spirit") then
					v.own = before[set].pieces[v.pieceKey] ~= after.pieces[v.pieceKey] or nil
					if i > 1 then v.weaponSet = set end
					worst[key] = v
				end
			end
		end
		for _, v in pairs(worst) do out[#out + 1] = v end
		table.sort(out, function(x, y)
			if (x.own or false) ~= (y.own or false) then return x.own == true end
			if x.what ~= y.what then return x.what < y.what end
			return x.pieceKey < y.pieceKey
		end)
		for _, v in ipairs(out) do v.pieceKey = nil end
		return array(out)
	end

	local function gemOf(entry, group, index, skillId, nameSpec)
		local gem = assert(guideGroup(entry, group).gemList[index], "usable: no guide gem " .. tostring(index))
		assert((given(skillId) == nil or gem.skillId == skillId) and (given(nameSpec) == nil or gem.nameSpec == nameSpec),
			"usable: guide gem mismatch in group " .. tostring(group))
		return gem
	end

	-- One loop gem op (src/compare/types.ts LoopGemOp) as a mutate request.
	local function gemMutation(entry, op)
		if op.kind == "gemAdd" then
			return { kind = "gemAdd", group = op.group, index = op.index,
				gem = gemOf(entry, op.guideGroup, op.guideGem, op.guideSkillId, op.guideNameSpec),
				expectedSkillId = op.guideSkillId, expectedNameSpec = op.guideNameSpec }
		elseif op.kind == "gemReplace" then
			return { kind = "gemReplace", group = op.group, index = op.index,
				gem = gemOf(entry, op.guideGroup, op.guideGem, op.guideSkillId, op.guideNameSpec),
				expectedUserSkillId = op.userSkillId, expectedUserNameSpec = op.userNameSpec,
				expectedGuideSkillId = op.guideSkillId, expectedGuideNameSpec = op.guideNameSpec }
		elseif op.kind == "gemLevel" then
			return { kind = "gemLevel", group = op.group, index = op.index, level = op.level, quality = op.quality,
				corruptLevel = op.corruptLevel, expectedSkillId = op.userSkillId, expectedNameSpec = op.userNameSpec }
		elseif op.kind == "gemSupportSetSwap" then
			local function own(refs)
				local out = {}
				for i, r in ipairs(refs or {}) do
					out[i] = { index = r.index, expectedSkillId = r.userSkillId, expectedNameSpec = r.userNameSpec }
				end
				return out
			end
			local adds = {}
			for i, a in ipairs(op.adds or {}) do
				adds[i] = { gem = gemOf(entry, a.guideGroup, a.guideGem, a.guideSkillId, a.guideNameSpec),
					expectedSkillId = a.guideSkillId, expectedNameSpec = a.guideNameSpec }
			end
			return { kind = "gemSupportSetSwap", group = op.group, removes = own(op.removes), adds = adds, enables = own(op.enables) }
		elseif op.kind == "groupEnable" then
			return { kind = "socketGroupToggle", group = op.group, enabled = true }
		end
		error("usable: unknown gem op " .. tostring(op.kind))
	end

	-- Applies mutate requests, runs `fn`, and undoes them in reverse order whatever happens.
	local function withMutations(requests, fn)
		local tokens = {}
		local ok, res = pcall(function()
			for _, r in ipairs(requests) do tokens[#tokens + 1] = mutateEngine.mutate(r).token end
			return fn()
		end)
		local restoreErr
		for i = #tokens, 1, -1 do
			local rok, rerr = pcall(mutateEngine.restore, { token = tokens[i] })
			if not rok then restoreErr = restoreErr or rerr end
		end
		if not ok then error(res, 0) end
		if restoreErr then error(restoreErr, 0) end
		return res
	end

	-- Most auras of sceptres reserve nothing; Withering Presence (30) is one that does. A skill granted without its
	-- reservation (Absent Amulet) counts too: the player's own gem of it has to be paid once the item is gone.
	local function grantsReservation(item)
		for _, granted in ipairs(item and item.grantedSkills or {}) do
			local skill = data.skills[granted.skillId]
			local level = skill and (skill.levels[granted.level] or skill.levels[1]) or {}
			if level.spiritReservationFlat or level.spiritReservationPercent then return true end
		end
		return false
	end

	-- Whether `item` in a slot changes the skills that reserve Spirit: its own, or those of the item worn there.
	local function regroups(b, slotName, item)
		local slot = b.itemsTab.slots[slotName]
		return grantsReservation(item) or grantsReservation(slot and b.itemsTab.items[slot.selItemId])
	end

	-- withMutations with PoB2's main calculation after the change: only that one makes and drops the skill groups
	-- items grant.
	local function withRegrouped(requests, fn)
		local ok, res = pcall(withMutations, requests, function()
			recalc()
			return fn()
		end)
		recalc()
		if not ok then error(res, 0) end
		return res
	end

	-- Puts `value` in a list for the length of `fn` (as ComparePowerBuilder adds a guide group or support).
	local function withListed(list, index, value, fn)
		local old = list[index]
		list[index] = value
		local ok, res = pcall(fn)
		list[index] = old
		if not ok then error(res, 0) end
		return res
	end

	-- Runs `fn` with the guide's `group` in the place of the one PoB2 made for the same skill of the item now worn, and
	-- the player's `paired` group off, if the old item did not take it along.
	local function withGranted(list, group, paired, fn)
		local made = #list + 1
		for i, g in ipairs(list) do
			if g.sourceItem and g.slot == group.slot and g.gemList[1] and g.gemList[1].skillId == group.gemList[1].skillId then
				made = i
				break
			end
		end
		if list[made] == paired then paired = nil end
		local enabled = paired and paired.enabled
		if paired then paired.enabled = false end
		local ok, res = pcall(withListed, list, made, group, fn)
		if paired then paired.enabled = enabled end
		if not ok then error(res, 0) end
		return res
	end

	-- Runs `fn(addNodes)` with the passives of a path allocated with normal points: the ones the user has in one
	-- weapon set only count in every set meanwhile. A calculation writes that into their modifiers, so the caller
	-- recalculates at the end.
	local function withPath(b, ids, fn)
		local nodes, modes = {}, {}
		for _, id in ipairs(ids or {}) do
			local node = assert(b.spec.nodes[id], "usable: no node " .. tostring(id))
			nodes[node] = true
			if (node.allocMode or 0) ~= 0 then modes[node] = node.allocMode end
		end
		for node in pairs(modes) do node.allocMode = 0 end
		local ok, res = pcall(fn, next(nodes) and nodes or nil)
		for node, mode in pairs(modes) do node.allocMode = mode end
		if not ok then error(res, 0) end
		return res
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

	-- The highest level of a gem, below the guide's and from the user's own up, that leaves nothing unmet, and the
	-- corruption the user's own gem has: the guide's is not theirs to have now.
	local function usableLevel(b, sets, before, op)
		local gem = b.skillsTab.socketGroupList[op.group].gemList[op.index]
		local effect = gem.grantedEffect or gem.gemData and gem.gemData.grantedEffect
		for level = op.level - 1, math.min(gem.level, op.level), -1 do
			local data = effect and effect.levels[level]
			if data and (data.levelRequirement or 0) <= b.characterLevel then
				local request = gemMutation(nil, op)
				request.level, request.corruptLevel = level, gem.corruptLevel or 0
				if #withMutations({ request }, function() return newlyUnmet(b, sets, before) end) == 0 then
					return { level = level, corruptLevel = request.corruptLevel }
				end
			end
		end
		return nil
	end

	-- The same search for the main gem of a guide's `group` that the player has none of, when its level is above the
	-- character's. `needsAt()` reads what the group leaves unmet.
	local function usableGroupLevel(b, entry, group, needs, needsAt)
		local gem, effect = mainGem(group)
		if not gem then return nil end
		local tooHigh = false
		for _, n in ipairs(needs) do tooHigh = tooHigh or n.what == "level" and n.own and n.piece == gem.nameSpec end
		if not tooHigh then return nil end
		local level, corruptLevel, found = gem.level, gem.corruptLevel, nil
		local ok, err = pcall(function()
			for at = level - 1, 1, -1 do
				local data = effect.levels[at]
				if data and (data.levelRequirement or 0) <= b.characterLevel then
					setMainLevel(entry, group, at, 0)
					if #needsAt() == 0 then
						found = { level = at, corruptLevel = 0 }
						return
					end
				end
			end
		end)
		setMainLevel(entry, group, level, corruptLevel)
		if not ok then error(err, 0) end
		return found
	end

	-- Read in the passive's own lines: Ancestral Bond's modifier does not name the 75 Spirit each totem reserves.
	local REQUIREMENT_WORDS = { "attribute requirements", "spirit", "reserv", "grants skill", "to level of" }

	local function changesRequirements(node)
		for _, line in ipairs(node.sd or {}) do
			local text = line:lower()
			for _, word in ipairs(REQUIREMENT_WORDS) do
				if text:find(word, 1, true) then return true end
			end
		end
		return false
	end

	local methods = {}

	-- R-08-usable. `changes`: loop requests (src/compare/types.ts) plus { kind "node", nodeId },
	-- { kind "group", guideGroup, replaces? } and { kind "support", guideGroup, name }. Returns per id `needs`,
	-- `usable` (level, corruptLevel) for a lone gem level or the main gem of a group the player has none of, and
	-- `grantedBy` for a group an item grants. `baseline`: see perChange.
	function methods.requirements(p)
		local b = currentBuild()
		local changes, results = p.changes or {}, {}
		return perChange(b, nil, p.baseline, results, function(start, done)
			return withGuide(b, assert(p.xml, "requirements needs the guide xml"), function(entry)
				local before = {}
				placeOf = {}
				for gi, group in ipairs(b.skillsTab.socketGroupList) do placeOf[group] = "group " .. gi end
				for _, c in ipairs(changes) do
					for _, set in ipairs(weaponSets(b, entry, c)) do before[set] = before[set] or unmet(b, { weaponSet = set }) end
				end
				for i, c in ipairs(changes) do
					start(c)
					local sets = weaponSets(b, entry, c)
					local function check(override) return newlyUnmet(b, sets, before, override) end
					local needs, usable, grantedBy
					if c.kind == "item" then
						local item = newItem(c.guideText)
						local function worn()
							return withPath(b, c.path, function(addNodes)
								return withInside(b, c.inside, function()
									return check({ repSlotName = c.slot, repItem = item, addNodes = addNodes })
								end)
							end)
						end
						needs = regroups(b, c.slot, item)
							and withRegrouped({ { kind = "itemEquip", slot = c.slot, text = c.guideText } }, worn) or worn()
					elseif c.kind == "slotset" then
						local reqs, regroup = {}, false
						for k, slot in ipairs(c.slots) do
							local text = given(c.guideTexts[k]) or nil
							reqs[k] = { kind = "itemEquip", slot = slot, text = text }
							regroup = regroup or regroups(b, slot, text and newItem(text))
						end
						needs = (regroup and withRegrouped or withMutations)(reqs, check)
					elseif c.kind == "gem" then
						local reqs = {}
						for k, op in ipairs(c.ops) do reqs[k] = gemMutation(entry, op) end
						needs = withMutations(reqs, check)
						if #needs > 0 and #c.ops == 1 and c.ops[1].kind == "gemLevel" then
							usable = usableLevel(b, sets, before, c.ops[1])
						end
					elseif c.kind == "group-disable" then
						needs = withMutations({ { kind = "socketGroupToggle", group = c.group, enabled = false } }, check)
					elseif c.kind == "jewelset" then
						needs = withMutations({ { kind = "jewelWithGrantedSockets", entries = c.entries } }, check)
					elseif c.kind == "choice" then
						needs = withMutations({ { kind = "choice", nodeId = c.nodeId, effectId = c.effectId } }, check)
					elseif c.kind == "node" then
						local node = b.spec.nodes[c.nodeId]
						needs = node and changesRequirements(node) and check({ addNodes = { [node] = true } }) or array({})
					elseif c.kind == "path" then
						local asks = false
						for _, n in ipairs(c.nodes) do asks = asks or changesRequirements(assert(b.spec.nodes[n.id])) end
						needs = asks and check({ addNodes = deps.pathNodes(b, entry, c.nodes) }) or array({})
					elseif c.kind == "group" then
						local list = b.skillsTab.socketGroupList
						local group = guideGroup(entry, c.guideGroup)
						-- A skill an item grants comes with that item, in its own slot.
						local id = tonumber(tostring(group.source or ""):match("^Item:(%d+):"))
						local granter = group.slot and entry.itemsTab.items[id or 0]
						if granter then grantedBy = { item = label(granter), slot = group.slot } end
						local replaces = given(c.replaces)
						local paired = replaces and list[replaces]
						placeOf[group] = paired and placeOf[paired]
						if granter and regroups(b, group.slot, granter) then
							local equip = { kind = "itemEquip", slot = group.slot, text = granter:BuildRaw() }
							needs = withRegrouped({ equip }, function()
								return withGranted(b.skillsTab.socketGroupList, group, paired, function()
									return newlyUnmet(b, sets, before, nil, group)
								end)
							end)
						else
							-- A gem that a passive grants the guide is one the player sockets, with its requirements: PoB2
							-- reads none from an instance of a passive.
							local gem = mainGem(group)
							local ownGem = not given(group.source) or gem ~= nil and gem.fromTree and socketable(gem)
							if ownGem and gem then gem.fromTree = nil end
							local override = granter and { repSlotName = group.slot, repItem = granter }
							local function needsAt()
								return withListed(list, replaces or #list + 1, group, function()
									return newlyUnmet(b, sets, before, override, group)
								end)
							end
							needs = needsAt()
							if ownGem and not paired then usable = usableGroupLevel(b, entry, group, needs, needsAt) end
						end
					elseif c.kind == "support" then
						local group = guideGroup(entry, c.guideGroup)
						local list = assert(b.skillsTab.socketGroupList[b.mainSocketGroup], "usable: no main group").gemList
						for _, gem in ipairs(group.gemList) do
							local effect = gem.grantedEffect or gem.gemData and gem.gemData.grantedEffect
							if effect and effect.support and (effect.name or gem.nameSpec) == c.name then
								needs = withListed(list, #list + 1, gem, check)
								break
							end
						end
						assert(needs, "usable: no guide support " .. tostring(c.name))
					else
						error("usable: unknown change kind " .. tostring(c.kind))
					end
					results[i] = { id = c.id, needs = needs, usable = usable, grantedBy = grantedBy }
				end
				done()
				return { changes = array(results) }
			end)
		end)
	end

	-- The passives PoB2 allocates for a click on `node` with normal points. From a branch of one weapon set they
	-- include the branch: a jewel socket is in every set, so its way back to the normal tree is paid for again.
	local function allocationPath(spec, node)
		local mode = spec.allocMode
		spec.allocMode = 0
		local path = spec:GetEffectiveAllocationPath(node)
		spec.allocMode = mode
		return path or {}
	end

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
					local path = allocationPath(b.spec, node)
					if #path > 0 and #path < best then out, best = {}, #path end
					if #path == best then out[#out + 1] = { slot = slot, points = #path, path = path } end
				end
			end
		end
		table.sort(out, function(x, y) return x.slot.nodeId < y.slot.nodeId end)
		return out
	end

	-- The jewel really put in one of the user's sockets, for what `calcFunc` leaves as it is: the passives the jewel
	-- there keeps allocated (R-08-kept-passives), and the skills and the off-hand that go with it (needsRealSwap).
	-- Returns the sidebar numbers with it and what went: `passives` (how many), `offHandNeeds`, `mainSkill`.
	-- `resistOf(out, ehp, again)` (R-11l): what of an EHP loss is resistances, when it is asked for.
	local function sidebarWith(b, dpsStat, nodeId, j, resistOf)
		local entries = { { nodeId = nodeId, text = j.text } }
		for _, e in ipairs(j.inside or {}) do entries[#entries + 1] = e end
		local own, mainBefore = deps.mutateMod.ownPassives(b.spec), deps.mainSkillIdentity(b)
		local counts = deps.countsFullDPS(b.calcsTab.mainOutput) -- before the change (R-08-full-dps)
		local emptyOffHands = deps.watchOffHands(b)
		local tokens = { deps.mutateEngine.mutate({ kind = "jewelWithGrantedSockets", entries = entries }).token }
		local lost = { passives = deps.mutateMod.lostPassives(b.spec, own) }
		local ok, now = pcall(function()
			lost.offHandNeeds = emptyOffHands(function(name)
				tokens[#tokens + 1] = deps.mutateEngine.mutate({ kind = "itemEquip", slot = name }).token
			end)
			local mainAfter = deps.mainSkillIdentity(b)
			if mainAfter.gem ~= mainBefore.gem or mainAfter.minion ~= mainBefore.minion then
				lost.mainSkill = { before = mainBefore, after = mainAfter }
			end
			local numbers = deps.sidebarBaseline(b, dpsStat, nil, counts)
			lost.resist = resistOf(b.calcsTab.mainOutput, numbers.ehp, function()
				recalc()
				return b.calcsTab.mainOutput
			end)
			return numbers
		end)
		for i = #tokens, 1, -1 do deps.mutateEngine.restore({ token = tokens[i] }) end
		if not ok then error(now, 0) end
		return now, lost
	end

	-- R-08-jewel-place. `jewels`: { id, text, reach?, inside? = { { nodeId, text }, ... } } (`inside`: the guide's
	-- jewels in the sockets this one grants). Each is measured in every candidate socket, one at a time. `keepers`: the
	-- user's sockets whose jewel may keep passives allocated.
	function methods.jewelPlaces(p)
		local b = currentBuild()
		local dpsStat
		if p.stat and p.stat ~= "none" then
			dpsStat = deps.powerStat(p.stat)
			assert(dpsStat, "unknown power stat " .. tostring(p.stat))
		end
		local ehpStat = { stat = "TotalEHP" }
		local results, keepers = {}, {}
		for _, nodeId in ipairs(p.keepers or {}) do keepers[nodeId] = true end
		return perChange(b, dpsStat, p.baseline, results, function(start, done)
			local own = deps.sidebarBaseline(b, dpsStat)
			local calcFunc, base = b.compareTab.calcs.getMiscCalculator(b)
			local function impact(stat, out)
				local v = b.calcsTab:CalculatePowerStat(stat, out, base)
				return v, loopPct(v, data.powerStatList.GetFromOutput(base, stat))
			end
			local resistsBefore = deps.resistLoss.shown(b.calcsTab.mainOutput)
			local function resistOf(out, ehp, again)
				if not p.resist then return nil end
				local function pct(v) return loopPct(v - own.ehp, own.ehp) end
				return deps.resistLoss.read(b, resistsBefore, out, pct(ehp), again,
					function(o) return pct(data.powerStatList.GetFromOutput(o, ehpStat)) end)
			end
			for i, j in ipairs(p.jewels or {}) do
				start(j)
				local item, places = newItem(j.text), {}
				for _, s in ipairs(socketsFor(b, item, j.reach == true)) do
					local path = {}
					for k, node in ipairs(s.path or {}) do path[k] = node.id end
					local worn = b.spec.allocNodes[s.slot.nodeId] and b.itemsTab.items[s.slot.selItemId]
					local place = { nodeId = s.slot.nodeId, points = s.points, path = array(path), replaces = worn and label(worn) or nil }
					if s.points == 0 and (worn and keepers[s.slot.nodeId] or deps.needsRealSwap(worn or nil, item)) then
						local now, lost = sidebarWith(b, dpsStat, s.slot.nodeId, j, resistOf)
						if dpsStat then place.dps, place.dpsPct = now.dps - own.dps, loopPct(now.dps - own.dps, own.dps) end
						place.ehp, place.ehpPct = now.ehp - own.ehp, loopPct(now.ehp - own.ehp, own.ehp)
						place.lostPassives = lost.passives > 0 and lost.passives or nil
						place.offHandNeeds, place.mainSkillChange, place.resist = lost.offHandNeeds, lost.mainSkill, lost.resist
						calcFunc, base = b.compareTab.calcs.getMiscCalculator(b)
					else
						local function measure(fullDPS)
							return withPath(b, path, function(addNodes)
								return withInside(b, j.inside, function()
									return calcFunc({ repSlotName = s.slot.slotName, repItem = item, addNodes = addNodes }, fullDPS)
								end)
							end)
						end
						local out = measure(dpsStat ~= nil and dpsStat.stat == "FullDPS")
						if dpsStat then place.dps, place.dpsPct = impact(dpsStat, out) end
						place.ehp, place.ehpPct = impact(ehpStat, out)
						place.resist = resistOf(out, own.ehp + place.ehp, function() return measure(false) end)
					end
					places[#places + 1] = place
				end
				results[i] = { id = j.id, places = array(places) }
			end
			done()
			-- A calculation with another jewel also leaves the levels of the gems that items grant as that jewel makes them.
			recalc()
			return { jewels = array(results) }
		end)
	end

	return methods
end

return M
